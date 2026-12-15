# Agent instructions

This repo has two parts. Stay inside your own folder.

- `api/`: the backend. Do not edit it unless asked.
- `frontend/`: the UI. The UI agent works here.

## Read first

- `docs/ui-additions.md`: extra screens (Withdraw, and the Verified original badge).
- `README.md`: the endpoint list and how the API works.

## KeyWay app ID

The app is registered with KeyWay. The app ID is `keyway_zRzMxrj_j3Jacde8L_X1oZ1R`. It is public by design, so it is safe to commit. Put it in the UI's env file (for Vite, `VITE_KEYWAY_APP_ID`) and pass it to the KeyWay provider. Use the hosted Fiber node mode, which is the default.

KeyWay only allows sign-in from the origins registered in its dashboard. If sign-in fails with an origin error, the address of your dev server (or the hosted site) needs to be added there.

KeyWay asks for an emailed code at sign-in and again when the balance is set up. The setup screen should expect the second code. Opening the balance takes about one minute, and each payment takes a few seconds.

## Sign-in and identity

- There are no passwords. Users sign in with KeyWay (an email code).
- Send the KeyWay email in the `x-user-email` header on every API call. For the chat WebSocket, pass it as the `?email=` query parameter.
- The API's SQLite database stores app data only: pieces, sections, unlocks, receipts and publisher earnings. It never holds a user's money.
- This identity is demo-grade and will be replaced once we know how to verify a KeyWay session. Keep all of it in one small module in the UI (for example `auth`), so that change touches one file.

## How payments flow

1. Unlock: `POST /api/sections/:id/invoice` returns `{ invoiceId, invoice, amountShannons, expiresAt }`.
2. The UI pays `invoice` from the reader's KeyWay balance (KeyWay SDK: `estimatePayment`, then `payInvoice`).
3. `POST /api/invoices/:id/confirm`. Repeat it every second for up to 20 seconds until the status is `paid`. The response includes the section text.
4. Chat: the server sends an `invoice_due` event over the WebSocket, the UI pays it automatically with no popup, and the server sends `payment_confirmed`.

Amounts are strings of shannons (1 credit = 100,000,000). Never use floating point for money.

Create the invoice right when the reader taps, not earlier. An expired invoice is rejected by the wallet with a message that says it is not valid.

## Hosted demo mode (free hosting)

The hosted API runs with simulated payments, because free hosting cannot keep a Fiber node running. The real payments are shown in the demo video with a local node.

- `GET /healthz` returns `{ ok: true, payments: 'mock' }` or `{ ok: true, payments: 'fiber' }`. When it says `mock`, the UI must skip the KeyWay balance setup and the KeyWay payments. After asking for an invoice, just keep calling `POST /api/invoices/:id/confirm`: the hosted API marks the invoice paid by itself after about 1.5 seconds. Chat minute invoices are paid the same way, so ignore `invoice_due` events.
- Starter credit also works in this mode (it returns a fake transaction), so the setup sheet can be skipped.
- Withdraw works if the invoice text looks like `fibt-mock-<amountShannons>-<16 random hex characters>`, for example `fibt-mock-100000000-` followed by 16 hex characters. The fake invoice generator in the `fiber` module should produce that format.
- Keep all of this inside the `fiber` module, so it is one switch. When `payments` is `fiber`, use the real KeyWay flow.
- Optional, so the hosted site does not depend on KeyWay being up: in this mode let the reader sign in with any email address, with no code.
- Show nothing about this in the UI. The only notice is the Testnet banner.

## Run the API locally (no Fiber node needed)

```
cd api
npm install
cp .env.example .env     # then set DEV_ROUTES=true
npm run dev              # http://localhost:8787
```

- With `DEV_ROUTES=true` and the default mock payments, `POST /api/dev/mock-pay` with `{ "invoice": "<the invoice>" }` marks an invoice as paid, so you can test unlocks without paying anything.
- Demo pieces: `piece-macro-notes` and `piece-pay-for-the-paragraph`.
- Demo publisher emails: `maya.collins@pennyread.example` and `daniel.ortiz@pennyread.example`.
- Set `ALLOWED_ORIGINS` in `api/.env` to your dev server's address (the default is `http://localhost:5173`).

## UI hard rules

- No technical words in anything the user sees: CKB, Fiber, wallet, channel, invoice, blockchain, crypto, token, gas, fee, hash, transaction. Say credit, balance, unlock and earnings.
- No demo, mock or placeholder labels in the UI. The only environment notice is one slim Testnet banner.
- Whole credits only.
- The first section of every piece is free and needs no login. Ask for sign-in at the first paid action.
