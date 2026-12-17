const env = process.env;
const num = (v: string | undefined, d: number) => (v === undefined || v === '' ? d : Number(v));
const big = (v: string | undefined, d: string) => BigInt(v === undefined || v === '' ? d : v);

// All money is in shannons (1 credit = 1 CKB = 100,000,000 shannons).
export const config = {
  port: num(env.PORT, 8787),
  dbPath: env.DB_PATH ?? './data/pennyread.db',
  // Turso (libSQL) embedded replica: when TURSO_DATABASE_URL is set, db.ts
  // opens dbPath as a local replica synced with this primary. Empty = local only.
  tursoDatabaseUrl: env.TURSO_DATABASE_URL ?? '',
  tursoAuthToken: env.TURSO_AUTH_TOKEN ?? '',
  allowedOrigins: (env.ALLOWED_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  sectionPriceShannons: big(env.SECTION_PRICE_SHANNONS, '100000000'),
  chatRateShannons: big(env.CHAT_RATE_SHANNONS, '200000000'),
  chatBlockSeconds: num(env.CHAT_BLOCK_SECONDS, 60),
  maxChatCapShannons: big(env.MAX_CHAT_CAP_SHANNONS, '10000000000'),
  invoiceTtlSeconds: num(env.INVOICE_TTL_SECONDS, 600),
  starterCreditShannons: big(env.STARTER_CREDIT_SHANNONS, '50000000000'),
  starterDailyCap: num(env.STARTER_DAILY_CAP, 50),
  publisherIdleSeconds: num(env.PUBLISHER_IDLE_SECONDS, 60),
  paymentWarnSeconds: num(env.PAYMENT_WARN_SECONDS, 15),
  paymentFailSeconds: num(env.PAYMENT_FAIL_SECONDS, 30),
  paymentsProvider: (env.PAYMENTS_PROVIDER ?? 'mock') as 'mock' | 'fiber',
  mockAutoPayMs: num(env.MOCK_AUTO_PAY_MS, 0),
  devRoutes: env.DEV_ROUTES === 'true',
  seedOnStart: env.SEED_ON_START !== 'false',
  fiberRpcUrl: env.FIBER_RPC_URL ?? 'http://127.0.0.1:8227',
  fiberRpcToken: env.FIBER_RPC_TOKEN ?? '',
  fiberCurrency: env.FIBER_CURRENCY ?? 'Fibt',
  treasuryPrivateKey: env.TREASURY_PRIVATE_KEY ?? '',
  minPayoutShannons: big(env.MIN_PAYOUT_SHANNONS, '100000000'),
  payoutMaxFeeShannons: big(env.PAYOUT_MAX_FEE_SHANNONS, '100000000'),
  anchorProvider: (env.ANCHOR_PROVIDER ?? 'none') as 'none' | 'mock' | 'ckb',
  anchorSweepSeconds: num(env.ANCHOR_SWEEP_SECONDS, 30),
  explorerTxUrl: env.EXPLORER_TX_URL ?? 'https://pudge.explorer.nervos.org/transaction/',
};
export type Config = typeof config;
