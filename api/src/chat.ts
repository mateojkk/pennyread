import { config as defaultConfig, type Config } from './config.js';
import { nowIso, uid, type DB } from './db.js';
import type { PaymentsProvider } from './payments/types.js';

export type Role = 'reader' | 'publisher';
export interface Client {
  role: Role;
  send(msg: Record<string, unknown>): void;
}

export class Hub {
  private rooms = new Map<string, Set<Client>>();
  join(chatId: string, client: Client): () => void {
    let room = this.rooms.get(chatId);
    if (!room) this.rooms.set(chatId, (room = new Set()));
    room.add(client);
    return () => {
      room!.delete(client);
      if (room!.size === 0) this.rooms.delete(chatId);
    };
  }
  emit(chatId: string, msg: Record<string, unknown>, only?: Role): void {
    for (const c of this.rooms.get(chatId) ?? []) if (!only || c.role === only) c.send(msg);
  }
}

export interface ChatRow {
  id: string;
  piece_id: string;
  reader_id: string;
  publisher_id: string;
  cap_shannons: string;
  spent_shannons: string;
  rate_shannons: string;
  block_seconds: number;
  status: 'active' | 'paused' | 'ended';
  started_at: string;
  started_ms: number;
  next_bill_ms: number;
  publisher_seen_ms: number;
  pending_invoice_id: string | null;
  pending_since_ms: number | null;
  warned: number;
  ended_at: string | null;
  stop_reason: string | null;
  receipt_id: string | null;
}

export type StopReason =
  | 'reader_stopped'
  | 'publisher_stopped'
  | 'cap_reached'
  | 'publisher_idle'
  | 'payment_failed';

export function createChatEngine(deps: { db: DB; payments: PaymentsProvider; hub: Hub; cfg?: Config }) {
  const { db, payments, hub } = deps;
  const cfg = deps.cfg ?? defaultConfig;
  let timer: NodeJS.Timeout | null = null;
  let running = false;

  const getChat = (id: string) => db.prepare('SELECT * FROM chats WHERE id = ?').get(id) as ChatRow | undefined;

  function endChat(chatId: string, reason: StopReason): { receiptId: string } | null {
    const chat = getChat(chatId);
    if (!chat) return null;
    if (chat.status === 'ended') return chat.receipt_id ? { receiptId: chat.receipt_id } : null;

    const receiptId = db.transaction(() => {
      // The pending invoice is left open on purpose: if the payment still lands, reconcileLate() credits it.
      const piece = db.prepare('SELECT p.title, u.display_name AS publisher FROM pieces p JOIN users u ON u.id = p.publisher_id WHERE p.id = ?').get(chat.piece_id) as { title: string; publisher: string };
      const spent = BigInt(chat.spent_shannons);
      const rate = BigInt(chat.rate_shannons);
      const paidBlocks = rate > 0n ? Number(spent / rate) : 0;
      const id = uid();
      db.prepare('INSERT INTO receipts (id, user_id, kind, ref_id, title, total_shannons, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
        id,
        chat.reader_id,
        'chat',
        chat.id,
        `Chat: ${piece.title}`,
        spent.toString(),
        JSON.stringify({
          pieceId: chat.piece_id,
          publisher: piece.publisher,
          stopReason: reason,
          minutesBilled: paidBlocks * (chat.block_seconds / 60),
          lines: [{ label: `Chat time (${paidBlocks} billed block${paidBlocks === 1 ? '' : 's'}, first block free)`, amountShannons: spent.toString() }],
        }),
        nowIso(),
      );
      db.prepare("UPDATE chats SET status = 'ended', ended_at = ?, stop_reason = ?, receipt_id = ?, pending_invoice_id = NULL WHERE id = ?").run(nowIso(), reason, id, chat.id);
      return id;
    })();

    hub.emit(chatId, { type: 'stopped', reason, receiptId });
    return { receiptId };
  }

  function heartbeat(chatId: string, nowMs = Date.now()): void {
    db.prepare("UPDATE chats SET publisher_seen_ms = ? WHERE id = ? AND status != 'ended'").run(nowMs, chatId);
  }

  async function step(chat: ChatRow, now: number): Promise<void> {
    if (now - chat.publisher_seen_ms > cfg.publisherIdleSeconds * 1000) {
      endChat(chat.id, 'publisher_idle');
      return;
    }

    if (chat.pending_invoice_id) {
      const inv = db.prepare('SELECT * FROM invoices WHERE id = ?').get(chat.pending_invoice_id) as
        | { id: string; payment_hash: string; amount_shannons: string }
        | undefined;
      if (!inv) {
        endChat(chat.id, 'payment_failed');
        return;
      }
      const status = await payments.getInvoiceStatus(inv.payment_hash);
      if (status === 'paid') {
        db.transaction(() => {
          const changed = db.prepare("UPDATE invoices SET status = 'paid', paid_at = ? WHERE id = ? AND status = 'open'").run(nowIso(), inv.id).changes;
          if (changed === 0) return;
          const spent = BigInt(chat.spent_shannons) + BigInt(inv.amount_shannons);
          db.prepare("UPDATE chats SET spent_shannons = ?, pending_invoice_id = NULL, pending_since_ms = NULL, next_bill_ms = ?, warned = 0, status = 'active' WHERE id = ?").run(
            spent.toString(),
            chat.next_bill_ms + chat.block_seconds * 1000,
            chat.id,
          );
          const piece = db.prepare('SELECT title FROM pieces WHERE id = ?').get(chat.piece_id) as { title: string };
          db.prepare('INSERT INTO ledger (id, publisher_id, piece_id, reader_id, source, ref_id, label, amount_shannons, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
            uid(),
            chat.publisher_id,
            chat.piece_id,
            chat.reader_id,
            'chat',
            chat.id,
            `Chat minute on ${piece.title}`,
            inv.amount_shannons,
            nowIso(),
          );
        })();
        hub.emit(chat.id, { type: 'payment_confirmed', amountShannons: inv.amount_shannons }, 'reader');
        return;
      }
      if (status === 'expired' || status === 'cancelled') {
        endChat(chat.id, 'payment_failed');
        return;
      }
      const waited = now - (chat.pending_since_ms ?? now);
      // A payment that reached the node but is not settled yet is in flight: give it more time.
      const limit = (status === 'held' ? cfg.paymentFailSeconds * 2 : cfg.paymentFailSeconds) * 1000;
      if (waited > limit) {
        endChat(chat.id, 'payment_failed');
      } else if (waited > cfg.paymentWarnSeconds * 1000 && !chat.warned) {
        db.prepare("UPDATE chats SET status = 'paused', warned = 1 WHERE id = ?").run(chat.id);
        hub.emit(chat.id, { type: 'warning', reason: 'payment_slow' });
      }
      return;
    }

    if (now >= chat.next_bill_ms) {
      const rate = BigInt(chat.rate_shannons);
      if (BigInt(chat.spent_shannons) + rate > BigInt(chat.cap_shannons)) {
        endChat(chat.id, 'cap_reached');
        return;
      }
      const piece = db.prepare('SELECT title FROM pieces WHERE id = ?').get(chat.piece_id) as { title: string };
      const created = await payments.createInvoice({
        amountShannons: rate,
        description: `Chat: ${piece.title}`.slice(0, 100),
        ttlSeconds: cfg.paymentFailSeconds + 5,
      });
      const invoiceId = uid();
      db.prepare('INSERT INTO invoices (id, user_id, kind, ref_id, amount_shannons, invoice_string, payment_hash, status, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        invoiceId,
        chat.reader_id,
        'chat_block',
        chat.id,
        rate.toString(),
        created.invoice,
        created.paymentHash,
        'open',
        created.expiresAt,
        nowIso(),
      );
      db.prepare('UPDATE chats SET pending_invoice_id = ?, pending_since_ms = ?, warned = 0 WHERE id = ?').run(invoiceId, now, chat.id);
      hub.emit(
        chat.id,
        { type: 'invoice_due', invoiceId, invoice: created.invoice, amountShannons: rate.toString(), dueBy: new Date(now + cfg.paymentFailSeconds * 1000).toISOString() },
        'reader',
      );
    }
  }

  /**
   * A payment can land just after we gave up on it (the chat already ended). Standard invoices cannot be
   * cancelled at the node, so the money is real. Credit it to the publisher and record it on the receipt,
   * so no payment is ever lost. Idempotent: an invoice is settled once.
   */
  async function reconcileLate(): Promise<number> {
    const rows = db
      .prepare(
        `SELECT i.id, i.payment_hash, i.amount_shannons, i.expires_at, c.id AS chat_id, c.piece_id, c.reader_id, c.publisher_id, c.receipt_id
         FROM invoices i JOIN chats c ON c.id = i.ref_id
         WHERE i.kind = 'chat_block' AND i.status = 'open' AND c.status = 'ended'`,
      )
      .all() as Array<{
      id: string;
      payment_hash: string;
      amount_shannons: string;
      expires_at: string;
      chat_id: string;
      piece_id: string;
      reader_id: string;
      publisher_id: string;
      receipt_id: string | null;
    }>;
    let settled = 0;
    for (const inv of rows) {
      const status = await payments.getInvoiceStatus(inv.payment_hash);
      if (status === 'paid') {
        db.transaction(() => {
          const changed = db.prepare("UPDATE invoices SET status = 'paid', paid_at = ? WHERE id = ? AND status = 'open'").run(nowIso(), inv.id).changes;
          if (changed === 0) return;
          const amount = BigInt(inv.amount_shannons);
          const chat = db.prepare('SELECT spent_shannons FROM chats WHERE id = ?').get(inv.chat_id) as { spent_shannons: string };
          db.prepare('UPDATE chats SET spent_shannons = ? WHERE id = ?').run((BigInt(chat.spent_shannons) + amount).toString(), inv.chat_id);
          const piece = db.prepare('SELECT title FROM pieces WHERE id = ?').get(inv.piece_id) as { title: string };
          db.prepare('INSERT INTO ledger (id, publisher_id, piece_id, reader_id, source, ref_id, label, amount_shannons, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
            uid(),
            inv.publisher_id,
            inv.piece_id,
            inv.reader_id,
            'chat',
            inv.chat_id,
            `Chat minute on ${piece.title} (paid late)`,
            inv.amount_shannons,
            nowIso(),
          );
          if (inv.receipt_id) {
            const r = db.prepare('SELECT total_shannons, detail FROM receipts WHERE id = ?').get(inv.receipt_id) as { total_shannons: string; detail: string };
            const detail = JSON.parse(r.detail);
            detail.lines = [...(detail.lines ?? []), { label: 'Payment that arrived after the chat ended', amountShannons: inv.amount_shannons }];
            db.prepare('UPDATE receipts SET total_shannons = ?, detail = ? WHERE id = ?').run((BigInt(r.total_shannons) + amount).toString(), JSON.stringify(detail), inv.receipt_id);
          }
          settled++;
        })();
        hub.emit(inv.chat_id, { type: 'late_payment', amountShannons: inv.amount_shannons }, 'reader');
      } else if (status === 'expired' || status === 'cancelled' || Date.parse(inv.expires_at) < Date.now() - 60_000) {
        // The node refuses payments after expiry, so nothing more can arrive.
        db.prepare("UPDATE invoices SET status = 'expired' WHERE id = ? AND status = 'open'").run(inv.id);
      }
    }
    return settled;
  }

  let lastReconcile = 0;

  async function tick(nowMs = Date.now()): Promise<void> {
    if (running) return;
    running = true;
    try {
      const rows = db.prepare("SELECT * FROM chats WHERE status IN ('active', 'paused')").all() as ChatRow[];
      for (const chat of rows) {
        try {
          await step(chat, nowMs);
        } catch (err) {
          console.error('chat step failed', chat.id, err);
        }
      }
      if (Date.now() - lastReconcile > 5000) {
        lastReconcile = Date.now();
        try {
          await reconcileLate();
        } catch (err) {
          console.error('late payment check failed', err);
        }
      }
    } finally {
      running = false;
    }
  }

  return {
    tick,
    reconcileLate,
    heartbeat,
    endChat,
    getChat,
    start() {
      if (!timer) timer = setInterval(() => void tick(), 1000);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}
export type ChatEngine = ReturnType<typeof createChatEngine>;
