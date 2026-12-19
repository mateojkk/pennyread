# Agent instructions

This repo has two parts. Stay inside your own folder.

- `api/`: the backend. Do not edit it unless asked. If you need an API change, add it under "Requests for the API" at the bottom of this file and the owner will make it.
- `frontend/`: the UI. The UI agent works here.

Last updated: Sat 19 Dec 2026. Submissions closed Fri 18 Dec 2026, 23:59 UTC; features are frozen. Do not push code unless the owner asks.

## How to use this file

1. Read the whole file. From-scratch run instructions (simulated quick look and full local Fiber node + API + UI) are in `README.md` under "Run it yourself".
2. Features are frozen after the deadline. Keep changes to docs or explicit owner requests; when an item is finished and works, delete it from the list and commit. Do not leave finished items here.
3. Never commit secrets: no `.env` files, keys or passwords. The KeyWay app ID is public and is fine.

## Live payments (for the backend dev): Render API → local Fiber node

**Current status (Sat 19 Dec 2026):** the local Fiber stack is **stopped and disabled at boot** at the owner's request. `fiber-node`, `fiber-rpc-proxy`, `fiber-tunnel`, `fiber-p2p-tunnel`, `fiber-keep-awake` and `tunnel-watchdog.timer` are all disabled/inactive; ports 8227 and 8230 are closed. Node data, keys and its open channel are intact in `~/fiber-node/`. Only `pennyread-api.service` (local API on `:8787`) is still running. Because the tunnel is down, the hosted Render API cannot reach the node: the hosted UI is interface-only and real payments there will fail until the stack is restarted and Render is repointed. To run and test real payments from scratch, follow `README.md` → "Run it yourself" → "Full stack with the Fiber node".

When running, the real Fiber node runs on the owner's PC as systemd user services (unit files in `~/.config/systemd/user/`):

- `fiber-node`: FNN v0.11.0-rc2 on CKB testnet. Data in `~/fiber-node/`; JSON-RPC on `127.0.0.1:8227`.
- `fiber-rpc-proxy`: bearer-token auth reverse proxy on `127.0.0.1:8230` in front of the node RPC. Token is in `~/fiber-node/rpc-token` (secret, mode 600).
- `fiber-tunnel`: Cloudflare quick tunnel to the RPC proxy. Current public HTTPS URL is in `~/fiber-node/tunnel.log`.
- `fiber-p2p-tunnel`: Cloudflare tunnel for the node's announced P2P address.
- `fiber-keep-awake` / `tunnel-watchdog.timer`: keep-awake service and a 3-minute tunnel watchdog (`/home/lowki/bin/tunnel-watchdog.sh`, log `~/fiber-node/watchdog.log`) that repoints the tunnel URL when it changes.
- `pennyread-api`: local API on `:8787` reading `api/.env` (real mode, local only).

The deployed UI is `https://usepennyread.vercel.app`; the deployed API is the Render service `pennyread-api` at `https://pennyread-api-y2xr.onrender.com` (configured with `PAYMENTS_PROVIDER=fiber` pointing at the last tunnel URL).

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

- To bring the hosted stack back: `systemctl --user enable --now fiber-node fiber-rpc-proxy fiber-tunnel fiber-p2p-tunnel fiber-keep-awake tunnel-watchdog.timer`, then read the new tunnel URL and update `FIBER_RPC_URL` in Render. For local-only testing, start just `fiber-node`; local `api/.env` points at `http://127.0.0.1:8227` directly.
- The quick tunnel URL changes whenever `fiber-tunnel.service` restarts or the machine reboots. If `/healthz` stops reporting `fiber` or invoices fail, get the new URL and update `FIBER_RPC_URL` in Render.
- The user services stop when the owner logs out or reboots unless linger is on. Run `sudo loginctl enable-linger lowki` once on the node machine.
- Render free tier sleeps after 15 minutes idle and takes 30–60 seconds to wake; the node stays up locally.
- Node/treasury address is `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsq0k6eupxxgxvsnrvfa0vcgl88hwr4hfhcqtxs0p3` (same key as `~/fiber-node/treasury-key`). At stop time the node had a `ChannelReady` public channel with CkbNode-1 (`02b6d4e3ab86a2ca2fad6fae0ecb2e1e559e0b911939872a90abdda6d20302be71`), last seen around 914 CKB local / 136 CKB remote balance, so inbound liquidity exists once the node runs again. If that channel closes or liquidity runs out, open another per README step 4.

### Treasury key (important)

`TREASURY_PRIVATE_KEY` is a signing key, not an address. The API's `sendStarterCredit` uses `ccc.SignerCkbPrivateKey`, which expects a plain 32-byte secp256k1 private key (64 hex, no `0x`) and derives the standard address above.

The owner's wallet address `ckt1qrejnmlar3r452tcg57gvq8patctcgy8acync0hxfnyka35ywafvkqgjpw3yprspmqyy2ljqv80t2a2y2ytw98x9qqvr09ud` is an OmniLock script (code hash `0xf329effd1c475a2978453c8600e1eaf0bc2087ee093c3ee64cc96ec6847752cb`). It cannot be used as `TREASURY_PRIVATE_KEY` as-is: an address cannot sign, and OmniLock needs a different signer/witness than CCC's plain secp256k1 signer. To use that wallet's ~99,999 testnet CKB, send CKB from it to the node/treasury address above. If you instead replace the node key with another plain secp256k1 key, stop the services, replace `~/fiber-node/treasury-key`, `~/fiber-node/data/ckb/key` and `TREASURY_PRIVATE_KEY`, delete `~/fiber-node/data/fiber` (the node identity changes), and restart. Note that FNN encrypts `data/ckb/key` in place on first start with `FIBER_SECRET_KEY_PASSWORD`; `~/fiber-node/treasury-key` is the plaintext copy the API needs.

Do not put an address in `TREASURY_PRIVATE_KEY`; the API will fail on starter credit and anchors.

## Post-submission status (UI)

Features are frozen; there is no open to-do list. All screens exist, the UI calls the API through `src/services/api.ts`, KeyWay sign-in is wired, Withdraw and Verified original are in, and the KeyWay approval dialogs are plain-language. The hosted UI is at `https://usepennyread.vercel.app` (Vercel project `pennyread`, root directory `frontend`) and points at `https://pennyread-api-y2xr.onrender.com`. The owner added `https://usepennyread.vercel.app` to KeyWay's allowed origins; sign-in works, but the hosted API cannot reach the stopped local Fiber node.

Done from the 17 Dec list:

- Error handling: `CAP_REACHED` is mapped in `errors.ts`/`api.ts`; a `429`/`CAP_REACHED` starter-credit response does not block sign-in or setup (`fiber.ts`); the one silent expired-invoice retry in `unlock.ts` is kept. There is no separate setup screen rendered anymore: progress copy lives in `CreditOverlay`, and `AppContext` still exposes `setupSlow` with a 90-second timer (unused by any component).
- Profile: API added `bio` and `username` columns plus `GET`/`PATCH /api/me/profile` (returns `{ id, email, displayName, username, bio }`, validates username claims). The UI loads and saves profile fields through the API (`utils/identity.ts`; `KeyWayBridge.tsx` hydrates on sign-in) and keeps a local cache for offline.

Still open / known limits:

- Author pages for **other** users still show hardcoded/placeholder bios (`getPublicAuthorBio` in `identity.ts`); there is no public API field for another user's bio.
- Starter-credit claimed state is still per-browser (`localStorage` key `pennyread.starterClaimed.v1:<email>`), not read from the API.
- Reader withdrawals: only `POST /api/publisher/payout` exists (publisher earnings). Reader "Cash out" closes KeyWay channels back to the account address; it is not recorded in API receipts.
- KeyWay's hosted Fiber node allows one active browser/device per account (`DEVICE_IN_USE`) and its balance is mirrored per browser in `localStorage`, so a second browser or phone can show a missing/stale balance and cannot reliably pay. This was not resolved before the deadline.
- Mobile/desktop parity was not fully resolved; the last reported real unlock failure on the hosted API occurred inside KeyWay's `payInvoice` (no TLC reached our node). Payments log `[pay] payment failed` and `[pay] no route` to the browser console for diagnosis.
- Hosted real payments require restarting the local node stack and repointing Render's `FIBER_RPC_URL` (see "Live payments" above).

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
cp .env.example .env     # set DEV_ROUTES=true and ALLOWED_ORIGINS=http://localhost:5174,http://127.0.0.1:5174
npm run dev              # http://localhost:8787

cd frontend              # second terminal
npm ci
npm run dev              # http://localhost:5174
```

`README.md` → "Run it yourself" has the full from-scratch guide, including running the real local Fiber node with testnet funds and a channel.

- With `DEV_ROUTES=true` and the default mock payments, `POST /api/dev/mock-pay` with `{ "invoice": "<the invoice>" }` marks an invoice as paid, so you can test unlocks without paying anything.
- Local real mode is already configured in `api/.env` (gitignored): `PAYMENTS_PROVIDER=fiber`, `FIBER_RPC_URL=http://127.0.0.1:8227`, `ALLOWED_ORIGINS=http://localhost:5174,http://127.0.0.1:5174`; start it with `systemctl --user start pennyread-api` or `npm run dev`. The local Fiber node is currently stopped, so start `fiber-node` (or follow the README node steps) before testing real payments.
- Demo pieces: `piece-macro-notes` and `piece-pay-for-the-paragraph`.
- Demo publisher emails: `maya.collins@pennyread.example` and `daniel.ortiz@pennyread.example`.
- Set `ALLOWED_ORIGINS` in `api/.env` to your dev server's address (the UI runs on `http://localhost:5174`, not the 5173 hardcoded in `.env.example`).
- On Node 24 with npm 12, `better-sqlite3` can fail to install. Use Node 22.

## UI hard rules

- No technical words in anything the user sees: CKB, Fiber, wallet, channel, invoice, blockchain, crypto, token, gas, fee, hash, transaction. Say credit, balance, unlock and earnings.
- No demo, mock or placeholder labels in the UI. The only environment notice is one slim Testnet banner.
- Whole credits only.
- The first section of every piece is free and needs no login. Ask for sign-in at the first paid action.

## Requests for the API

Done: `users` has `bio` and `username` columns; `GET`/`PATCH /api/me/profile` return `{ id, email, displayName, username, bio }` for the signed-in user, with username claim validation.

Still open:

- A starter-credit status route (for example `GET /api/credit/starter`, or `starterGrantedAt` in the profile response) so the UI can hide the free-credit claim on any device, not only in the browser where it was used.
- A withdraw route for any signed-in reader: create an invoice in the user's own wallet and let the platform node pay it, like `POST /api/publisher/payout` but not publisher-only, or let that route serve readers too. Record each withdrawal so it can appear in receipts.
- A public profile read (for example bio on piece/author responses or `GET /api/authors/:name`) so author pages can show another user's bio instead of the local placeholder.
