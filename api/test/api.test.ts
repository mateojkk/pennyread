import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { config } from '../src/config.js';
import { openDb, type DB } from '../src/db.js';
import { MockPayments } from '../src/payments/mock.js';
import { seed } from '../src/seed.js';

const READER = 'reader@example.com';
const PUB_EMAIL = 'maya.collins@pennyread.example';
const H = (email: string) => ({ 'x-user-email': email });

let db: DB;
let payments: MockPayments;
let ctx: Awaited<ReturnType<typeof buildApp>>;
const call = (method: 'GET' | 'POST', url: string, email?: string, payload?: unknown) =>
  ctx.app.inject({ method, url, headers: email ? H(email) : {}, payload: payload as any });

beforeEach(async () => {
  db = openDb(':memory:');
  seed(db);
  payments = new MockPayments();
  ctx = await buildApp({ db, payments });
});
afterEach(async () => {
  await ctx.app.close();
});

const piece = () => call('GET', '/api/pieces/piece-macro-notes').then((r) => r.json());

describe('reading', () => {
  it('lists categories and pieces', async () => {
    expect((await call('GET', '/api/categories')).json().length).toBe(10);
    const list = (await call('GET', '/api/pieces?category=academics')).json();
    expect(list).toHaveLength(1);
    expect(list[0].sectionCount).toBe(5);
    expect(list[0].startingPrice).toBe(config.sectionPriceShannons.toString());
  });

  it('never sends locked text before payment (rule 1)', async () => {
    const p = await piece();
    expect(p.sections[0].body).toBeTruthy();
    for (const s of p.sections.slice(1)) {
      expect(s.body).toBeUndefined();
      expect(s.unlocked).toBe(false);
    }
    const res = await call('GET', '/api/sections/piece-macro-notes-s2', READER);
    expect(res.statusCode).toBe(402);
    expect(res.json().error.code).toBe('PAYMENT_REQUIRED');
  });

  it('free section needs no login', async () => {
    expect((await call('GET', '/api/sections/piece-macro-notes-s1')).statusCode).toBe(200);
  });
});

describe('unlock flow', () => {
  const invoice = async () => (await call('POST', '/api/sections/piece-macro-notes-s2/invoice', READER)).json();

  it('requires sign in', async () => {
    expect((await call('POST', '/api/sections/piece-macro-notes-s2/invoice')).statusCode).toBe(401);
  });

  it('invoice creation is idempotent (rule 2)', async () => {
    const [a, b] = await Promise.all([invoice(), invoice()]);
    expect(a.invoiceId).toBe(b.invoiceId);
    expect((await invoice()).invoiceId).toBe(a.invoiceId);
  });

  it('pending payment does not unlock (rule 3)', async () => {
    const inv = await invoice();
    const res = (await call('POST', `/api/invoices/${inv.invoiceId}/confirm`, READER)).json();
    expect(res.status).toBe('pending');
    expect((await call('GET', '/api/sections/piece-macro-notes-s2', READER)).statusCode).toBe(402);
  });

  it('expired payment never unlocks (rule 3)', async () => {
    const inv = await invoice();
    const row = db.prepare('SELECT payment_hash FROM invoices WHERE id = ?').get(inv.invoiceId) as { payment_hash: string };
    payments.forceExpire(row.payment_hash);
    const res = (await call('POST', `/api/invoices/${inv.invoiceId}/confirm`, READER)).json();
    expect(res.status).toBe('expired');
    expect((await call('GET', '/api/sections/piece-macro-notes-s2', READER)).statusCode).toBe(402);
  });

  it('paid invoice unlocks once, records one earning and one receipt (rules 2 and 4)', async () => {
    const inv = await invoice();
    payments.markPaidByInvoice(inv.invoice);
    const first = (await call('POST', `/api/invoices/${inv.invoiceId}/confirm`, READER)).json();
    const second = (await call('POST', `/api/invoices/${inv.invoiceId}/confirm`, READER)).json();
    expect(first.status).toBe('paid');
    expect(first.section.body).toBeTruthy();
    expect(second.status).toBe('paid');
    expect((db.prepare('SELECT COUNT(*) AS n FROM ledger').get() as { n: number }).n).toBe(1);
    expect((db.prepare('SELECT COUNT(*) AS n FROM unlocks').get() as { n: number }).n).toBe(1);
    expect((await call('GET', '/api/me/receipts', READER)).json()).toHaveLength(1);
    expect((await call('GET', '/api/sections/piece-macro-notes-s2', READER)).statusCode).toBe(200);
    // asking for another invoice for an unlocked section is refused
    const again = await call('POST', '/api/sections/piece-macro-notes-s2/invoice', READER);
    expect(again.statusCode).toBe(409);
    expect(again.json().error.code).toBe('ALREADY_UNLOCKED');
  });

  it("another user cannot confirm someone else's invoice", async () => {
    const inv = await invoice();
    expect((await call('POST', `/api/invoices/${inv.invoiceId}/confirm`, 'other@example.com')).statusCode).toBe(404);
  });

  it('a free section cannot be invoiced', async () => {
    expect((await call('POST', '/api/sections/piece-macro-notes-s1/invoice', READER)).statusCode).toBe(400);
  });
});

describe('starter credit', () => {
  it('is granted once per account (rule 5)', async () => {
    const body = { ckbAddress: 'ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqexample' };
    const a = await call('POST', '/api/credit/starter', READER, body);
    expect(a.statusCode).toBe(200);
    expect(a.json().amountShannons).toBe(config.starterCreditShannons.toString());
    const b = await call('POST', '/api/credit/starter', READER, body);
    expect(b.statusCode).toBe(409);
    expect(b.json().error.code).toBe('ALREADY_GRANTED');
  });
});

describe('publishing and dashboard', () => {
  it('creates a piece whose first section is always free', async () => {
    const res = await call('POST', '/api/pieces', PUB_EMAIL, {
      title: 'My first piece',
      category: 'essays',
      sections: [
        { title: 'One', body: 'Opening', isFree: false },
        { title: 'Two', body: 'Next', priceShannons: '300000000' },
      ],
    });
    expect(res.statusCode).toBe(201);
    const p = (await call('GET', `/api/pieces/${res.json().id}`)).json();
    expect(p.sections[0].isFree).toBe(true);
    expect(p.sections[1].priceShannons).toBe('300000000');
  });

  it('shows earnings after an unlock', async () => {
    const inv = (await call('POST', '/api/sections/piece-macro-notes-s2/invoice', READER)).json();
    payments.markPaidByInvoice(inv.invoice);
    await call('POST', `/api/invoices/${inv.invoiceId}/confirm`, READER);
    const d = (await call('GET', '/api/publisher/dashboard', PUB_EMAIL)).json();
    expect(d.totalEarningsShannons).toBe(config.sectionPriceShannons.toString());
    expect(d.readers).toBe(1);
    expect(d.recentEvents).toHaveLength(1);
  });

  it('reports publisher presence', async () => {
    expect((await piece()).publisherOnline).toBe(false);
    await call('POST', '/api/publisher/presence', PUB_EMAIL);
    expect((await piece()).publisherOnline).toBe(true);
  });
});

describe('chat billing (rule 6)', () => {
  const rate = config.chatRateShannons;
  const start = async (capCredits: bigint) => {
    const res = await call('POST', '/api/chats', READER, { pieceId: 'piece-macro-notes', capShannons: (capCredits * 100_000_000n).toString() });
    expect(res.statusCode).toBe(201);
    return res.json().chatId as string;
  };
  const payPending = async (events: any[]) => {
    const due = events.filter((e) => e.type === 'invoice_due').pop();
    expect(due).toBeTruthy();
    payments.markPaidByInvoice(due.invoice);
  };

  it('first minute is free, then bills per block until the cap, then stops with a receipt', async () => {
    const chatId = await start(4n); // cap 4 credits = 2 paid minutes at 2 credits
    const events: any[] = [];
    ctx.hub.join(chatId, { role: 'reader', send: (m) => events.push(m) });
    const t0 = (ctx.engine.getChat(chatId) as any).started_ms as number;
    const block = config.chatBlockSeconds * 1000;

    ctx.engine.heartbeat(chatId, t0 + 30_000);
    await ctx.engine.tick(t0 + 30_000); // still inside the free minute
    expect(events).toHaveLength(0);

    ctx.engine.heartbeat(chatId, t0 + block + 1000);
    await ctx.engine.tick(t0 + block + 1000); // first paid block is due
    expect(events.map((e) => e.type)).toEqual(['invoice_due']);
    await payPending(events);
    await ctx.engine.tick(t0 + block + 2000);
    expect(events.map((e) => e.type)).toContain('payment_confirmed');
    expect(ctx.engine.getChat(chatId)!.spent_shannons).toBe(rate.toString());

    ctx.engine.heartbeat(chatId, t0 + 2 * block + 1000);
    await ctx.engine.tick(t0 + 2 * block + 1000); // second paid block is due
    await payPending(events);
    await ctx.engine.tick(t0 + 2 * block + 2000);
    expect(ctx.engine.getChat(chatId)!.spent_shannons).toBe((rate * 2n).toString());

    ctx.engine.heartbeat(chatId, t0 + 3 * block + 1000);
    await ctx.engine.tick(t0 + 3 * block + 1000); // third would exceed the cap
    const ended = ctx.engine.getChat(chatId)!;
    expect(ended.status).toBe('ended');
    expect(ended.stop_reason).toBe('cap_reached');
    expect(BigInt(ended.spent_shannons)).toBeLessThanOrEqual(4n * 100_000_000n);
    expect(events.at(-1).type).toBe('stopped');
    expect((await call('GET', `/api/receipts/${ended.receipt_id}`, READER)).json().totalShannons).toBe((rate * 2n).toString());
    // the publisher was paid for both billed minutes
    const d = (await call('GET', '/api/publisher/dashboard', PUB_EMAIL)).json();
    expect(d.totalEarningsShannons).toBe((rate * 2n).toString());
  });

  it('stops without charging when the publisher never shows up', async () => {
    const chatId = await start(10n);
    const t0 = (ctx.engine.getChat(chatId) as any).started_ms as number;
    await ctx.engine.tick(t0 + 61_000);
    const c = ctx.engine.getChat(chatId)!;
    expect(c.status).toBe('ended');
    expect(c.stop_reason).toBe('publisher_idle');
    expect(c.spent_shannons).toBe('0');
  });

  it('warns, then stops with payment_failed when an invoice is not paid in time', async () => {
    const chatId = await start(10n);
    const events: any[] = [];
    ctx.hub.join(chatId, { role: 'reader', send: (m) => events.push(m) });
    const t0 = (ctx.engine.getChat(chatId) as any).started_ms as number;
    const billAt = t0 + config.chatBlockSeconds * 1000 + 1000;
    ctx.engine.heartbeat(chatId, billAt);
    await ctx.engine.tick(billAt);
    ctx.engine.heartbeat(chatId, billAt + 16_000);
    await ctx.engine.tick(billAt + 16_000);
    expect(events.some((e) => e.type === 'warning')).toBe(true);
    expect(ctx.engine.getChat(chatId)!.status).toBe('paused');
    ctx.engine.heartbeat(chatId, billAt + 31_000);
    await ctx.engine.tick(billAt + 31_000);
    expect(ctx.engine.getChat(chatId)!.stop_reason).toBe('payment_failed');
    expect(ctx.engine.getChat(chatId)!.spent_shannons).toBe('0');
  });

  it('reader can stop at any time and gets a receipt', async () => {
    const chatId = await start(10n);
    const res = (await call('POST', `/api/chats/${chatId}/stop`, READER)).json();
    expect(res.reason).toBe('reader_stopped');
    expect(res.receiptId).toBeTruthy();
  });

  it('rejects a limit that is too low, and chatting with yourself', async () => {
    expect((await call('POST', '/api/chats', READER, { pieceId: 'piece-macro-notes', capShannons: '100000000' })).statusCode).toBe(400);
    expect((await call('POST', '/api/chats', PUB_EMAIL, { pieceId: 'piece-macro-notes', capShannons: '1000000000' })).statusCode).toBe(400);
  });
});
