# Agent instructions

This repo has two parts. Stay inside your own folder.

- `api/`: the backend. Do not edit it unless asked. If you need an API change, add it under "Requests for the API" at the bottom of this file and the owner will make it.
- `frontend/`: the UI. The UI agent works here.

Last updated: Thu 17 Dec 2026, evening. Submissions close Fri 18 Dec, 23:59 UTC.

## How to use this file

1. Read the whole file, then do the items under "Open to-do list" in order.
2. When an item is finished and works, delete it from the list and commit. Do not leave finished items here.
3. Never commit secrets: no `.env` files, keys or passwords. The KeyWay app ID is public and is fine.

## Live payments (for the backend dev): Render API → local Fiber node

The real Fiber node runs on the owner's PC as systemd user services (unit files in `~/.config/systemd/user/`):

- `fiber-node`: FNN v0.11.0-rc2 on CKB testnet. Data in `~/fiber-node/`; JSON-RPC on `127.0.0.1:8227`.
- `fiber-rpc-proxy`: bearer-token auth reverse proxy on `127.0.0.1:8230` in front of the node RPC. Token is in `~/fiber-node/rpc-token` (secret, mode 600).
- `fiber-tunnel`: Cloudflare quick tunnel to the proxy. Current public HTTPS URL is in `~/fiber-node/tunnel.log`.
- `pennyread-api`: local API on `:8787` reading `api/.env` (real mode, local only).

The deployed UI is `https://usepennyread.vercel.app`; the deployed API is the Render service `pennyread-api` at `https://pennyread-api-y2xr.onrender.com`.

### Wire Render to the local node

In Render → `pennyread-api` → Environment (or update `render.yaml`, which currently hardcodes `PAYMENTS_PROVIDER=mock`), set:

- `PAYMENTS_PROVIDER=fiber`
- `FIBER_RPC_URL=<tunnel root URL, no trailing slash>`
- `FIBER_RPC_TOKEN=<contents of ~/fiber-node/rpc-token>`
- `TREASURY_PRIVATE_KEY=<contents of ~/fiber-node/treasury-key>` (64 hex chars, no `0x`)
- `FIBER_CURRENCY=Fibt`
- `ALLOWED_ORIGINS=https://usepennyread.vercel.app` (comma-separate extra origins if needed)
- Keep `ANCHOR_PROVIDER=none`, `DEV_ROUTES=false`, `MOCK_AUTO_PAY_MS=0`.

Get the current tunnel URL and secret values on the node machine:

```bash
grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' ~/fiber-node/tunnel.log | tail -1
cat ~/fiber-node/rpc-token
cat ~/fiber-node/treasury-key
```

Never commit those secret values. After saving the Render env vars, Render restarts the API. Check:

```bash
curl -s https://pennyread-api-y2xr.onrender.com/healthz
# expect {"ok":true,"payments":"fiber"}

# tunnel rejects unauthenticated calls with 401 and answers node_info with the bearer token
URL=$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' ~/fiber-node/tunnel.log | tail -1)
TOKEN=$(cat ~/fiber-node/rpc-token)
curl -s -X POST "$URL" -H 'content-type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"jsonrpc":"2.0","id":1,"method":"node_info","params":[]}'
```

Notes:

- The quick tunnel URL changes whenever `fiber-tunnel.service` restarts or the machine reboots. If `/healthz` stops reporting `fiber` or invoices fail, get the new URL and update `FIBER_RPC_URL` in Render.
- The user services stop when the owner logs out or reboots unless linger is on. Run `sudo loginctl enable-linger lowki` once on the node machine.
- Render free tier sleeps after 15 minutes idle and takes 30–60 seconds to wake; the node stays up locally.
- Node status now: 2 testnet peers, 0 channels. Node/treasury address is `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsq0k6eupxxgxvsnrvfa0vcgl88hwr4hfhcqtxs0p3` (same key as `~/fiber-node/treasury-key`, funded with 300,000 testnet CKB). It still needs an open channel / inbound liquidity before unlocks can settle.

### Treasury key (important)

`TREASURY_PRIVATE_KEY` is a signing key, not an address. The API's `sendStarterCredit` uses `ccc.SignerCkbPrivateKey`, which expects a plain 32-byte secp256k1 private key (64 hex, no `0x`) and derives the standard address above.

The owner's wallet address `ckt1qrejnmlar3r452tcg57gvq8patctcgy8acync0hxfnyka35ywafvkqgjpw3yprspmqyy2ljqv80t2a2y2ytw98x9qqvr09ud` is an OmniLock script (code hash `0xf329effd1c475a2978453c8600e1eaf0bc2087ee093c3ee64cc96ec6847752cb`). It cannot be used as `TREASURY_PRIVATE_KEY` as-is: an address cannot sign, and OmniLock needs a different signer/witness than CCC's plain secp256k1 signer. To use that wallet's ~99,999 testnet CKB, send CKB from it to the node/treasury address above. If you instead replace the node key with another plain secp256k1 key, stop the services, replace `~/fiber-node/treasury-key`, `~/fiber-node/data/ckb/key` and `TREASURY_PRIVATE_KEY`, delete `~/fiber-node/data/fiber` (the node identity changes), and restart.

Do not put an address in `TREASURY_PRIVATE_KEY`; the API will fail on starter credit and anchors.

## Open to-do list (UI)

What already works and needs no change: all screens exist, the UI calls the real API through `src/services/api.ts`, KeyWay sign-in is wired, Withdraw and Verified original are in, and the KeyWay approval dialogs are replaced with plain-language ones. The hosted UI is at `https://usepennyread.vercel.app` (Vercel project `pennyread`, root directory `frontend`) and points at `https://pennyread-api-y2xr.onrender.com` (still simulated-payments mode until the Render env vars above are set to `fiber`). The owner must add `https://usepennyread.vercel.app` to the KeyWay dashboard's allowed origins.

### 1. Error handling to check

- Starter credit can now answer `429` (rate limit, or code `CAP_REACHED` when the daily cap is used). It must not block sign-in or crash setup. Show a calm retry message and let the user continue.
- Setup screen: opening the balance takes about 1 minute (sometimes a little more) and KeyWay asks for a second emailed code. Show calm progress and say "Enter the code we emailed you" for the second code. Do not say "taking longer than usual" before 3 minutes.
- A section invoice that expired before payment is rejected by the wallet as not valid. The existing one silent retry in `unlock.ts` covers it. Keep it.
- Every API error body is `{ error: { code, message } }`. Codes the UI should map: `PAYMENT_REQUIRED`, `ALREADY_UNLOCKED`, `ALREADY_GRANTED`, `UNAUTHENTICATED`, `RATE_LIMITED`, `CAP_REACHED`, `INVALID_INPUT`, `NOT_FOUND`, `PAYOUT_FAILED`, `CREDIT_FAILED`. Add `CAP_REACHED` to the mapping.

### 2. Credits from CKB, withdrawals and profile

- CKB sent to the account address must become credits by itself, immediately. Watch the account address while the user is signed in (not only while the balance screen is open), prepare the balance as soon as money arrives, and retry a failed open. Show "preparing your balance" while it happens.
- A single channel open is capped at 1,000 credits (`MAX_OPEN_SHANNONS`). If the account holds more, keep opening channels until the whole amount is covered, or raise the cap.
- Credits must be withdrawable: a "Cash out" action in Account & details (and on the balance screen) returning credit to the user's account address, with a plain confirmation and the amount shown before and after. No technical words in the flow.
- Never show a credit the node cannot spend. This is fixed in the balance logic; keep the rule for every new screen and every new balance source.
- Profile: let the user edit their name and bio, and show them on the profile and author pages.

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
- Local real mode is already configured in `api/.env` (gitignored): `PAYMENTS_PROVIDER=fiber`, `FIBER_RPC_URL=http://127.0.0.1:8227`, `ALLOWED_ORIGINS=http://localhost:5174,http://127.0.0.1:5174`; start it with `systemctl --user start pennyread-api` or `npm run dev`.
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

- Database: `users` already stores `email`, `display_name`, `ckb_address`, `starter_granted_at` and `starter_tx`, which is how a claim is known. Add a `bio TEXT` column (a small migration like the existing `pieces` ones).
- `GET /api/profile` and `PATCH /api/profile` for the signed-in user, storing and returning `{ displayName, bio }`.
- A starter-credit status route (for example `GET /api/credit/starter`, or `starterGrantedAt` in the profile response) so the UI can hide the free-credit claim on any device, not only in the browser where it was used.
- A withdraw route for any signed-in user: create an invoice in the user's own wallet and let the platform node pay it, like `POST /api/publisher/payout` but not publisher-only, or let that route serve readers too. Record each withdrawal so it can appear in receipts.
