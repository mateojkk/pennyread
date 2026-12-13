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
      if (chat.pending_invoice_id) {
        db.prepare("UPDATE invoices SET status = 'cancelled' WHERE id = ? AND status = 'open'").run(chat.pending_invoice_id);
      }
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
      if (waited > cfg.paymentFailSeconds * 1000) {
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
        ttlSeconds: cfg.paymentFailSeconds + 60,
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
    } finally {
      running = false;
    }
  }

  return {
    tick,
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
