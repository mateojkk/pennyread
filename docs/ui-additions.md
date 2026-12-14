# UI additions: Withdraw and “Verified original”

Two small additions for the UI. Both have API endpoints that are already live in this repo (`api/`). Build them against mock data like the rest, with the same rules as the UI brief: no crypto words, whole credits only, no demo labels.

## 1. Withdraw (publisher side)

Where: on the publisher dashboard, add an Earnings card that shows what is available, with a Withdraw button. The button opens a sheet.

The sheet shows: available earnings in credits, an amount field (whole credits, default is everything available, minimum 1 credit), a Withdraw button, and a short list of past withdrawals (date, amount, status).

What happens on tap: the app creates a payment request for that amount from the publisher’s own balance (KeyWay: `node.newInvoice` with the amount converted to the hex unit, where 1 credit = 100,000,000 units; it returns `invoice_address`). Then it sends that to `POST /api/publisher/payout` with `{ invoice }`. Show a loading state, then: “Done. 5 credits moved to your balance.”

If the publisher has not set up their balance yet, run the same setup sheet readers get, then continue.

Calls:

- `GET /api/publisher/balance` returns `{ earnedShannons, paidOutShannons, availableShannons, minPayoutShannons }`
- `POST /api/publisher/payout` returns `{ payoutId, status, amountShannons, feeShannons }`
- `GET /api/publisher/payouts` returns the history list

States to build:

- Nothing to withdraw yet: disable the button and say “Your earnings will appear here.”
- Below the minimum: say the minimum in credits.
- Too much (API code `INSUFFICIENT_BALANCE`, with `availableShannons`): update the number and let them retry.
- Failed (API code `PAYOUT_FAILED`): “We couldn’t send that. Try again.” Nothing is lost.
- Double tap: the same request never pays twice, so just show the existing result.

Copy: say earnings, balance, withdraw. Never say invoice, channel, CKB or wallet in anything the user sees.

## 2. “Verified original” badge

Where: in the piece page header (and on piece cards if there is room).

When: only show it when `GET /api/pieces/:id/proof` returns `anchored: true`. Otherwise show nothing at all, no pending label.

On tap: a small popover saying “This exact text was saved with a public timestamp on {date}.” with a View proof link that opens `explorerUrl` in a new tab. Use `anchoredAt` for the date.

Mock it as `{ anchored: true, anchoredAt: <date>, explorerUrl: "#" }`.

## Mock layer

Add `getBalance`, `requestPayout`, `listPayouts` and `getProof` to the mock layer, and list them in `WIRING.md` so the real calls can be swapped in.
