import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import { z, ZodError } from 'zod';
import { config as defaultConfig, type Config } from './config.js';
import { nowIso, uid, type DB, type UserRow } from './db.js';
import { ApiError } from './errors.js';
import { optionalUser, requireUser, userFromEmail } from './auth.js';
import { createChatEngine, Hub, type ChatRow } from './chat.js';
import { createAiAuthor } from './aiAuthor.js';
import { MockPayments } from './payments/mock.js';
import type { PaymentsProvider } from './payments/types.js';

interface SectionRow {
  id: string;
  piece_id: string;
  idx: number;
  title: string;
  body: string;
  price_shannons: string;
  is_free: number;
}
interface InvoiceRow {
  id: string;
  user_id: string;
  kind: string;
  ref_id: string;
  amount_shannons: string;
  invoice_string: string;
  payment_hash: string;
  status: string;
  expires_at: string;
}

const idParam = z.object({ id: z.string().min(1).max(100) });
const PRESENCE_WINDOW_MS = 30_000;

export interface AppDeps {
  db: DB;
  payments: PaymentsProvider;
  cfg?: Config;
}

export async function buildApp({ db, payments, cfg = defaultConfig }: AppDeps) {
  // trustProxy: behind Render or a tunnel, rate limits must see the real client address, not the proxy's.
  const app = Fastify({ logger: process.env.NODE_ENV !== 'test', trustProxy: true });
  await app.register(cors, { origin: cfg.allowedOrigins });
  await app.register(rateLimit, { max: 600, timeWindow: '1 minute' });
  await app.register(websocket);

  // Be forgiving about request bodies: a POST with no body, no content-type or an empty JSON body is treated as {}.
  app.removeAllContentTypeParsers();
  const parseBody = (_req: unknown, body: unknown, done: (err: Error | null, value?: unknown) => void) => {
    const text = typeof body === 'string' ? body.trim() : '';
    if (!text) return done(null, {});
    try {
      done(null, JSON.parse(text));
    } catch {
      done(new ApiError(400, 'INVALID_INPUT', 'Invalid JSON body.'));
    }
  };
  app.addContentTypeParser('application/json', { parseAs: 'string' }, parseBody);
  app.addContentTypeParser('*', { parseAs: 'string' }, parseBody);

  const hub = new Hub();
  const engine = createChatEngine({ db, payments, hub, cfg });
  const ai = createAiAuthor({ db, hub, engine });
  ai.start();

  app.setErrorHandler((err: any, _req, reply) => {
    if (err instanceof ApiError) {
      return reply.status(err.status).send({ error: { code: err.code, message: err.message }, ...err.extra });
    }
    if (err instanceof ZodError) {
      const message = err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ');
      return reply.status(400).send({ error: { code: 'INVALID_INPUT', message } });
    }
    if (err?.statusCode === 400) {
      return reply.status(400).send({ error: { code: 'INVALID_INPUT', message: 'That request was not valid.' } });
    }
    if (err?.statusCode === 429) {
      return reply.status(429).send({ error: { code: 'RATE_LIMITED', message: 'Slow down a little.' } });
    }
    app.log.error(err);
    return reply.status(500).send({ error: { code: 'INTERNAL', message: 'Something went wrong. Try again.' } });
  });

  // ---------- helpers ----------
  const publisherOnline = (publisherId: string): boolean => {
    if (ai.isAiAuthor(publisherId)) return true;
    const cutoff = Date.now() - PRESENCE_WINDOW_MS;
    const u = db.prepare('SELECT last_seen_at FROM users WHERE id = ?').get(publisherId) as { last_seen_at: string | null } | undefined;
    if (u?.last_seen_at && Date.parse(u.last_seen_at) > cutoff) return true;
    const c = db.prepare("SELECT 1 FROM chats WHERE publisher_id = ? AND status != 'ended' AND publisher_seen_ms > ?").get(publisherId, cutoff);
    return !!c;
  };

  const isUnlocked = (userId: string, sectionId: string): boolean =>
    !!db.prepare('SELECT 1 FROM unlocks WHERE user_id = ? AND section_id = ?').get(userId, sectionId);

  const sectionPayload = (s: SectionRow) => ({
    id: s.id,
    pieceId: s.piece_id,
    index: s.idx,
    title: s.title,
    body: s.body,
    priceShannons: s.price_shannons,
    isFree: !!s.is_free,
  });

  const getSection = (id: string): SectionRow => {
    const s = db.prepare('SELECT * FROM sections WHERE id = ?').get(id) as SectionRow | undefined;
    if (!s) throw new ApiError(404, 'NOT_FOUND', 'Section not found.');
    return s;
  };

  const invoiceView = (inv: InvoiceRow) => ({
    invoiceId: inv.id,
    invoice: inv.invoice_string,
    amountShannons: inv.amount_shannons,
    expiresAt: inv.expires_at,
  });

  /** Idempotent: marks the invoice paid, records the unlock, the earning and the receipt in one transaction. */
  const settleSectionInvoice = (inv: InvoiceRow): void => {
    db.transaction(() => {
      const changed = db.prepare("UPDATE invoices SET status = 'paid', paid_at = ? WHERE id = ? AND status != 'paid'").run(nowIso(), inv.id).changes;
      if (changed === 0) return; // already settled by an earlier call
      const sec = getSection(inv.ref_id);
      const piece = db.prepare('SELECT p.id, p.title, p.publisher_id, u.display_name AS publisher FROM pieces p JOIN users u ON u.id = p.publisher_id WHERE p.id = ?').get(sec.piece_id) as {
        id: string;
        title: string;
        publisher_id: string;
        publisher: string;
      };
      db.prepare('INSERT OR IGNORE INTO unlocks (user_id, section_id, invoice_id, created_at) VALUES (?, ?, ?, ?)').run(inv.user_id, sec.id, inv.id, nowIso());
      db.prepare('INSERT INTO ledger (id, publisher_id, piece_id, reader_id, source, ref_id, label, amount_shannons, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        uid(),
        piece.publisher_id,
        piece.id,
        inv.user_id,
        'unlock',
        inv.id,
        `Unlocked ${sec.title} in ${piece.title}`,
        inv.amount_shannons,
        nowIso(),
      );
      db.prepare('INSERT INTO receipts (id, user_id, kind, ref_id, title, total_shannons, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
        uid(),
        inv.user_id,
        'unlock',
        inv.id,
        `${piece.title}: ${sec.title}`,
        inv.amount_shannons,
        JSON.stringify({ pieceId: piece.id, publisher: piece.publisher, lines: [{ label: sec.title, amountShannons: inv.amount_shannons }] }),
        nowIso(),
      );
    })();
  };

  // ---------- read ----------
  app.get('/healthz', async () => ({ ok: true, payments: payments.name }));

  app.get('/api/categories', async () =>
    db.prepare('SELECT id, name, chat_label AS chatLabel FROM categories ORDER BY name').all(),
  );

  app.get('/api/pieces', async (req) => {
    const { category } = z.object({ category: z.string().optional() }).parse(req.query);
    const rows = db
      .prepare(
        `SELECT p.id, p.title, c.id AS categoryId, c.name AS category, u.display_name AS publisher,
                (SELECT COUNT(*) FROM sections s WHERE s.piece_id = p.id) AS sectionCount,
                (SELECT MIN(CAST(s.price_shannons AS INTEGER)) FROM sections s WHERE s.piece_id = p.id AND s.is_free = 0) AS startingPrice
         FROM pieces p JOIN categories c ON c.id = p.category_id JOIN users u ON u.id = p.publisher_id
         WHERE (? IS NULL OR c.id = ? OR LOWER(c.name) = LOWER(?))
         ORDER BY p.created_at DESC`,
      )
      .all(category ?? null, category ?? null, category ?? null) as Array<Record<string, unknown>>;
    return rows.map((r) => ({ ...r, startingPrice: String(r.startingPrice ?? 0) }));
  });

  app.get('/api/pieces/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    const user = optionalUser(db, req);
    const piece = db
      .prepare(
        `SELECT p.id, p.title, p.description, p.publisher_id, c.id AS categoryId, c.name AS category, c.chat_label AS chatLabel, u.display_name AS publisher
         FROM pieces p JOIN categories c ON c.id = p.category_id JOIN users u ON u.id = p.publisher_id WHERE p.id = ?`,
      )
      .get(id) as any;
    if (!piece) throw new ApiError(404, 'NOT_FOUND', 'Piece not found.');
    const sections = db.prepare('SELECT * FROM sections WHERE piece_id = ? ORDER BY idx').all(id) as SectionRow[];
    const unlocked = new Set(
      user ? (db.prepare('SELECT section_id FROM unlocks WHERE user_id = ?').all(user.id) as Array<{ section_id: string }>).map((r) => r.section_id) : [],
    );
    return {
      id: piece.id,
      title: piece.title,
      description: piece.description,
      category: piece.category,
      categoryId: piece.categoryId,
      chatLabel: piece.chatLabel,
      publisher: piece.publisher,
      publisherOnline: publisherOnline(piece.publisher_id),
      chatRateShannons: cfg.chatRateShannons.toString(),
      blockSeconds: cfg.chatBlockSeconds,
      sections: sections.map((s) => {
        const open = !!s.is_free || unlocked.has(s.id);
        return {
          id: s.id,
          index: s.idx,
          title: s.title,
          priceShannons: s.price_shannons,
          isFree: !!s.is_free,
          unlocked: open,
          ...(open ? { body: s.body } : {}),
        };
      }),
    };
  });

  app.get('/api/sections/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    const s = getSection(id);
    if (s.is_free) return sectionPayload(s);
    const user = optionalUser(db, req);
    if (user && isUnlocked(user.id, s.id)) return sectionPayload(s);
    throw new ApiError(402, 'PAYMENT_REQUIRED', 'Unlock this section to read it.', { priceShannons: s.price_shannons });
  });

  // ---------- payments ----------
  const inflight = new Map<string, Promise<InvoiceRow>>();

  app.post('/api/sections/:id/invoice', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req) => {
    const { id } = idParam.parse(req.params);
    const user = requireUser(db, req);
    const sec = getSection(id);
    if (sec.is_free) throw new ApiError(400, 'INVALID_INPUT', 'This section is free.');
    if (isUnlocked(user.id, sec.id)) throw new ApiError(409, 'ALREADY_UNLOCKED', 'You already unlocked this section.');

    const reuse = () =>
      db.prepare("SELECT * FROM invoices WHERE user_id = ? AND kind = 'section' AND ref_id = ? AND status = 'open' AND expires_at > ? ORDER BY created_at DESC LIMIT 1").get(user.id, sec.id, nowIso()) as InvoiceRow | undefined;

    const existing = reuse();
    if (existing) return invoiceView(existing);

    const key = `${user.id}:${sec.id}`;
    let pending = inflight.get(key);
    if (!pending) {
      pending = (async () => {
        const piece = db.prepare('SELECT title FROM pieces WHERE id = ?').get(sec.piece_id) as { title: string };
        const created = await payments.createInvoice({
          amountShannons: BigInt(sec.price_shannons),
          description: `${piece.title}: ${sec.title}`.slice(0, 100),
          ttlSeconds: cfg.invoiceTtlSeconds,
        });
        const row: InvoiceRow = {
          id: uid(),
          user_id: user.id,
          kind: 'section',
          ref_id: sec.id,
          amount_shannons: sec.price_shannons,
          invoice_string: created.invoice,
          payment_hash: created.paymentHash,
          status: 'open',
          expires_at: created.expiresAt,
        };
        db.prepare('INSERT INTO invoices (id, user_id, kind, ref_id, amount_shannons, invoice_string, payment_hash, status, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
          row.id, row.user_id, row.kind, row.ref_id, row.amount_shannons, row.invoice_string, row.payment_hash, row.status, row.expires_at, nowIso(),
        );
        return row;
      })().finally(() => inflight.delete(key));
      inflight.set(key, pending);
    }
    return invoiceView(await pending);
  });

  app.post('/api/invoices/:id/confirm', async (req) => {
    const { id } = idParam.parse(req.params);
    const user = requireUser(db, req);
    const inv = db.prepare('SELECT * FROM invoices WHERE id = ? AND user_id = ?').get(id, user.id) as InvoiceRow | undefined;
    if (!inv) throw new ApiError(404, 'NOT_FOUND', 'Invoice not found.');
    if (inv.kind !== 'section') throw new ApiError(400, 'INVALID_INPUT', 'Only section invoices are confirmed here.');

    const unlockedReply = () => ({ status: 'paid', unlocked: true, section: sectionPayload(getSection(inv.ref_id)) });
    if (inv.status === 'paid') return unlockedReply();

    // The provider is the source of truth. A payment that arrived late still counts.
    const status = await payments.getInvoiceStatus(inv.payment_hash);
    if (status === 'paid') {
      settleSectionInvoice(inv);
      return unlockedReply();
    }
    if (status === 'expired' || status === 'cancelled' || Date.parse(inv.expires_at) < Date.now()) {
      db.prepare("UPDATE invoices SET status = 'expired' WHERE id = ? AND status = 'open'").run(inv.id);
      return { status: 'expired', unlocked: false };
    }
    return { status: 'pending', unlocked: false };
  });

  app.post('/api/credit/starter', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req) => {
    const body = z.object({ ckbAddress: z.string().min(10).max(250) }).parse(req.body);
    const user = requireUser(db, req);
    // Global cap so the treasury cannot be drained: at most N starter grants in any 24 hours.
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const grantedToday = (db.prepare('SELECT COUNT(*) AS n FROM users WHERE starter_granted_at > ?').get(since) as { n: number }).n;
    if (grantedToday >= cfg.starterDailyCap) throw new ApiError(429, 'CAP_REACHED', 'Starter credit is busy right now. Try again later.');
    const claimed = db.prepare('UPDATE users SET starter_granted_at = ?, ckb_address = ? WHERE id = ? AND starter_granted_at IS NULL').run(nowIso(), body.ckbAddress, user.id);
    if (claimed.changes === 0) throw new ApiError(409, 'ALREADY_GRANTED', 'Starter credit was already added.');
    try {
      const { txHash } = await payments.sendStarterCredit({ ckbAddress: body.ckbAddress, amountShannons: cfg.starterCreditShannons });
      db.prepare('UPDATE users SET starter_tx = ? WHERE id = ?').run(txHash, user.id);
      return { txHash, amountShannons: cfg.starterCreditShannons.toString() };
    } catch (err) {
      app.log.error(err);
      db.prepare('UPDATE users SET starter_granted_at = NULL WHERE id = ?').run(user.id);
      throw new ApiError(502, 'CREDIT_FAILED', 'We could not add your starter credit. Try again.');
    }
  });

  // ---------- publishing ----------
  app.post('/api/pieces', async (req, reply) => {
    const user = requireUser(db, req);
    const body = z
      .object({
        title: z.string().trim().min(1).max(140),
        category: z.string().min(1),
        description: z.string().max(1000).default(''),
        sections: z
          .array(
            z.object({
              title: z.string().trim().min(1).max(140),
              body: z.string().min(1).max(50_000),
              priceShannons: z.string().regex(/^\d+$/).optional(),
              isFree: z.boolean().optional(),
            }),
          )
          .min(1)
          .max(50),
      })
      .parse(req.body);
    const cat = db.prepare('SELECT id FROM categories WHERE id = ? OR LOWER(name) = LOWER(?)').get(body.category, body.category) as { id: string } | undefined;
    if (!cat) throw new ApiError(400, 'INVALID_INPUT', 'Unknown category.');
    const pieceId = uid();
    db.transaction(() => {
      db.prepare('INSERT INTO pieces (id, publisher_id, category_id, title, description, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(pieceId, user.id, cat.id, body.title, body.description, nowIso());
      body.sections.forEach((s, i) => {
        const free = i === 0 || s.isFree === true; // the first section is always free
        const price = s.priceShannons && BigInt(s.priceShannons) > 0n ? s.priceShannons : cfg.sectionPriceShannons.toString();
        db.prepare('INSERT INTO sections (id, piece_id, idx, title, body, price_shannons, is_free) VALUES (?, ?, ?, ?, ?, ?, ?)').run(uid(), pieceId, i, s.title, s.body, free ? '0' : price, free ? 1 : 0);
      });
    })();
    return reply.status(201).send({ id: pieceId });
  });

  app.post('/api/publisher/presence', async (req) => {
    const user = requireUser(db, req);
    db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(nowIso(), user.id);
    return { ok: true };
  });

  app.get('/api/publisher/dashboard', async (req) => {
    const user = requireUser(db, req);
    const sum = (sql: string, ...args: unknown[]) => {
      const rows = db.prepare(sql).all(...args) as Array<{ amount_shannons: string }>;
      return rows.reduce((a, r) => a + BigInt(r.amount_shannons), 0n);
    };
    const total = sum('SELECT amount_shannons FROM ledger WHERE publisher_id = ?', user.id);
    const readers = (db.prepare('SELECT COUNT(DISTINCT reader_id) AS n FROM ledger WHERE publisher_id = ?').get(user.id) as { n: number }).n;
    const chatSessions = (db.prepare('SELECT COUNT(*) AS n FROM chats WHERE publisher_id = ?').get(user.id) as { n: number }).n;
    const pieces = (db.prepare('SELECT id, title FROM pieces WHERE publisher_id = ? ORDER BY created_at DESC').all(user.id) as Array<{ id: string; title: string }>).map((p) => ({
      id: p.id,
      title: p.title,
      earningsShannons: sum('SELECT amount_shannons FROM ledger WHERE piece_id = ?', p.id).toString(),
    }));
    const recentEvents = (
      db.prepare(
        `SELECT l.id, l.source AS type, l.label, l.amount_shannons AS amountShannons, l.created_at AS at, r.display_name AS readerLabel
         FROM ledger l JOIN users r ON r.id = l.reader_id WHERE l.publisher_id = ? ORDER BY l.created_at DESC LIMIT 20`,
      ).all(user.id) as Array<Record<string, unknown>>
    );
    const activeChats = db
      .prepare(
        `SELECT c.id AS chatId, r.display_name AS readerLabel, c.started_at AS startedAt
         FROM chats c JOIN users r ON r.id = c.reader_id WHERE c.publisher_id = ? AND c.status != 'ended' ORDER BY c.started_at DESC`,
      )
      .all(user.id);
    return { totalEarningsShannons: total.toString(), readers, chatSessions, pieces, recentEvents, activeChats };
  });

  // ---------- chat ----------
  const chatFor = (id: string, user: UserRow): { chat: ChatRow; role: 'reader' | 'publisher' } => {
    const chat = engine.getChat(id);
    if (!chat) throw new ApiError(404, 'NOT_FOUND', 'Chat not found.');
    const role = chat.reader_id === user.id ? 'reader' : chat.publisher_id === user.id ? 'publisher' : null;
    if (!role) throw new ApiError(404, 'NOT_FOUND', 'Chat not found.');
    return { chat, role };
  };

  app.post('/api/chats', async (req, reply) => {
    const user = requireUser(db, req);
    const body = z.object({ pieceId: z.string().min(1), capShannons: z.string().regex(/^\d+$/) }).parse(req.body);
    const piece = db.prepare('SELECT id, publisher_id FROM pieces WHERE id = ?').get(body.pieceId) as { id: string; publisher_id: string } | undefined;
    if (!piece) throw new ApiError(404, 'NOT_FOUND', 'Piece not found.');
    if (piece.publisher_id === user.id) throw new ApiError(400, 'INVALID_INPUT', 'You cannot chat with yourself.');
    const cap = BigInt(body.capShannons);
    if (cap < cfg.chatRateShannons * 2n) throw new ApiError(400, 'INVALID_INPUT', 'Choose a higher limit.');
    if (cap > cfg.maxChatCapShannons) throw new ApiError(400, 'INVALID_INPUT', 'That limit is too high.');

    const existing = db.prepare("SELECT * FROM chats WHERE reader_id = ? AND piece_id = ? AND status != 'ended' LIMIT 1").get(user.id, piece.id) as ChatRow | undefined;
    const reply201 = (c: ChatRow) => ({
      chatId: c.id,
      freeUntil: new Date(c.started_ms + c.block_seconds * 1000).toISOString(),
      rateShannonsPerBlock: c.rate_shannons,
      blockSeconds: c.block_seconds,
    });
    if (existing) return reply.send(reply201(existing));

    const now = Date.now();
    const id = uid();
    db.prepare(
      `INSERT INTO chats (id, piece_id, reader_id, publisher_id, cap_shannons, rate_shannons, block_seconds, status, started_at, started_ms, next_bill_ms, publisher_seen_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
    ).run(id, piece.id, user.id, piece.publisher_id, cap.toString(), cfg.chatRateShannons.toString(), cfg.chatBlockSeconds, nowIso(), now, now + cfg.chatBlockSeconds * 1000, now);
    return reply.status(201).send(reply201(engine.getChat(id)!));
  });

  app.get('/api/chats/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    const user = requireUser(db, req);
    const { chat, role } = chatFor(id, user);
    const messages = db.prepare('SELECT id, role AS "from", text, created_at AS at FROM chat_messages WHERE chat_id = ? ORDER BY created_at').all(id);
    const pending = chat.pending_invoice_id
      ? (db.prepare('SELECT id, invoice_string, amount_shannons FROM invoices WHERE id = ?').get(chat.pending_invoice_id) as { id: string; invoice_string: string; amount_shannons: string })
      : null;
    return {
      id: chat.id,
      role,
      status: chat.status,
      capShannons: chat.cap_shannons,
      spentShannons: chat.spent_shannons,
      rateShannonsPerBlock: chat.rate_shannons,
      blockSeconds: chat.block_seconds,
      startedAt: chat.started_at,
      freeUntil: new Date(chat.started_ms + chat.block_seconds * 1000).toISOString(),
      stopReason: chat.stop_reason,
      receiptId: chat.receipt_id,
      pendingInvoice: pending && role === 'reader' ? { invoiceId: pending.id, invoice: pending.invoice_string, amountShannons: pending.amount_shannons } : null,
      messages,
    };
  });

  app.post('/api/chats/:id/stop', async (req) => {
    const { id } = idParam.parse(req.params);
    const user = requireUser(db, req);
    const { chat, role } = chatFor(id, user);
    const ended = engine.endChat(chat.id, role === 'reader' ? 'reader_stopped' : 'publisher_stopped');
    const after = engine.getChat(chat.id)!;
    return { status: 'ended', reason: after.stop_reason, receiptId: ended?.receiptId ?? null };
  });

  app.get('/ws/chats/:chatId', { websocket: true }, (socket, req) => {
    try {
      const { chatId } = z.object({ chatId: z.string().min(1) }).parse(req.params);
      const email = (req.query as Record<string, string | undefined>).email;
      const user = userFromEmail(db, email);
      if (!user) return socket.close(4401, 'UNAUTHENTICATED');
      const { chat, role } = chatFor(chatId, user);
      const send = (msg: Record<string, unknown>) => {
        if (socket.readyState === 1) socket.send(JSON.stringify(msg));
      };
      const leave = hub.join(chatId, { role, send });
      send({ type: 'hello', role, status: chat.status });
      if (chat.status === 'ended') send({ type: 'stopped', reason: chat.stop_reason, receiptId: chat.receipt_id });
      if (role === 'reader' && chat.pending_invoice_id) {
        const p = db.prepare('SELECT id, invoice_string, amount_shannons FROM invoices WHERE id = ?').get(chat.pending_invoice_id) as { id: string; invoice_string: string; amount_shannons: string } | undefined;
        if (p) send({ type: 'invoice_due', invoiceId: p.id, invoice: p.invoice_string, amountShannons: p.amount_shannons });
      }
      if (role === 'publisher') engine.heartbeat(chatId);

      socket.on('message', (raw: Buffer) => {
        let msg: { type?: string; text?: string };
        try {
          msg = JSON.parse(raw.toString());
        } catch {
          return;
        }
        const live = engine.getChat(chatId);
        if (!live || live.status === 'ended') return;
        if (msg.type === 'heartbeat' && role === 'publisher') {
          engine.heartbeat(chatId);
          db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(nowIso(), user.id);
        } else if (msg.type === 'message' && typeof msg.text === 'string' && msg.text.trim()) {
          const text = msg.text.trim().slice(0, 2000);
          const at = nowIso();
          db.prepare('INSERT INTO chat_messages (id, chat_id, sender_id, role, text, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(uid(), chatId, user.id, role, text, at);
          if (role === 'publisher') engine.heartbeat(chatId);
          hub.emit(chatId, { type: 'message', from: role, text, at });
          if (role === 'reader') void ai.onReaderMessage(chatId);
        }
      });
      socket.on('close', leave);
    } catch (err) {
      socket.close(4400, err instanceof ApiError ? err.code : 'BAD_REQUEST');
    }
  });

  // ---------- profile ----------
  const profileOf = (u: ReturnType<typeof requireUser>) => ({ id: u.id, email: u.email, displayName: u.display_name, username: u.username ?? null, bio: u.bio ?? '' });
  const RESERVED_USERNAMES = new Set(['admin', 'api', 'me', 'pennyread', 'profile', 'settings', 'support', 'login', 'signup']);
  const profileBody = z.object({ username: z.string().trim().min(1).max(30).nullable().optional(), displayName: z.string().trim().min(1).max(80).optional(), bio: z.string().max(500).optional() }).strict();
  app.get('/api/me/profile', async (req) => profileOf(requireUser(db, req)));
  app.patch('/api/me/profile', async (req) => {
    const user = requireUser(db, req);
    const body = profileBody.parse(req.body ?? {});
    let username: string | null = user.username ?? null;
    if (body.username !== undefined) {
      if (body.username === null) { username = null; } else {
        username = body.username.toLowerCase();
        if (!/^[a-z][a-z0-9_]{2,19}$/.test(username) || RESERVED_USERNAMES.has(username)) throw new ApiError(400, 'INVALID_USERNAME', 'Username must be 3-20 characters: lowercase letters, numbers or underscores, starting with a letter.');
        const taken = db.prepare('SELECT id FROM users WHERE username = ? AND id <> ?').get(username, user.id);
        if (taken) throw new ApiError(409, 'USERNAME_TAKEN', 'That username is already taken.');
      }
    }
    try {
      db.prepare('UPDATE users SET username = ?, display_name = ?, bio = ? WHERE id = ?').run(username, body.displayName ?? user.display_name, body.bio ?? user.bio ?? '', user.id);
    } catch (err) {
      if (String(err).includes('UNIQUE')) throw new ApiError(409, 'USERNAME_TAKEN', 'That username is already taken.');
      throw err;
    }
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as typeof user;
    return profileOf(updated);
  });

  // ---------- receipts ----------
  app.get('/api/me/receipts', async (req) => {
    const user = requireUser(db, req);
    return db.prepare('SELECT id, kind, title, total_shannons AS totalShannons, created_at AS createdAt FROM receipts WHERE user_id = ? ORDER BY created_at DESC LIMIT 200').all(user.id);
  });

  app.get('/api/receipts/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    const user = requireUser(db, req);
    const r = db.prepare('SELECT * FROM receipts WHERE id = ? AND user_id = ?').get(id, user.id) as
      | { id: string; kind: string; title: string; total_shannons: string; detail: string; created_at: string }
      | undefined;
    if (!r) throw new ApiError(404, 'NOT_FOUND', 'Receipt not found.');
    return { id: r.id, kind: r.kind, title: r.title, totalShannons: r.total_shannons, createdAt: r.created_at, ...JSON.parse(r.detail) };
  });

  // ---------- dev only (never enabled in production) ----------
  if (cfg.devRoutes && payments instanceof MockPayments) {
    app.post('/api/dev/mock-pay', async (req) => {
      const { invoice } = z.object({ invoice: z.string() }).parse(req.body);
      return { paid: payments.markPaidByInvoice(invoice) };
    });
  }

  app.addHook('onClose', async () => {
    engine.stop();
    ai.stop();
  });
  return { app, engine, hub };
}
