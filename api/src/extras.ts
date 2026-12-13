import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config as defaultConfig, type Config } from './config.js';
import { ensureContentHash } from './anchor.js';
import { requireUser } from './auth.js';
import { nowIso, uid, type DB } from './db.js';
import { ApiError } from './errors.js';
import type { PaymentsProvider } from './payments/types.js';

const idParam = z.object({ id: z.string().min(1).max(100) });

/**
 * Publisher payouts over Fiber, and proof of publication on CKB.
 * Registered on the app after buildApp(): registerExtras(app, { db, payments }).
 */
export function registerExtras(app: FastifyInstance, deps: { db: DB; payments: PaymentsProvider; cfg?: Config }) {
  const { db, payments } = deps;
  const cfg = deps.cfg ?? defaultConfig;

  const sumColumn = (sql: string, ...args: unknown[]): bigint =>
    (db.prepare(sql).all(...args) as Array<{ amount_shannons: string }>).reduce((a, r) => a + BigInt(r.amount_shannons), 0n);

  const balance = (publisherId: string) => {
    const earned = sumColumn('SELECT amount_shannons FROM ledger WHERE publisher_id = ?', publisherId);
    // Pending payouts are reserved so the same earnings can never be paid out twice.
    const reserved = sumColumn("SELECT amount_shannons FROM payouts WHERE publisher_id = ? AND status IN ('pending', 'paid')", publisherId);
    return { earned, paidOut: reserved, available: earned - reserved };
  };

  const payoutView = (p: { id: string; status: string; amount_shannons: string; fee_shannons: string; created_at: string; paid_at: string | null }) => ({
    payoutId: p.id,
    status: p.status,
    amountShannons: p.amount_shannons,
    feeShannons: p.fee_shannons,
    createdAt: p.created_at,
    paidAt: p.paid_at,
  });

  app.get('/api/publisher/balance', async (req) => {
    const user = requireUser(db, req);
    const b = balance(user.id);
    return {
      earnedShannons: b.earned.toString(),
      paidOutShannons: b.paidOut.toString(),
      availableShannons: b.available.toString(),
      minPayoutShannons: cfg.minPayoutShannons.toString(),
    };
  });

  app.get('/api/publisher/payouts', async (req) => {
    const user = requireUser(db, req);
    const rows = db.prepare('SELECT * FROM payouts WHERE publisher_id = ? ORDER BY created_at DESC LIMIT 100').all(user.id) as Parameters<typeof payoutView>[0][];
    return rows.map(payoutView);
  });

  /**
   * The publisher creates an invoice for the amount they want (from their own balance in the app) and sends it here.
   * The platform node pays it over Fiber. The network fee is paid by the platform, not deducted from the publisher.
   */
  app.post('/api/publisher/payout', async (req) => {
    const body = z.object({ invoice: z.string().min(10).max(2000) }).parse(req.body);
    const user = requireUser(db, req);

    let decoded;
    try {
      decoded = await payments.decodeInvoice(body.invoice);
    } catch {
      throw new ApiError(400, 'INVALID_INPUT', 'That payment request is not valid.');
    }
    if (decoded.amountShannons < cfg.minPayoutShannons) {
      throw new ApiError(400, 'INVALID_INPUT', 'That amount is below the minimum payout.', { minPayoutShannons: cfg.minPayoutShannons.toString() });
    }

    const existing = db.prepare('SELECT * FROM payouts WHERE payment_hash = ?').get(decoded.paymentHash) as (Parameters<typeof payoutView>[0] & { publisher_id: string }) | undefined;
    if (existing) {
      if (existing.publisher_id !== user.id) throw new ApiError(409, 'INVALID_INPUT', 'That payment request was already used.');
      return payoutView(existing); // idempotent: the same invoice never pays twice
    }

    const payoutId = uid();
    // Check the balance and reserve it in one synchronous transaction so two requests cannot both spend the same earnings.
    const reserved = db.transaction(() => {
      const b = balance(user.id);
      if (decoded.amountShannons > b.available) return { ok: false as const, available: b.available };
      db.prepare("INSERT INTO payouts (id, publisher_id, payment_hash, invoice_string, amount_shannons, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)").run(
        payoutId,
        user.id,
        decoded.paymentHash,
        body.invoice,
        decoded.amountShannons.toString(),
        nowIso(),
      );
      return { ok: true as const };
    })();
    if (!reserved.ok) {
      throw new ApiError(400, 'INSUFFICIENT_BALANCE', 'That is more than you can withdraw right now.', { availableShannons: reserved.available.toString() });
    }

    try {
      const { feeShannons } = await payments.payInvoice(body.invoice, { maxFeeShannons: cfg.payoutMaxFeeShannons });
      db.prepare("UPDATE payouts SET status = 'paid', fee_shannons = ?, paid_at = ? WHERE id = ?").run(feeShannons.toString(), nowIso(), payoutId);
    } catch (err) {
      // A failed payout releases the reservation, so the earnings are available again.
      db.prepare("UPDATE payouts SET status = 'failed', error = ? WHERE id = ?").run(String((err as Error).message).slice(0, 300), payoutId);
      throw new ApiError(502, 'PAYOUT_FAILED', 'We could not send that payout. Try again.');
    }
    return payoutView(db.prepare('SELECT * FROM payouts WHERE id = ?').get(payoutId) as Parameters<typeof payoutView>[0]);
  });

  app.get('/api/pieces/:id/proof', async (req) => {
    const { id } = idParam.parse(req.params);
    const exists = db.prepare('SELECT 1 FROM pieces WHERE id = ?').get(id);
    if (!exists) throw new ApiError(404, 'NOT_FOUND', 'Piece not found.');
    const contentHash = ensureContentHash(db, id);
    const row = db.prepare('SELECT anchor_tx, anchored_at FROM pieces WHERE id = ?').get(id) as { anchor_tx: string | null; anchored_at: string | null };
    return {
      pieceId: id,
      contentHash,
      anchored: !!row.anchor_tx,
      txHash: row.anchor_tx,
      anchoredAt: row.anchored_at,
      explorerUrl: row.anchor_tx && cfg.explorerTxUrl ? cfg.explorerTxUrl + row.anchor_tx : null,
    };
  });
}
