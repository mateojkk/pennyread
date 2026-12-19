<div align="center">

# Pennyread

**Read one section at a time. Talk to the author by the minute. Pay only for what you use.**

Micropayments on [Fiber Network](https://github.com/nervosnetwork/fiber) (CKB), wrapped in an app where nobody has to know what a blockchain is.

[**Open the live app**](https://usepennyread.vercel.app) · [Technical breakdown](docs/TECHNICAL_BREAKDOWN.md) · [How it works](#how-it-works) · [What is real](#what-is-real-and-what-is-simulated)

Built for the *Show Me the Use Case: Fiber Network Product Hackathon*. Testnet only.

</div>

---

## The problem

A good article, a chapter of a study guide, ten minutes with an expert: each is worth a few cents to the right reader. Today none of them can be sold that way. Card payments are built around larger purchases, so writers bundle their work into a monthly subscription or a big course, and readers either pay for far more than they need or walk away. Anyone who has stopped at a paywall for a single answer knows the feeling.

The missing piece is a payment that is **small, instant and cheap enough to disappear**. That is what Fiber is.

## The product

Pennyread is a reading and learning app with three moments of payment, each one a Fiber payment:

| Moment | What the reader does | What happens |
| --- | --- | --- |
| **Unlock** | Reads the free first section, taps *Continue* | One Fiber payment unlocks the next section. Nothing else is bought. |
| **Talk** | Opens a chat with the author, sets a spending limit | The first block is free, then a small payment every minute. It stops at the limit, or if the author goes quiet, and ends with a receipt. |
| **Earn** | A publisher shares a piece | Every unlock and chat minute becomes earnings they can withdraw over Fiber at any time. |

The first section of every piece is free and needs no sign-in. Sign-in appears at the first paid action, with an email code. There is no password, no card form and no word like *wallet* or *invoice* anywhere in the interface: readers see **credits, balance, unlock and earnings**.

## Why this needs Fiber

Pennyread only works if a payment of one credit is not a special event.

- **Instant.** A reader taps and the next paragraph appears. The server confirms payment with its node in about **140 ms** (measured, see below), so there is no waiting screen.
- **Tiny.** A Fiber payment can be a fraction of a cent. A publisher payout of 1 CKB cost **0.001 CKB** in network fee.
- **Repeatable.** One channel serves hundreds of small payments, so a chat that bills every minute is practical. On a base layer alone, a payment per minute would not be.
- **Programmable.** Invoices expire, are checked by the server and can be paid by an automatic, popup-free flow, which is exactly what per-minute chat needs.
- **Backed by CKB.** The same chain secures the channels, delivers starter credit and stores a permanent proof of what was published.

The result is a model that was not practical before: **pay per paragraph, pay per minute, withdraw per cent.**

## How it works

```mermaid
sequenceDiagram
    autonumber
    participant R as Reader (browser)
    participant K as KeyWay (sign-in + balance)
    participant A as Pennyread API
    participant F as Fiber node
    R->>A: Tap Continue on section 2
    A->>F: new_invoice (amount for this section)
    F-->>A: invoice, expires soon
    A-->>R: invoice
    R->>K: pay invoice from reader balance
    K->>F: payment over the channel
    R->>A: confirm
    A->>F: get_invoice
    F-->>A: Paid
    Note over A: One database transaction:<br/>unlock + receipt + publisher earning
    A-->>R: section text
```

The rule that holds the whole thing together: **the API never sends locked text until the node says the invoice is paid.** The client is never trusted. Confirmation is idempotent, so a retry can never charge twice, and an expired or failed payment unlocks nothing.

### Chat with the author

The reader opens a chat and picks a spending limit. Over a WebSocket the server sends a payment request each minute, the app pays it automatically with no popup, and the server confirms. The chat ends at the limit, when the reader stops it, or when the author goes idle (no charge for idle time), and always finishes with a receipt. A payment that arrives a few seconds late is credited, not lost.

### Publishers get paid

A publisher withdraws by creating an invoice in their own account for the amount they want. The platform node pays it over Fiber. Earnings are reserved before paying, the same invoice can never pay twice, and a failed payout releases the reserved money.

### Proof of publication on CKB

A fingerprint of each piece is written into a CKB cell (`PNR1` followed by a 32-byte SHA-256 hash). A writer can prove what they published and when, and a reader can check a piece was not changed. The hash covers a documented JSON layout, so anyone can recompute it. Tap *Verified original* on a piece to see it.

### Starter credit

New readers can claim free starter credit, sent as a normal CKB transfer from a treasury account. Readers who prefer can fund their own balance by copying their account address; the app notices when the funds arrive and adds the credit by itself.

## Measured on CKB testnet (15 December 2026)

| What | Result |
| --- | --- |
| Invoice created by the API through our node | 394.75 ms |
| Confirm after payment (status Paid, section returned) | 141.35 ms |
| Publisher payout of 1 CKB over Fiber | paid in about 4.5 s, network fee 0.001 CKB |
| Starter credit of 500 CKB | sent and committed in 7.38 s |
| Fiber payment from a KeyWay balance | a few seconds each |
| Channel opening | our node 53 s, KeyWay about 1 minute |

Proof cells and the starter credit transfer are on the Pudge explorer:
[proof 1](https://pudge.explorer.nervos.org/transaction/0x9a49592842e2274b0cc080c1e6c446a4b51deacb3dabee2247935d63d4a7c021) ·
[proof 2](https://pudge.explorer.nervos.org/transaction/0x92905a3e0a15bc59f6bd521058bbfc236dd704b12e29d129f9720ceb09ae6202) ·
[starter credit](https://pudge.explorer.nervos.org/transaction/0xc969539c551556ccde71a48c40eabb0b118db1aed85cb0192bd2b5fe485707fb)

We also hit a real edge: in a run of ten 2 CKB invoices paid back to back, the tenth had expired before payment. Invoices are now created at the moment of the tap, and the app retries once with a fresh invoice.

## What is real and what is simulated

We would rather you know exactly what you are looking at.

**Real, on CKB testnet, with our own Fiber node (FNN v0.11.0-rc2):** invoice creation, payment and confirmation for unlocks; publisher payouts over Fiber; starter credit as an on-chain transfer; proof-of-publication cells; sign-in and balance through KeyWay.

**The hosted demo and the team's node:** while the hackathon was running, the hosted API ran with `PAYMENTS_PROVIDER=fiber`, wired over a tunnel to a Fiber node on a team member's machine, and real paid unlocks settled end to end on 17 December 2026 (invoice created, 1 credit paid, section opened, receipt issued). The team's node is **not kept running** after the submission period, so the hosted API can no longer reach a node and real payments on the hosted link will fail; it is there to look at the interface. To run and test real Fiber payments, start your own node and API as described under [Run it yourself](#run-it-yourself-full-stack-with-the-fiber-node-real-testnet-payments).

**Other limits, plainly:**

- The authors in the demo are invented accounts. Their chat replies are automated, built only from sections the reader has already opened, and the first reply says so.
- Per-minute chat billing is tested against the simulated provider and has not yet run against real Fiber payments.
- A KeyWay balance lives in the browser that signs in, and KeyWay's hosted Fiber node allows one active browser/device per account at a time: a balance prepared on one browser is not shown or spendable in another. On a phone or second browser the app may show no balance or ask you to close the other session; use one browser for sign-in, balance and unlocks.
- Identity is demo-grade: the API trusts the email KeyWay verified, passed in a header. Production must verify the KeyWay session on the server.
- Testnet CKB has no value. KeyWay and Fiber v0.11.0-rc2 are experimental and unaudited.

## Run it yourself

Use **Node 22** (Node 24 breaks `better-sqlite3`).

There are two ways to run it:

1. **Quick look** - simulated payments, no node and no testnet funds needed.
2. **Full stack with the Fiber node** - real testnet payments; runs the node, the API and the web app.

### Quick look: simulated payments (no node, no funds)

```bash
# API
cd api
npm install
cp .env.example .env        # then set DEV_ROUTES=true and ALLOWED_ORIGINS=http://localhost:5174,http://127.0.0.1:5174
npm run dev                 # http://localhost:8787, seeds 18 demo pieces in 10 categories
npm test                    # automated tests
npm run typecheck

# Web app (second terminal)
cd frontend
npm ci
npm run dev                 # http://localhost:5174
```

With the simulated provider (`PAYMENTS_PROVIDER=mock`, the default in `api/.env.example`), payments are simulated: `POST /api/dev/mock-pay` with `{ "invoice": "..." }` marks an invoice paid and unlocks work end to end without a node.

### Full stack with the Fiber node (real testnet payments)

This runs the real thing on CKB testnet: a local Fiber node (FNN v0.11.0-rc2) that creates invoices and receives payments, the API wired to it, and the web app paying over Fiber. You will have three processes running: the node, the API and the web app.

You do **not** need a public IP, a server or a tunnel. Your node connects out of the box to CKB testnet over a public RPC and to the public Fiber relay node, and receives reader payments through a channel with that relay (the same setup as the official [Fiber public nodes guide](https://github.com/nervosnetwork/fiber/blob/v0.11.0-rc2/docs/public-nodes.md)).

#### 1. Download the node

```bash
mkdir -p ~/fiber-node && cd ~/fiber-node
curl -LO https://github.com/nervosnetwork/fiber/releases/download/v0.11.0-rc2/fnn_v0.11.0-rc2-x86_64-linux.tar.gz
tar -xzf fnn_v0.11.0-rc2-x86_64-linux.tar.gz
```

Other platforms: use `fnn_v0.11.0-rc2-aarch64-linux-portable.tar.gz`, `fnn_v0.11.0-rc2-x86_64-darwin-portable.tar.gz` or `fnn_v0.11.0-rc2-aarch64-darwin-portable.tar.gz` from the [releases page](https://github.com/nervosnetwork/fiber/releases/tag/v0.11.0-rc2). The archive contains `fnn`, `fnn-cli` and `config/testnet/config.yml`. Copy the testnet config next to the binaries:

```bash
cp config/testnet/config.yml config.yml
```

#### 2. Create the node key and fund its testnet address

The node signs channel funding with a private key at `data/ckb/key`. In this setup one key does both jobs: it is the node's funding key and the API treasury (starter credit / payouts). Generate it once, keeping a second plain copy in `~/fiber-node/treasury-key` for the API. On first start the node encrypts `data/ckb/key` in place with the password you pass in `FIBER_SECRET_KEY_PASSWORD`, so that file can no longer be read as plain text.

```bash
mkdir -p data/ckb
openssl rand -hex 32 > treasury-key
cp treasury-key data/ckb/key
chmod 600 treasury-key data/ckb/key
```

The 64-character key in `treasury-key` is a secret: paste it into `api/.env` (below) and nowhere in git. Use the same node password on every restart.

Print the testnet address of that key (this uses `@ckb-ccc/core`, which `frontend` already installs, so run `npm ci` in `frontend` first):

```bash
cd ~/pennyread/frontend
node --input-type=module -e "
import { ccc } from '@ckb-ccc/core';
const key = process.argv[1].trim();
const signer = new ccc.SignerCkbPrivateKey(new ccc.ClientPublicTestnet(), key);
console.log((await signer.getAddressObjSecp256k1()).toString());
" "$(cat ~/fiber-node/treasury-key)"
```

Send testnet CKB to that address from the [Nervos faucet](https://faucet.nervos.org/) (the faucet allows up to 300,000 CKB per address per calendar month). Opening a 499 CKB channel needs about 561 CKB on the address (499 funded + ~61 CKB change cell + fee). Each starter credit you hand out also sends 500 CKB from this same key, so claim a few thousand CKB if you want to test both.

#### 3. Start the node

```bash
cd ~/fiber-node
FIBER_SECRET_KEY_PASSWORD='pick-a-password' ./fnn -c config.yml -d data --fiber-announce-listening-addr false > node.log 2>&1 &
```

To stop the node later: `pkill -f 'fnn -c config.yml'`.

Wait a few seconds, then check that it is up and connected to the testnet bootnodes:

```bash
./fnn-cli info node_info      # peers_count should be 2 or more, channels 0
```

#### 4. Open a channel to the public testnet relay

Your node needs a public channel with liquidity to receive payments. The public testnet node1 (`02b6d4e3ab86a2ca2fad6fae0ecb2e1e559e0b911939872a90abdda6d20302be71`) accepts public channels of 499 CKB or more (its auto-accept minimum is 400 CKB) and adds 250 CKB of its own. Each side reserves 99 CKB for settlement, so a 499 CKB channel ends up with about 400 CKB spendable on your side and 151 CKB on node1's side; that 151 CKB is your node's incoming capacity for unlocks. The numbers are `local_balance` and `remote_balance` in `list_channels` below; see the [public nodes guide](https://github.com/nervosnetwork/fiber/blob/v0.11.0-rc2/docs/public-nodes.md) for channel reserve rules.

```bash
# connect to the public testnet node1
curl -s http://127.0.0.1:8227 -H 'content-type: application/json' \
  -d '{"id":1,"jsonrpc":"2.0","method":"connect_peer","params":[{"pubkey":"02b6d4e3ab86a2ca2fad6fae0ecb2e1e559e0b911939872a90abdda6d20302be71"}]}'

# open a public 499 CKB channel (499 CKB in hex shannons: 0xb9e459300)
curl -s http://127.0.0.1:8227 -H 'content-type: application/json' \
  -d '{"id":2,"jsonrpc":"2.0","method":"open_channel","params":[{"pubkey":"02b6d4e3ab86a2ca2fad6fae0ecb2e1e559e0b911939872a90abdda6d20302be71","funding_amount":"0xb9e459300","public":true}]}'

# watch until the state is ChannelReady (usually under a minute)
./fnn-cli channel list_channels
```

When ready, `list_channels` shows `local_balance` (what your node can spend, ~400 CKB) and `remote_balance` (what your node can receive in payments, ~150 CKB). If the state is `NegotiatingFunding` or `AwaitingChannelReady`, wait a little: the funding transaction needs an on-chain confirmation. To receive more than ~150 CKB of unlocks, open another channel or fund a larger one.

#### 5. Configure and start the API

```bash
cd ~/pennyread/api
npm install
cp .env.example .env
```

Edit `api/.env` so it looks like this (paste the 64-character key from `~/fiber-node/treasury-key` into `TREASURY_PRIVATE_KEY`):

```dotenv
PORT=8787
DB_PATH=./data/pennyread.db
ALLOWED_ORIGINS=http://localhost:5174,http://127.0.0.1:5174

PAYMENTS_PROVIDER=fiber
MOCK_AUTO_PAY_MS=0
DEV_ROUTES=false

SECTION_PRICE_SHANNONS=100000000
CHAT_RATE_SHANNONS=200000000
CHAT_BLOCK_SECONDS=60
STARTER_CREDIT_SHANNONS=50000000000
INVOICE_TTL_SECONDS=600

FIBER_RPC_URL=http://127.0.0.1:8227
FIBER_RPC_TOKEN=
FIBER_CURRENCY=Fibt
TREASURY_PRIVATE_KEY=<the 64-character key from ~/fiber-node/treasury-key>

MIN_PAYOUT_SHANNONS=100000000
PAYOUT_MAX_FEE_SHANNONS=100000000

ANCHOR_PROVIDER=none
ANCHOR_SWEEP_SECONDS=30
EXPLORER_TX_URL=https://pudge.explorer.nervos.org/transaction/
```

Start it and confirm it reached the node:

```bash
npm run dev      # http://localhost:8787, seeds the demo pieces on start
# in second terminal:
curl -s http://localhost:8787/healthz     # expect {"ok":true,"payments":"fiber"}
```

#### 6. Start the web app

```bash
cd ~/pennyread/frontend
npm ci
npm run dev      # http://localhost:5174
```

Vite proxies `/api`, `/ws` and `/healthz` to the API on port 8787. The bundled KeyWay app ID (`VITE_KEYWAY_APP_ID` in `frontend/.env.example`) is already the default and `http://localhost:5174` is an allowed origin for it. If you serve the UI on another origin, set `VITE_API_URL` / `VITE_KEYWAY_APP_ID` and add that origin to your KeyWay app in the KeyWay dashboard.

#### 7. Try the real payment flow

1. Open `http://localhost:5174`, read the free first section of a piece, then sign in with KeyWay (email code) at the first paid action.
2. Click the credit chip in the header (or **Balance** in the sidebar) to open **Your balance**, then give your reader account testnet funds in one of two ways:
   - click **Claim free credit**: the API sends 500 CKB on-chain from your treasury address to your account address, or
   - click **Fund your balance yourself**, copy the account address, claim testnet CKB on the faucet page that opens, then come back and keep the window open. The app watches for the funds and turns them into spendable credit by itself.
3. Keep the window open while the balance is prepared ("Preparing your balance...", about a minute or two; KeyWay may ask for a second emailed code). The KeyWay-hosted node uses those funds to open a channel and the screen then shows spendable credits. Use the same browser for the whole test: KeyWay allows one active browser per account at a time.
4. Unlock a paid section. One credit moves over Fiber: KeyWay's hosted node -> public testnet node1 -> your local node. The API asks your node for the invoice status and only then opens the section and records the receipt and the publisher's earning.
5. Keep the node running for as long as you test. If you stop it, unlocks fail with a calm "try again" message.

#### Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `./fnn-cli info node_info` cannot connect | The node is not running. Check `tail ~/fiber-node/node.log`. Make sure `FIBER_SECRET_KEY_PASSWORD` is the same password as on first start. |
| `open_channel` returns insufficient balance | The node's address is not funded yet, or the faucet transfer has not confirmed. Check the balance on the explorer for the address from step 2. |
| Channel stays `NegotiatingFunding` | Wait a few blocks; check `./fnn-cli peer list_peers` shows node1. Re-run the connect command if it dropped. |
| API `/healthz` shows `"payments":"mock"` | `PAYMENTS_PROVIDER=fiber` is not set in `api/.env`; restart the API after editing `.env`. |
| Invoice creation returns 500 | The API cannot reach the node: confirm `FIBER_RPC_URL=http://127.0.0.1:8227` and that the node is running. |
| Unlock says "Your balance is still being prepared. Try again in a moment." | Your reader account has no on-chain funds yet, or the app is still opening its channel. Keep the **Your balance** window open and wait a minute or two, then try again. |
| Unlock says "We can't reach the author right now. Try again in a moment." | Your node has no route or no incoming capacity: check that step 4 shows a `ChannelReady` channel with `remote_balance` above 0, and that your local node is running. |
| Unlock says "Your account is open in another browser." | KeyWay's hosted node allows one active browser per account. Close the other session, wait about two minutes, and use one browser. |
| Sign-in fails with an origin error | The page's origin is not allowed by the bundled KeyWay app. Use `http://localhost:5174`, or register another origin in KeyWay. |

To run a publisher withdrawal test, the same funded key is the treasury and the node's channel wallet; earnings accumulated by publishing a piece can be withdrawn once they reach the minimum payout (1 credit).

## Under the hood

```
api/        Fastify 5 + SQLite (better-sqlite3) + zod, TypeScript
            PaymentsProvider (simulated | Fiber JSON-RPC)   AnchorProvider (none | CKB via CCC)
            chat billing engine, payouts, receipts, rate limits
frontend/   React + Vite, KeyWay SDK for sign-in and balance, plain-language UI
docs/       technical breakdown with measurements
```

All money is a decimal string of shannons (1 credit = 1 CKB = 100,000,000 shannons). Nothing uses floating point.

### Rules the tests enforce

1. Locked text is never sent before a payment is confirmed.
2. Invoice creation and confirmation are idempotent, so a retry never charges twice.
3. A pending, failed or expired payment never unlocks anything.
4. An unlock, its earning and its receipt are written in one transaction.
5. Starter credit is granted once per account.
6. A chat never bills past its cap, never bills while the publisher is idle, and always ends with a receipt.
7. A payout never exceeds earnings, never pays the same invoice twice, and a failed payout frees the reserved earnings.
8. A piece's fingerprint is stable, can be recomputed from the documented format, and a failed anchor is retried.

### API at a glance

Reading `GET /api/categories` `GET /api/pieces` `GET /api/pieces/:id` `GET /api/sections/:id` (402 when locked) · Paying `POST /api/sections/:id/invoice` `POST /api/invoices/:id/confirm` `POST /api/credit/starter` · Publishing `POST /api/pieces` `GET /api/publisher/dashboard` `POST /api/publisher/payout` · Chat `POST /api/chats` and WebSocket `/ws/chats/:chatId` · Receipts `GET /api/me/receipts` · Proof `GET /api/pieces/:id/proof`.

Every error is `{ "error": { "code", "message" } }`.

## Roadmap

- **Next 30 days:** verify KeyWay sessions on the server, run chat billing on real Fiber payments, use hold invoices so readers only pay for minutes the author was present, pilot with real writers.
- **30 to 90 days:** card and mobile-money top-ups through a licensed partner, stablecoin credit through Fiber token channels so prices do not move with the CKB price, a non-custodial in-browser node, and pay-per-section access for AI agents.
- **Before any real-money launch:** an independent security audit and legal advice on holding customer funds in each launch region.

## Security

This repository is public. Never commit keys or a real `.env`. Secrets live only in the host's secret settings. Testnet only; no real money is at risk. Every route is rate limited, with tighter limits on invoice creation and starter credit, and a daily cap on starter grants.

---

<div align="center">

**Pennyread: the first paragraph is free. The rest costs a cent.**

</div>
