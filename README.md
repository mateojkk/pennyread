# Pennyread

Read, learn and talk to the person behind the work, paid in tiny pieces over Fiber Network (CKB testnet). Built for the Show Me the Use Case: Fiber Network Product Hackathon.

## What is in this repo

- `api/`: the platform backend (Node 20+, TypeScript, Fastify, SQLite). It serves content, creates and confirms unlock payments, grants starter credit, handles publishing, the publisher dashboard, receipts, and per-minute chat billing over WebSocket.
- `web/`: the UI (not added yet).

## Run the API

```
cd api
npm install
cp .env.example .env
npm run dev      # http://localhost:8787, seeds two demo pieces
npm test         # 19 tests
npm run typecheck
```

By default `PAYMENTS_PROVIDER=mock`, so nothing touches a real network. With `DEV_ROUTES=true`, `POST /api/dev/mock-pay` with `{ invoice }` marks a mock invoice as paid, so you can click through the unlock flow without a node.

## Payments

Everything that touches Fiber or CKB sits behind one interface, `PaymentsProvider` in `api/src/payments/types.ts`:

- `createInvoice`, `getInvoiceStatus`, `sendStarterCredit`

Two implementations:

- `MockPayments`: in memory, covered by tests.
- `FiberPayments`: talks JSON-RPC to a Fiber node (`new_invoice`, `get_invoice`) and sends starter credit from a treasury key with CCC. **Untested against a live node.** Verify it in the payment checks first: S1 node and invoices, S2 cross-pay from a KeyWay wallet, S3 repeated payments, S4 treasury transfer. The Fiber docs list different invoice state names in different places, so the status mapping only treats Paid or Settled as paid.

## Identity

`api/src/auth.ts` trusts an `x-user-email` header. This is demo-grade. Replace that one file once we know how to verify a KeyWay session (check S5). WebSocket clients pass `?email=` instead of a header.

## Rules the tests enforce

1. Locked text is never sent before a payment is confirmed.
2. Invoice creation and confirmation are idempotent, so a retry never charges twice.
3. A pending, failed or expired payment never unlocks anything.
4. An unlock, its earning and its receipt are written in one transaction.
5. Starter credit is granted once per account.
6. A chat never bills past its cap, never bills while the publisher is idle, and always ends with a receipt.

All money is a decimal string of shannons (1 credit = 1 CKB = 100,000,000 shannons).

## Security

This repository is public. Never commit keys or a real `.env`. Put `TREASURY_PRIVATE_KEY` and `FIBER_RPC_TOKEN` in your host's secret settings. Testnet only.

## Known limits

- SQLite stores data in a file, so the host needs a persistent disk or you lose data on redeploy. The seed runs on every start and is idempotent.
- No lockfile is committed yet.
- No Dockerfile or deploy config yet.
