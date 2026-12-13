import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAnchorService, MockAnchor } from '../src/anchor.js';
import { buildApp } from '../src/app.js';
import { config } from '../src/config.js';
import { openDb, type DB } from '../src/db.js';
import { registerExtras } from '../src/extras.js';
import { MockPayments } from '../src/payments/mock.js';
import { seed } from '../src/seed.js';

const READER = 'reader@example.com';
const PUB = 'maya.collins@pennyread.example';
const OTHER_PUB = 'daniel.ortiz@pennyread.example';
const CREDIT = 100_000_000n;
const H = (email: string) => ({ 'x-user-email': email });

let db: DB;
let payments: MockPayments;
let ctx: Awaited<ReturnType<typeof buildApp>>;
const call = (method: 'GET' | 'POST', url: string, email?: string, payload?: unknown) =>
  ctx.app.inject({ method, url, headers: email ? H(email) : {}, payload: payload as any });

/** The reader unlocks sections 2..(1+n) of Maya's piece, so Maya earns n credits. */
async function earn(n: number) {
  for (let i = 2; i < 2 + n; i++) {
    const inv = (await call('POST', `/api/sections/piece-macro-notes-s${i}/invoice`, READER)).json();
    payments.markPaidByInvoice(inv.invoice);
    await call('POST', `/api/invoices/${inv.invoiceId}/confirm`, READER);
  }
}
const payoutInvoice = async (credits: bigint) => (await payments.createInvoice({ amountShannons: credits * CREDIT, description: 'payout', ttlSeconds: 600 })).invoice;
const balance = async (email = PUB) => (await call('GET', '/api/publisher/balance', email)).json();

beforeEach(async () => {
  db = openDb(':memory:');
  seed(db);
  payments = new MockPayments();
  ctx = await buildApp({ db, payments });
  registerExtras(ctx.app, { db, payments });
});
afterEach(async () => {
  await ctx.app.close();
});

describe('publisher payouts over Fiber', () => {
  it('requires sign in', async () => {
    expect((await call('GET', '/api/publisher/balance')).statusCode).toBe(401);
    expect((await call('POST', '/api/publisher/payout', undefined, { invoice: 'x'.repeat(20) })).statusCode).toBe(401);
  });

  it('pays earnings out through the payment provider and reduces the balance', async () => {
    await earn(3);
    expect((await balance()).availableShannons).toBe((3n * CREDIT).toString());
    const res = await call('POST', '/api/publisher/payout', PUB, { invoice: await payoutInvoice(2n) });
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('paid');
    expect(res.json().amountShannons).toBe((2n * CREDIT).toString());
    const b = await balance();
    expect(b.availableShannons).toBe(CREDIT.toString());
    expect(b.paidOutShannons).toBe((2n * CREDIT).toString());
    expect(payments.sent.size).toBe(1);
  });

  it('is idempotent: the same invoice never pays twice', async () => {
    await earn(3);
    const invoice = await payoutInvoice(1n);
    const a = (await call('POST', '/api/publisher/payout', PUB, { invoice })).json();
    const b = (await call('POST', '/api/publisher/payout', PUB, { invoice })).json();
    expect(b.payoutId).toBe(a.payoutId);
    expect(payments.sent.size).toBe(1);
    expect((await balance()).availableShannons).toBe((2n * CREDIT).toString());
  });

  it('refuses more than the available balance', async () => {
    await earn(1);
    const res = await call('POST', '/api/publisher/payout', PUB, { invoice: await payoutInvoice(2n) });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('INSUFFICIENT_BALANCE');
    expect(res.json().availableShannons).toBe(CREDIT.toString());
    expect(payments.sent.size).toBe(0);
  });

  it('refuses amounts below the minimum', async () => {
    await earn(1);
    const tiny = (await payments.createInvoice({ amountShannons: config.minPayoutShannons - 1n, description: 'p', ttlSeconds: 60 })).invoice;
    expect((await call('POST', '/api/publisher/payout', PUB, { invoice: tiny })).statusCode).toBe(400);
  });

  it('a failed payment releases the reservation so the earnings can be withdrawn again', async () => {
    await earn(2);
    payments.failNextPayments = 1;
    const failed = await call('POST', '/api/publisher/payout', PUB, { invoice: await payoutInvoice(2n) });
    expect(failed.statusCode).toBe(502);
    expect(failed.json().error.code).toBe('PAYOUT_FAILED');
    expect((await balance()).availableShannons).toBe((2n * CREDIT).toString());
    const retry = await call('POST', '/api/publisher/payout', PUB, { invoice: await payoutInvoice(2n) });
    expect(retry.statusCode).toBe(200);
    expect((await balance()).availableShannons).toBe('0');
  });

  it('two simultaneous payouts cannot spend the same earnings', async () => {
    await earn(2);
    const [a, b] = await Promise.all([
      call('POST', '/api/publisher/payout', PUB, { invoice: await payoutInvoice(2n) }),
      call('POST', '/api/publisher/payout', PUB, { invoice: await payoutInvoice(2n) }),
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 400]);
    expect(payments.sent.size).toBe(1);
  });

  it("one publisher cannot use another's earnings or reuse their invoice", async () => {
    await earn(2);
    expect((await call('POST', '/api/publisher/payout', OTHER_PUB, { invoice: await payoutInvoice(1n) })).statusCode).toBe(400);
    const invoice = await payoutInvoice(1n);
    await call('POST', '/api/publisher/payout', PUB, { invoice });
    expect((await call('POST', '/api/publisher/payout', OTHER_PUB, { invoice })).statusCode).toBe(409);
  });

  it('rejects text that is not an invoice', async () => {
    await earn(1);
    expect((await call('POST', '/api/publisher/payout', PUB, { invoice: 'not an invoice at all' })).statusCode).toBe(400);
  });

  it('lists payouts', async () => {
    await earn(2);
    await call('POST', '/api/publisher/payout', PUB, { invoice: await payoutInvoice(1n) });
    const list = (await call('GET', '/api/publisher/payouts', PUB)).json();
    expect(list).toHaveLength(1);
    expect(list[0].status).toBe('paid');
  });
});

describe('proof of publication on CKB', () => {
  it('gives a stable fingerprint that anyone can recompute', async () => {
    const a = (await call('GET', '/api/pieces/piece-macro-notes/proof')).json();
    const b = (await call('GET', '/api/pieces/piece-macro-notes/proof')).json();
    expect(a.contentHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(b.contentHash).toBe(a.contentHash);
    expect(a.anchored).toBe(false);

    // Recompute from the documented format, independently of the server code.
    const piece = db.prepare('SELECT title, description FROM pieces WHERE id = ?').get('piece-macro-notes') as { title: string; description: string };
    const sections = db.prepare('SELECT title, body, is_free FROM sections WHERE piece_id = ? ORDER BY idx').all('piece-macro-notes') as Array<{ title: string; body: string; is_free: number }>;
    const text = JSON.stringify({
      v: 1,
      title: piece.title,
      description: piece.description,
      category: 'Academics',
      sections: sections.map((s) => ({ title: s.title, body: s.body, free: !!s.is_free })),
    });
    expect(a.contentHash).toBe('0x' + createHash('sha256').update(text, 'utf8').digest('hex'));
  });

  it('different pieces have different fingerprints', async () => {
    const a = (await call('GET', '/api/pieces/piece-macro-notes/proof')).json();
    const b = (await call('GET', '/api/pieces/piece-pay-for-the-paragraph/proof')).json();
    expect(a.contentHash).not.toBe(b.contentHash);
  });

  it('anchors unanchored pieces and exposes the transaction', async () => {
    const anchor = new MockAnchor();
    const service = createAnchorService(db, anchor);
    expect(await service.sweep()).toBe(2);
    const proof = (await call('GET', '/api/pieces/piece-macro-notes/proof')).json();
    expect(proof.anchored).toBe(true);
    expect(proof.txHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(proof.explorerUrl).toBe(config.explorerTxUrl + proof.txHash);
    expect(anchor.anchored).toContain(proof.contentHash);
    expect(await service.sweep()).toBe(0); // nothing left to do
  });

  it('retries a failed anchor on the next sweep', async () => {
    const anchor = new MockAnchor();
    anchor.failNext = 2;
    const service = createAnchorService(db, anchor);
    expect(await service.sweep()).toBe(0);
    expect((await call('GET', '/api/pieces/piece-macro-notes/proof')).json().anchored).toBe(false);
    expect(await service.sweep()).toBe(2);
    expect((await call('GET', '/api/pieces/piece-macro-notes/proof')).json().anchored).toBe(true);
  });

  it('does nothing when anchoring is turned off', async () => {
    expect(await createAnchorService(db, null).sweep()).toBe(0);
  });

  it('returns 404 for an unknown piece', async () => {
    expect((await call('GET', '/api/pieces/nope/proof')).statusCode).toBe(404);
  });
});
