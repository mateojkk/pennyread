# Pennyread

Read, learn and talk to the person behind the work, paid in tiny pieces over Fiber Network (CKB testnet). Built for the Show Me the Use Case: Fiber Network Product Hackathon.

## What is in this repo

- `api/`: the platform backend (Node 20+, TypeScript, Fastify, SQLite). It serves content, creates and confirms unlock payments, grants starter credit, handles publishing, the publisher dashboard, receipts, per-minute chat billing over WebSocket, publisher payouts over Fiber, and proof of publication on CKB.
- `web/`: the UI (not added yet).

## Run the API

```
cd api
npm install
cp .env.example .env
npm run dev      # http://localhost:8787, seeds two demo pieces
npm test         # 35 tests
npm run typecheck
```

By default `PAYMENTS_PROVIDER=mock` and `ANCHOR_PROVIDER=none`, so nothing touches a real network. With `DEV_ROUTES=true`, `POST /api/dev/mock-pay` with `{ invoice }` marks a mock invoice as paid, so you can click through the unlock flow without a node. With `ANCHOR_PROVIDER=mock`, pieces get fake anchor transactions.

## How Fiber and CKB are used

**Fiber**

- Every unlock and every chat minute is a Fiber payment inside a channel: instant and off-chain. The server creates the invoice on its own Fiber node and asks the node for the invoice status before it releases any locked text. It never trusts the client.
- Publisher payouts also go over Fiber. A publisher creates an invoice for the amount they want to withdraw, and the platform node pays it. Earnings are reserved before paying, so the same earnings can never be paid twice, and a failed payment releases the reservation. The network fee is paid by the platform.

**CKB**

- Starter credit is a real CKB transfer from a treasury wallet to the new account (built with CCC).
- Proof of publication: a SHA-256 fingerprint of each piece is written into a CKB data cell, so a publisher can prove what they published and when, and a reader can check it was not changed. The cell data is the 4 bytes `PNR1` followed by the 32-byte fingerprint. The fingerprint is the SHA-256 of this exact JSON text, with keys in this order and sections in reading order: `{"v":1,"title":...,"description":...,"category":...,"sections":[{"title":...,"body":...,"free":true|false}]}`. A data cell of this size needs about 97 CKB of capacity, which stays recoverable.

**Planned next (needs a live Fiber node first)**

- Hold invoices for chat: the reader's money is locked during each minute and only released if the author was present, and cancelled otherwise. Fiber supports hold invoices (`new_invoice` with a payment hash, then `settle_invoice` or `cancel_invoice`).
- Stablecoin credit through Fiber's token channels, so prices do not move with the CKB price.

## Endpoints

Reading: `GET /api/categories`, `GET /api/pieces`, `GET /api/pieces/:id`, `GET /api/sections/:id` (402 when locked), `GET /api/pieces/:id/proof`.
Paying: `POST /api/sections/:id/invoice`, `POST /api/invoices/:id/confirm`, `POST /api/credit/starter`.
Publishing: `POST /api/pieces`, `POST /api/publisher/presence`, `GET /api/publisher/dashboard`, `GET /api/publisher/balance`, `GET /api/publisher/payouts`, `POST /api/publisher/payout`.
Chat: `POST /api/chats`, `GET /api/chats/:id`, `POST /api/chats/:id/stop`, WebSocket `/ws/chats/:chatId?email=`.
Receipts: `GET /api/me/receipts`, `GET /api/receipts/:id`.

## Payments

Everything that touches Fiber sits behind `PaymentsProvider` in `api/src/payments/types.ts`, and everything that writes to CKB for proofs sits behind `AnchorProvider` in `api/src/anchor.ts`. Each has a mock (covered by tests) and a real implementation:

- `FiberPayments`: JSON-RPC to a Fiber node (`new_invoice`, `get_invoice`, `parse_invoice`, `send_payment`, `get_payment`) plus a starter-credit transfer with CCC. **Untested against a live node.**
- `CkbAnchor`: writes the fingerprint cell with CCC. **Untested on a live network.**

Verify them in the payment checks first: S1 node and invoices, S2 cross-pay from a KeyWay wallet, S3 repeated payments, S4 treasury transfer, then a payout and an anchor. The Fiber docs list different invoice state names in different places, so only Paid or Settled count as paid, and Received is treated as not paid yet.

## Identity

`api/src/auth.ts` trusts an `x-user-email` header. This is demo-grade. Replace that one file once we know how to verify a KeyWay session (check S5). WebSocket clients pass `?email=` instead of a header.

## Rules the tests enforce

1. Locked text is never sent before a payment is confirmed.
2. Invoice creation and confirmation are idempotent, so a retry never charges twice.
3. A pending, failed or expired payment never unlocks anything.
4. An unlock, its earning and its receipt are written in one transaction.
5. Starter credit is granted once per account.
6. A chat never bills past its cap, never bills while the publisher is idle, and always ends with a receipt.
7. A payout never exceeds earnings, never pays the same invoice twice, and a failed payout frees the reserved earnings.
8. A piece's fingerprint is stable, can be recomputed from the documented format, and a failed anchor is retried.

All money is a decimal string of shannons (1 credit = 1 CKB = 100,000,000 shannons).

## Security

This repository is public. Never commit keys or a real `.env`. Put `TREASURY_PRIVATE_KEY` and `FIBER_RPC_TOKEN` in your host's secret settings. Testnet only.

## Known limits

- SQLite stores data in a file, so the host needs a persistent disk or you lose data on redeploy. The seed runs on every start and is idempotent.
- A payout stuck in `pending` after a crash keeps its earnings reserved until it is cleaned up by hand.
- No lockfile is committed yet.
- No Dockerfile or deploy config yet.
