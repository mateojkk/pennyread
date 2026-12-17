# Pennyread: technical breakdown

Pennyread lets people read a piece one section at a time and chat with its author by the minute. Every payment is a Fiber payment on testnet. This document says what is real, what is measured, and what is simulated.

## How Fiber and CKB are used

- **Fiber Network** carries every payment: section unlocks, per-minute chat billing and publisher payouts. A reader opens one channel and then pays many tiny invoices from it, instantly and off-chain.
- **CKB** is the base layer under Fiber. It secures the funds in each channel (opening and closing a channel are on-chain CKB transactions), it sends starter credit as a normal CKB transfer, and it holds the proof of publication described below.
- **Our own Fiber node** (FNN v0.11.0-rc2) runs next to the API. It creates an invoice for each unlock, reports when the invoice is paid, and pays publisher payout invoices.
- **KeyWay** (`@ckb-keyway/react`, an email-code wallet SDK, testnet only) gives readers sign-in, a wallet and a Fiber balance with no crypto words in the UI.

## Payment flow for one unlock

1. The reader taps Read on. The UI asks the API for an invoice for that section.
2. The API asks our Fiber node for an invoice (`new_invoice`) and stores it.
3. The UI pays that invoice from the reader's KeyWay balance.
4. The UI asks the API to confirm. The API asks the node for the invoice status (`get_invoice`).
5. Only when the node says Paid does the API record the unlock, the receipt and the publisher's earning, in one database transaction, and return the locked text. Locked text is never sent before this.

Confirm is idempotent: repeating it never charges or credits twice. A failed or expired payment unlocks nothing.

## Other Fiber and CKB features

- **Chat billing:** a per-minute rate, a spending limit chosen by the reader, auto-stop at the limit or when the author goes idle, and a receipt at the end.
- **Publisher payouts over Fiber:** a publisher creates an invoice in their own wallet for the amount to withdraw and our node pays it. Earnings are reserved before paying, the same invoice cannot pay twice, and a failed payout releases the reserved money.
- **Starter credit:** the server sends CKB from a funded treasury wallet to a new reader's address with the CCC library. One grant per account, a per-minute rate limit and a daily cap on grants.
- **Proof of publication on CKB:** a fingerprint (hash) of each piece is written into a CKB cell with the data `PNR1` followed by the 32-byte content hash. A writer can prove what they published and when. Anyone can recompute the hash.

## Measured on CKB testnet (15 December 2026)

| What | Result |
| --- | --- |
| Invoice created by the API through our node | 394.75 ms |
| Confirm after payment (status Paid, section returned) | 141.35 ms |
| Fiber payment from a KeyWay wallet | a few seconds each |
| Ten 2 CKB invoices paid one after another from KeyWay | 9 paid; the 10th had expired before payment |
| Channel opening: our node | ready in 53 s |
| Channel opening: KeyWay wallet | about 1 minute, sometimes a little more |
| Publisher payout of 1 CKB over Fiber | paid in about 4.5 s, fee 0.001 CKB (100,000 shannons) |
| Starter credit of 500 CKB | sent and committed in 7.38 s; balance rose by exactly 500 CKB |
| Proof cells | 2 pieces anchored; each cell holds 97 CKB |
| Automated tests | 35 passing |

Proof transactions on the Pudge explorer:

- https://pudge.explorer.nervos.org/transaction/0x9a49592842e2274b0cc080c1e6c446a4b51deacb3dabee2247935d63d4a7c021
- https://pudge.explorer.nervos.org/transaction/0x92905a3e0a15bc59f6bd521058bbfc236dd704b12e29d129f9720ceb09ae6202

Starter credit transaction: https://pudge.explorer.nervos.org/transaction/0xc969539c551556ccde71a48c40eabb0b118db1aed85cb0192bd2b5fe485707fb

## What is real and what is simulated

**Real, on CKB testnet, with our own Fiber node:**
- Invoice creation, payment and confirmation for a section unlock.
- Publisher payout over Fiber.
- Starter credit sent from the treasury as an on-chain transfer.
- Proof-of-publication cells.

**Limited in the hosted site:**
- The hosted site at the submission link runs live Fiber payments (`PAYMENTS_PROVIDER=fiber`): the API on Render is wired over a secure tunnel to our own Fiber node, hosted by a team member for the submission period. `GET https://pennyread-api-y2xr.onrender.com/healthz` returns `{"ok":true,"payments":"fiber"}`. Verified live on 17 December 2026: invoice creation and invoice-status checks through the hosted API to the node, and starter credit landing for a new reader (500 credits). Not yet verified on the hosted build: a paid unlock settling end to end — payment currently fails route-not-found pending inbound liquidity on the node's channel. The free API host sleeps when idle (first request up to a minute), and if the node/tunnel restarts the tunnel address changes and the API must be repointed.
- Starter credit comes from a testnet treasury, not a card or mobile-money top-up. Testnet CKB has no value.
- The authors in the demo are invented accounts. Their chat replies are automated: scripted answers built only from sections the reader has already opened, and the first reply is labelled as automated.
- Per-minute chat billing is implemented and tested against the simulated payment provider. It has not yet been run against real Fiber payments.
- Sign-in identity: the API identifies a reader by the email that KeyWay verified, passed in a request header. This is demo-grade. A production version must verify the KeyWay session on the server.
- KeyWay and Fiber v0.11.0-rc2 are experimental and unaudited.

## Security notes

- Testnet only. No real money is at risk.
- Keys and secrets stay on the server and are never in the browser or the repository.
- Rate limits on every route, tighter limits on invoice creation and starter credit, and a daily cap on starter grants.
- Locked content is released only after the node confirms payment. Payments are idempotent.

## Roadmap

- Next 30 days: verify KeyWay sessions on the server, run chat billing on real Fiber payments, hold invoices so readers only pay for minutes the author was present, and run a pilot with real writers.
- 30 to 90 days: card and mobile-money top-ups through a licensed partner, stablecoin credit (our node already lists the RUSD token), a non-custodial browser-node mode, and a pay-per-section API for AI agents.
- Before any real-money launch: an independent security audit and legal advice on holding customer funds in each launch region.
