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

**Live in the hosted app you open from the link above:** the hosted API runs with `PAYMENTS_PROVIDER=fiber`, wired to our own Fiber node (hosted by a team member for the submission period and reached over a secure tunnel). You can check it yourself: `GET https://pennyread-api-y2xr.onrender.com/healthz` returns `{"ok":true,"payments":"fiber"}`. Invoice creation through the hosted API to the node, starter credit landing for a new reader, and paid section unlocks settling end to end (1 credit deducted, section opened, receipt issued) were all verified live on 17 December 2026. One honest caveat: settlement depends on channel liquidity on our node's route, so an unlock can occasionally fail with a calm "try again" message while a reader's balance is still being prepared. The free API host also sleeps when idle, so the first request can take up to a minute; if the node or tunnel restarts, its address changes and the API must be repointed before payments work again.

**Other limits, plainly:**

- The authors in the demo are invented accounts. Their chat replies are automated, built only from sections the reader has already opened, and the first reply says so.
- Per-minute chat billing is tested against the simulated provider and has not yet run against real Fiber payments.
- Identity is demo-grade: the API trusts the email KeyWay verified, passed in a header. Production must verify the KeyWay session on the server.
- Testnet CKB has no value. KeyWay and Fiber v0.11.0-rc2 are experimental and unaudited.

## Run it yourself

No Fiber node needed. Use Node 22 (Node 24 breaks `better-sqlite3`).

```bash
# API
cd api
npm install
cp .env.example .env        # set DEV_ROUTES=true to use the dev pay route
npm run dev                 # http://localhost:8787, seeds 18 demo pieces in 10 categories
npm test                    # automated tests
npm run typecheck

# Web app (second terminal)
cd frontend
npm ci
npm run dev                 # http://localhost:5174
```

With the default simulated provider, `POST /api/dev/mock-pay` with `{ "invoice": "..." }` marks an invoice paid. To use a real node, set `PAYMENTS_PROVIDER=fiber` with the node's RPC address, and keep `TREASURY_PRIVATE_KEY` and `FIBER_RPC_TOKEN` in your host's secret settings. The web app reads `VITE_API_URL` and `VITE_KEYWAY_APP_ID`.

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
