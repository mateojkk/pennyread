import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { config } from '../src/config.js';
import { openDb, type DB } from '../src/db.js';
import { MockPayments } from '../src/payments/mock.js';
import { seed } from '../src/seed.js';

const READER = 'reader@example.com';
const PUB = 'maya.collins@pennyread.example';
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

/** Starts a chat and runs the clock to the moment the first paid minute is due. */
async function dueChat() {
  const res = await call('POST', '/api/chats', READER, { pieceId: 'piece-macro-notes', capShannons: '1000000000' });
  const chatId = res.json().chatId as string;
  const events: any[] = [];
  ctx.hub.join(chatId, { role: 'reader', send: (m) => events.push(m) });
  const t0 = (ctx.engine.getChat(chatId) as any).started_ms as number;
  const billAt = t0 + config.chatBlockSeconds * 1000 + 1000;
  ctx.engine.heartbeat(chatId, billAt);
  await ctx.engine.tick(billAt);
  const due = events.find((e) => e.type === 'invoice_due');
  expect(due).toBeTruthy();
  return { chatId, events, billAt, invoice: due.invoice as string };
}

describe('late and in-flight chat payments', () => {
  it('credits a payment that lands after the chat gave up, once, and records it on the receipt', async () => {
    const { chatId, events, billAt, invoice } = await dueChat();
    ctx.engine.heartbeat(chatId, billAt + 31_000);
    await ctx.engine.tick(billAt + 31_000); // gives up: payment_failed
    const ended = ctx.engine.getChat(chatId)!;
    expect(ended.stop_reason).toBe('payment_failed');
    expect(ended.spent_shannons).toBe('0');

    payments.markPaidByInvoice(invoice); // the payment lands anyway
    expect(await ctx.engine.reconcileLate()).toBe(1);
    expect(await ctx.engine.reconcileLate()).toBe(0); // idempotent

    const after = ctx.engine.getChat(chatId)!;
    expect(after.spent_shannons).toBe(config.chatRateShannons.toString());
    expect(events.some((e) => e.type === 'late_payment')).toBe(true);
    const d = (await call('GET', '/api/publisher/dashboard', PUB)).json();
    expect(d.totalEarningsShannons).toBe(config.chatRateShannons.toString());
    const receipt = (await call('GET', `/api/receipts/${ended.receipt_id}`, READER)).json();
    expect(receipt.totalShannons).toBe(config.chatRateShannons.toString());
    expect(receipt.lines.length).toBeGreaterThan(1);
  });

  it('never credits an invoice that was not paid', async () => {
    const { chatId, billAt } = await dueChat();
    ctx.engine.heartbeat(chatId, billAt + 31_000);
    await ctx.engine.tick(billAt + 31_000);
    expect(await ctx.engine.reconcileLate()).toBe(0);
    expect(ctx.engine.getChat(chatId)!.spent_shannons).toBe('0');
  });

  it('gives a payment that is in flight twice as long before failing', async () => {
    const { chatId, billAt, invoice } = await dueChat();
    payments.markHeldByInvoice(invoice);
    ctx.engine.heartbeat(chatId, billAt + 31_000);
    await ctx.engine.tick(billAt + 31_000);
    expect(ctx.engine.getChat(chatId)!.status).not.toBe('ended'); // still waiting
    payments.markPaidByInvoice(invoice);
    await ctx.engine.tick(billAt + 32_000);
    expect(ctx.engine.getChat(chatId)!.spent_shannons).toBe(config.chatRateShannons.toString());
  });

  it('still fails an in-flight payment that never settles', async () => {
    const { chatId, billAt, invoice } = await dueChat();
    payments.markHeldByInvoice(invoice);
    ctx.engine.heartbeat(chatId, billAt + 61_000);
    await ctx.engine.tick(billAt + 61_000);
    expect(ctx.engine.getChat(chatId)!.stop_reason).toBe('payment_failed');
  });
});
