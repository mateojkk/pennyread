import { createHash, randomBytes } from 'node:crypto';
import { config } from './config.js';
import type { DB } from './db.js';
import { nowIso } from './db.js';

/**
 * Proof of publication: a SHA-256 fingerprint of a piece is written to a CKB cell, so the
 * publisher can prove what they published and when, and a reader can check it was not changed.
 *
 * The fingerprint is sha256 of this exact JSON text (keys in this order, sections in order):
 *   {"v":1,"title":..., "description":..., "category":..., "sections":[{"title":..., "body":..., "free":true|false}]}
 * The cell data is the 4 bytes "PNR1" followed by the 32-byte fingerprint.
 */
export interface AnchorProvider {
  readonly name: string;
  anchor(contentHashHex: string): Promise<{ txHash: string }>;
}

export class MockAnchor implements AnchorProvider {
  readonly name = 'mock';
  readonly anchored: string[] = [];
  failNext = 0;
  async anchor(contentHashHex: string): Promise<{ txHash: string }> {
    if (this.failNext > 0) {
      this.failNext--;
      throw new Error('mock anchor failed');
    }
    this.anchored.push(contentHashHex);
    return { txHash: '0x' + randomBytes(32).toString('hex') };
  }
}

/** UNTESTED on a live network. Needs TREASURY_PRIVATE_KEY with testnet CKB (about 97 CKB per anchor, recoverable). */
export class CkbAnchor implements AnchorProvider {
  readonly name = 'ckb';
  async anchor(contentHashHex: string): Promise<{ txHash: string }> {
    if (!config.treasuryPrivateKey) throw new Error('TREASURY_PRIVATE_KEY is not set');
    const { ccc } = await import('@ckb-ccc/core');
    const client = new ccc.ClientPublicTestnet();
    const signer = new ccc.SignerCkbPrivateKey(client, config.treasuryPrivateKey);
    const { script } = await signer.getRecommendedAddressObj();
    const data = ccc.hexFrom(ccc.bytesConcat(ccc.bytesFrom('PNR1', 'utf8'), ccc.bytesFrom(contentHashHex)));
    // Capacity is filled in automatically to the minimum that the data cell needs.
    const tx = ccc.Transaction.from({ outputs: [{ lock: script }], outputsData: [data] });
    await tx.completeInputsByCapacity(signer);
    await tx.completeFeeBy(signer, 1000);
    const txHash = await signer.sendTransaction(tx);
    return { txHash };
  }
}

export function computeContentHash(db: DB, pieceId: string): string {
  const piece = db
    .prepare('SELECT p.title, p.description, c.name AS category FROM pieces p JOIN categories c ON c.id = p.category_id WHERE p.id = ?')
    .get(pieceId) as { title: string; description: string; category: string } | undefined;
  if (!piece) throw new Error('Piece not found');
  const sections = db.prepare('SELECT title, body, is_free FROM sections WHERE piece_id = ? ORDER BY idx').all(pieceId) as Array<{
    title: string;
    body: string;
    is_free: number;
  }>;
  const canonical = JSON.stringify({
    v: 1,
    title: piece.title,
    description: piece.description,
    category: piece.category,
    sections: sections.map((s) => ({ title: s.title, body: s.body, free: !!s.is_free })),
  });
  return '0x' + createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export function ensureContentHash(db: DB, pieceId: string): string {
  const row = db.prepare('SELECT content_hash FROM pieces WHERE id = ?').get(pieceId) as { content_hash: string | null } | undefined;
  if (row?.content_hash) return row.content_hash;
  const hash = computeContentHash(db, pieceId);
  db.prepare('UPDATE pieces SET content_hash = ? WHERE id = ? AND content_hash IS NULL').run(hash, pieceId);
  return hash;
}

export function createAnchorService(db: DB, provider: AnchorProvider | null) {
  let running = false;
  let timer: NodeJS.Timeout | null = null;

  /** Anchors pieces that are not anchored yet, one at a time (one transaction at a time avoids input conflicts). */
  async function sweep(): Promise<number> {
    if (!provider || running) return 0;
    running = true;
    let done = 0;
    try {
      const rows = db.prepare('SELECT id FROM pieces WHERE anchor_tx IS NULL ORDER BY created_at LIMIT 5').all() as Array<{ id: string }>;
      for (const { id } of rows) {
        const hash = ensureContentHash(db, id);
        try {
          const { txHash } = await provider.anchor(hash);
          db.prepare('UPDATE pieces SET anchor_tx = ?, anchored_at = ?, anchor_error = NULL WHERE id = ?').run(txHash, nowIso(), id);
          done++;
        } catch (err) {
          db.prepare('UPDATE pieces SET anchor_error = ? WHERE id = ?').run(String((err as Error).message).slice(0, 300), id);
        }
      }
    } finally {
      running = false;
    }
    return done;
  }

  return {
    sweep,
    start() {
      if (!provider || timer) return;
      void sweep();
      timer = setInterval(() => void sweep(), config.anchorSweepSeconds * 1000);
      timer.unref();
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}
