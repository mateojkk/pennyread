# Agent instructions

This repo has two parts. Stay inside your own folder.

- `api/`: the backend. Do not edit it unless asked. If you need an API change, add it under "Requests for the API" at the bottom of this file and the owner will make it.
- `frontend/`: the UI. The UI agent works here.

Last updated: Tue 15 Dec 2026, evening. Submissions close Fri 18 Dec, 23:59 UTC.

## How to use this file

1. Read the whole file, then do the items under "Open to-do list" in order.
2. When an item is finished and works, delete it from the list and commit. Do not leave finished items here.
3. Never commit secrets: no `.env` files, keys or passwords. The KeyWay app ID is public and is fine.

## Open to-do list (UI)

What already works and needs no change: all screens exist, the UI calls the real API through `src/services/api.ts`, KeyWay sign-in is wired, Withdraw and Verified original are in, and the KeyWay approval dialogs are replaced with plain-language ones.

### 1. Hosted demo mode switch (most important, do this first)

The hosted API is at `https://pennyread-api-y2xr.onrender.com` and runs with simulated payments. Today the UI breaks there: `fiber.pay()` sends `fibt-mock-` invoices to `POST /api/dev/mock-pay`, which does not exist on the hosted API (it is only on a local API started with `DEV_ROUTES=true`).

Do this inside `src/services/fiber.ts` only, so it stays one switch:

- On app start, call `GET /healthz` once and remember `payments` (`mock` or `fiber`).
- When `payments` is `mock` and the invoice starts with `fibt-mock-`: do not call `settleLocalPayment`. Just deduct the amount from the local balance and return. The hosted API marks the invoice paid by itself after about 1.5 seconds, and the existing confirm polling in `unlock.ts` will see it. If `/api/dev/mock-pay` answers (local API with `DEV_ROUTES=true`), the current behaviour can stay.
- In mock mode, `createPayoutRequest` must always return `fibt-mock-<amountShannons>-<16 random hex characters>`, even when a KeyWay node is running. The hosted API rejects real invoices in mock mode.
- In mock mode, skip the KeyWay balance setup (start node, open channel) and the second emailed code. `setupAccount` should still call the starter credit endpoint (it returns a fake transaction), then go straight to ready.
- In mock mode, ignore `invoice_due` socket events in the chat screens. The server pays chat minutes by itself.
- When `payments` is `fiber`, use the real KeyWay flow exactly as it is now.
- Show nothing about any of this in the UI.

Done when: on the hosted API, a new email can sign in, reach ready, unlock a section, start a chat that bills by the minute, withdraw earnings and see a receipt, with no errors.

### 2. Deploy the UI (free)

- Vercel or Netlify, free plan, no card. Root directory `frontend`, build command `npm run build`, output `dist`.
- Environment variables: `VITE_API_URL=https://pennyread-api-y2xr.onrender.com` and `VITE_KEYWAY_APP_ID=keyway_zRzMxrj_j3Jacde8L_X1oZ1R`.
- Add the single-page-app rewrite so refreshing `/piece/123` does not 404: Vercel `frontend/vercel.json` with a rewrite of `/(.*)` to `/index.html`, or Netlify `frontend/public/_redirects` containing `/* /index.html 200`.
- Send the deployed address to the project owner. They must add it to the KeyWay dashboard's allowed origins, and the API's `ALLOWED_ORIGINS` is then tightened to it. Sign-in will fail until the KeyWay origin is added.

### 3. Recording mode (real node through a tunnel)

For the demo video the owner runs the real Fiber node and API on their PC and opens an ngrok tunnel. The UI then points at the ngrok address through `VITE_API_URL`, and `/healthz` returns `fiber`, so the real KeyWay flow runs.

- Free ngrok shows a warning page to browser requests. In `src/services/api.ts`, add the header `ngrok-skip-browser-warning: 1` to every `fetch` when `VITE_API_URL` contains `ngrok`.
- A browser WebSocket cannot set headers. Test the chat socket through the tunnel. If it is blocked, tell the owner so the chat is recorded against a local API instead.
- The KeyWay origin must match the address the UI runs on (including the port, and `localhost` versus `127.0.0.1`).

### 4. Error handling to check

- Starter credit can now answer `429` (rate limit, or code `CAP_REACHED` when the daily cap is used). It must not block sign-in or crash setup. Show a calm retry message and let the user continue.
- Setup screen: opening the balance takes about 1 minute (sometimes a little more) and KeyWay asks for a second emailed code. Show calm progress and say "Enter the code we emailed you" for the second code. Do not say "taking longer than usual" before 3 minutes.
- A section invoice that expired before payment is rejected by the wallet as not valid. The existing one silent retry in `unlock.ts` covers it. Keep it.
- Every API error body is `{ error: { code, message } }`. Codes the UI should map: `PAYMENT_REQUIRED`, `ALREADY_UNLOCKED`, `ALREADY_GRANTED`, `UNAUTHENTICATED`, `RATE_LIMITED`, `CAP_REACHED`, `INVALID_INPUT`, `NOT_FOUND`, `PAYOUT_FAILED`, `CREDIT_FAILED`. Add `CAP_REACHED` to the mapping.

### 5. Final pass (Wednesday night)

Walk the whole demo path on the deployed UI against the hosted API, on a phone-sized screen and a desktop: landing, explore, a piece, the free section, Read on, sign-in, setup, unlock, chat, receipts, publish a piece, earnings, withdraw. Fix anything that errors, shows a technical word or shows a demo label. Then freeze features.

## KeyWay app ID

The app is registered with KeyWay. The app ID is `keyway_zRzMxrj_j3Jacde8L_X1oZ1R`. It is public by design, so it is safe to commit. Pass it to the KeyWay provider through `VITE_KEYWAY_APP_ID` and use the hosted Fiber node mode, which is the default.

KeyWay only allows sign-in from the origins registered in its dashboard. If sign-in fails with an origin error, the address of the dev server (or the hosted site) needs to be added there by the owner.

## Sign-in and identity

- There are no passwords. Users sign in with KeyWay (an email code).
- Send the KeyWay email in the `x-user-email` header on every API call. For the chat WebSocket, pass it as the `?email=` query parameter.
- The API's SQLite database stores app data only: pieces, sections, unlocks, receipts and publisher earnings. It never holds a user's money.
- This identity is demo-grade and will be replaced once the API can verify a KeyWay session. Keep all of it in the small `auth` module in the UI.

## How payments flow

1. Unlock: `POST /api/sections/:id/invoice` returns `{ invoiceId, invoice, amountShannons, expiresAt }`.
2. The UI pays `invoice` from the reader's KeyWay balance (KeyWay SDK: `estimatePayment`, then `payInvoice`).
3. `POST /api/invoices/:id/confirm`. Repeat it every second for up to 20 seconds until the status is `paid`. The response includes the section text.
4. Chat: the server sends an `invoice_due` event over the WebSocket, the UI pays it automatically with no popup, and the server sends `payment_confirmed`.
5. Withdraw: the publisher creates an invoice in their own wallet and sends it to `POST /api/publisher/payout`. The platform node pays it. A node cannot pay an invoice it created itself, so the invoice must come from the publisher's own wallet.

Amounts are strings of shannons (1 credit = 100,000,000). Never use floating point for money.

Create the invoice right when the reader taps, not earlier. An expired invoice is rejected by the wallet with a message that says it is not valid.

A POST with no body is fine: the API treats a missing body or content type as an empty object.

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
- Set `ALLOWED_ORIGINS` in `api/.env` to your dev server's address (the UI runs on `http://localhost:5174`).
- On Node 24 with npm 12, `better-sqlite3` can fail to install. Use Node 22.

## UI hard rules

- No technical words in anything the user sees: CKB, Fiber, wallet, channel, invoice, blockchain, crypto, token, gas, fee, hash, transaction. Say credit, balance, unlock and earnings.
- No demo, mock or placeholder labels in the UI. The only environment notice is one slim Testnet banner.
- Whole credits only.
- The first section of every piece is free and needs no login. Ask for sign-in at the first paid action.

## Requests for the API

(none yet)
