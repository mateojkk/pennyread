# Agent instructions

This repo has two parts. Stay inside your own folder.

- `api/`: the backend. Do not edit it unless asked. If you need an API change, add it under "Requests for the API" at the bottom of this file and the owner will make it.
- `frontend/`: the UI. The UI agent works here.

Last updated: Tue 15 Dec 2026, evening. Submissions close Fri 18 Dec, 23:59 UTC.

## How to use this file

1. Read the whole file, then do the items under "Open to-do list" in order.
2. When an item is finished and works, delete it from the list and commit. Do not leave finished items here.
3. Never commit secrets: no `.env` files, keys or passwords. The KeyWay app ID is public and is fine.

## Open to-do list (API)

### 1. Move the whole app to one Vercel monorepo serverless deployment

The owner wants the Vite frontend and Fastify API served from the same Vercel project (`pennyread`, `https://pennyread-eight.vercel.app`) using a monorepo with Vercel Services / serverless Functions, not Render. The UI agent must not edit `api/`, so the API agent owns this setup and must push it.

Vercel project state already configured:
- Project `pennyread` (`prj_2TRbAaSHXe8VuAYB6MgIvqIda35o`, team `mateodotdevs-projects`), Git branch `main`, Root Directory `.`, Node.js `22.x`.
- Production, Preview and Development env vars already set: `VITE_KEYWAY_APP_ID=keyway_zRzMxrj_j3Jacde8L_X1oZ1R`, `DB_PATH=/tmp/pennyread.db`, `PAYMENTS_PROVIDER=mock`, `MOCK_AUTO_PAY_MS=1500`, `ANCHOR_PROVIDER=none`, `DEV_ROUTES=false`, `ALLOWED_ORIGINS=https://pennyread-eight.vercel.app`.
- `VITE_API_URL` was removed so the frontend calls the API at same origin (`/api/...`, `/healthz`, `/ws/...`). The frontend already works with a relative API URL and detects `/healthz` for simulated payments.
- Production is still serving the previous frontend-only deployment until this push goes out.

What to do:
1. Add a root `vercel.json` defining two services:
   - `frontend`: root `frontend/`, framework `vite`, build command `npm run build`, output directory `dist`, SPA rewrite `/(.*)` to `/index.html`.
   - `backend`: root `api/`, framework `fastify`.
   Add project rewrites sending `/api/(.*)`, `/ws/(.*)` and `/healthz` to the `backend` service, and `/(.*)` to `frontend`.
2. Make the Fastify API a Vercel Function. Vercel detects `api/server.ts`, `api/app.ts`, `api/index.ts`, `api/src/index.ts` etc. inside the `api/` service root. Ensure the entrypoint runs the full setup (open + seed DB, `createPayments()`, `buildApp`, `registerExtras`, anchor service, `engine.start()`, `anchors.start()`) and starts listening with Fastify for Vercel's serverless wrapper. Do not let import-time side effects break cold starts. Node must stay `22.x` (better-sqlite3 fails to install on newer Node); the project is already set to `22.x`.
3. Verify `/healthz`, `/api/pieces`, the SPA route `/piece/piece-macro-notes`, starter credit, unlock, publish, withdraw and the chat WebSocket (`/ws/chats/:chatId` using `@fastify/websocket`) against the deployed same-origin app. WebSocket routing on Vercel Functions must be tested on a real deployment.
4. Watch for two Vercel-specific limits:
   - SQLite in `/tmp/pennyread.db` is ephemeral per function instance: cold starts reset it and instances do not share it. Use persistent storage (for example Turso/libSQL or another managed database) for a reliable hosted demo, or explicitly accept fresh demo data per cold start.
   - The hosted demo must keep the simulated-payments mode unless real paid-node values are configured. Never commit secrets, `.vercel/` or `.env*` files.
5. Commit the deployment changes (including root `vercel.json` and any required API entrypoint/config changes) and push to `origin main` so Git deploys them. Then verify the production URL, remove this item from AGENTS.md, and commit.

## Open to-do list (UI)

What already works and needs no change: all screens exist, the UI calls the real API through `src/services/api.ts`, KeyWay sign-in is wired, Withdraw and Verified original are in, and the KeyWay approval dialogs are replaced with plain-language ones. The hosted UI is at `https://pennyread-eight.vercel.app` (Vercel project `pennyread`, root directory `frontend`) and points at `https://pennyread-api-y2xr.onrender.com` in simulated-payments mode. The owner must add `https://pennyread-eight.vercel.app` to the KeyWay dashboard's allowed origins.

### 1. Recording mode (real node through a tunnel)

For the demo video the owner runs the real Fiber node and API on their PC and opens an ngrok tunnel. The UI then points at the ngrok address through `VITE_API_URL`, and `/healthz` returns `fiber`, so the real KeyWay flow runs.

- Free ngrok shows a warning page to browser requests. In `src/services/api.ts`, add the header `ngrok-skip-browser-warning: 1` to every `fetch` when `VITE_API_URL` contains `ngrok`.
- A browser WebSocket cannot set headers. Test the chat socket through the tunnel. If it is blocked, tell the owner so the chat is recorded against a local API instead.
- The KeyWay origin must match the address the UI runs on (including the port, and `localhost` versus `127.0.0.1`).

### 2. Error handling to check

- Starter credit can now answer `429` (rate limit, or code `CAP_REACHED` when the daily cap is used). It must not block sign-in or crash setup. Show a calm retry message and let the user continue.
- Setup screen: opening the balance takes about 1 minute (sometimes a little more) and KeyWay asks for a second emailed code. Show calm progress and say "Enter the code we emailed you" for the second code. Do not say "taking longer than usual" before 3 minutes.
- A section invoice that expired before payment is rejected by the wallet as not valid. The existing one silent retry in `unlock.ts` covers it. Keep it.
- Every API error body is `{ error: { code, message } }`. Codes the UI should map: `PAYMENT_REQUIRED`, `ALREADY_UNLOCKED`, `ALREADY_GRANTED`, `UNAUTHENTICATED`, `RATE_LIMITED`, `CAP_REACHED`, `INVALID_INPUT`, `NOT_FOUND`, `PAYOUT_FAILED`, `CREDIT_FAILED`. Add `CAP_REACHED` to the mapping.

### 3. Final pass (Wednesday night)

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
