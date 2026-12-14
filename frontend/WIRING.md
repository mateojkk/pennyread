# Pennyread Frontend Wiring Guide

All network, sign-in, and payment calls are isolated inside three thin modules under `src/services/` plus a lightweight KeyWay bridge:

- **`src/services/api.ts`**: Connected directly to the Pennyread backend (`api/`). Uses Vite's `/api` and `/ws` dev proxy by default (`http://127.0.0.1:8787`), or `VITE_API_URL` in production. Attaches `x-user-email` from `auth.getSession()`.
- **`src/services/auth.ts`**: Thin authentication module supporting email + 6-digit one-time code sign-in and synced `@ckb-keyway/react` sessions via `KeyWayBridge`.
- **`src/services/fiber.ts`**: Thin balance & payment module wired to `@ckb-keyway/react` (`KeyWayProvider` with `fiberNode="hosted"`, `VITE_KEYWAY_APP_ID`). Calls `api.claimStarterCredit` during setup, runs `estimatePayment` + `payInvoice` for live Fiber requests (and `POST /api/dev/mock-pay` for `fibt-mock-*` requests when `api/` runs with `DEV_ROUTES=true`), and creates withdrawal requests via `node.newInvoice` (or `fibt-mock-<amount>-<16hex>` in local mock mode).
- **`src/services/keywayBridge.ts` & `src/services/KeyWayBridge.tsx`**: Bridges `useKeyWay()`, `useCkbWallet()`, and `useFiber()` into `auth.ts` and `fiber.ts` so screen components never import `@ckb-keyway/react` directly.
- **`src/services/unlock.ts`**: Helper composing `api.createSectionPaymentRequest` -> `fiber.pay` -> `api.confirmPayment` (polling every 1s for up to 20s, retrying once silently on expiry, handling already-unlocked via `api.getSection`).

## Environment Variables

See `.env.example`:

- `VITE_KEYWAY_APP_ID`: KeyWay App ID (`keyway_zRzMxrj_j3Jacde8L_X1oZ1R`).
- `VITE_API_URL`: Optional backend origin override (leave empty in local dev to use Vite's proxy to `http://127.0.0.1:8787`).

## Running Locally Against the Backend

Terminal 1 (backend):

```bash
cd api
npm install
DEV_ROUTES=true npm run dev
```

Terminal 2 (frontend):

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5174`.

## Calls Made by Each Page

| Page | Route | `api` calls | `auth` / `fiber` calls |
| --- | --- | --- | --- |
| **Landing** | `/` | `api.listPieces()` (`GET /api/pieces`) | None (unauthenticated) |
| **Login** | `/login` | `api.claimStarterCredit(address)` (via `fiber.setupAccount`) | `auth.requestLoginCode(email)`, `auth.verifyLoginCode(email, code)`, `fiber.setupAccount(session, onStage)` |
| **Explore** | `/explore` | `api.listCategories()` (`GET /api/categories`), `api.listPieces(category)` (`GET /api/pieces?category=...`) | None (unauthenticated) |
| **Piece page (reader)** | `/piece/:id` | `api.getPiece(id)` (`GET /api/pieces/:id`), `api.getPieceProof(id)` (`GET /api/pieces/:id/proof`), `api.createSectionPaymentRequest(sectionId)` (`POST /api/sections/:id/invoice`), `api.confirmPayment(invoiceId)` (`POST /api/invoices/:id/confirm`), `api.getSection(sectionId)` (`GET /api/sections/:id` on already-unlocked) | `auth.getSession()`, `fiber.isReady()`, `fiber.pay()` (via `unlockSection`) |
| **Live chat (reader)** | `/chat/:id` | `api.getChat(id)` (`GET /api/chats/:id`), `api.connectChatSocket(id, email)` (`WS /ws/chats/:chatId?email=...`), `api.stopChat(id)` (`POST /api/chats/:id/stop`) | `fiber.pay()` automatically on `invoice_due` socket events and pending requests |
| **Receipts** | `/receipts` | `api.listReceipts()` (`GET /api/me/receipts`) | `auth.getSession()` |
| **Receipt detail** | `/receipts/:id` | `api.getReceipt(id)` (`GET /api/receipts/:id`) | `auth.getSession()` |
| **Publish** | `/publish` | `api.listCategories()` (`GET /api/categories`), `api.createPiece(input)` (`POST /api/pieces`) | `auth.getSession()`, `fiber.isReady()` (via `requireReadyAccount`) |
| **Publisher dashboard** | `/dashboard` | `api.getPublisherDashboard()` (`GET /api/publisher/dashboard`, polled every 4s), `api.getPublisherBalance()` (`GET /api/publisher/balance`, polled every 4s), `api.listPublisherPayouts()` (`GET /api/publisher/payouts`, polled every 4s), `api.pingPublisherPresence()` (`POST /api/publisher/presence`, every 10s) | `auth.getSession()` |
| **Author chat** | `/author/chat/:id` | `api.getChat(id)` (`GET /api/chats/:id`, synced every 5s for live earnings), `api.connectChatSocket(id, email)` (`WS /ws/chats/:chatId?email=...`, sends `heartbeat` every 10s), `api.pingPublisherPresence()` (every 10s), `api.stopChat(id)` (`POST /api/chats/:id/stop`), `api.getPublisherDashboard()` (fallback lookup for reader label) | `auth.getSession()` |
| **Profile** | `/profile` | `api.listReceipts()` (`GET /api/me/receipts`) | `auth.getSession()`, `auth.signOut()`, `fiber.getBalanceShannons()` |
| **Settings** | `/settings` | None | `auth.getSession()`, `auth.signOut()`, `fiber.getBalanceShannons()`, `fiber.cashOut(email)` |

## Calls Made by Each Overlay

| Overlay | Trigger | `api` calls | `auth` / `fiber` calls |
| --- | --- | --- | --- |
| **Sign-in & setup** | First paid action (`Read on`, `Chat`, `Withdraw`), or accessing signed-in screens | `api.claimStarterCredit(address)` (`POST /api/credit/starter`, invoked inside `fiber.setupAccount`) | `auth.requestLoginCode(email)`, `auth.verifyLoginCode(email, code)`, `fiber.setupAccount(session, onStage)` |
| **Withdraw sheet** | `Withdraw` button on Publisher dashboard | `api.requestPublisherPayout(invoice)` (`POST /api/publisher/payout`), refreshes `getPublisherBalance` & `listPublisherPayouts` | `fiber.isReady()`, `fiber.createPayoutRequest(amountShannons)`, `fiber.creditBalance()` |
| **Credit** | Sidebar balance button, or `INSUFFICIENT_BALANCE` during unlock/chat | None | `fiber.getBalanceShannons()`, `fiber.canTopUp()` |
| **Chat start** | `Chat with a tutor` / `Chat with the author` on Piece page | `api.startChat(pieceId, capShannons)` (`POST /api/chats`) | `fiber.getBalanceShannons()` |
| **Account** | Header/sidebar account control | None | `auth.getSession()`, `auth.signOut()`, `fiber.cashOut(email)` |

## KeyWay Dialog Notes

- **`KeyWayProvider` configuration (`src/App.tsx`)**: Configured with `appId={KEYWAY_APP_ID}`, `appName="Pennyread"`, `theme={theme}`, and `fiberNode="hosted"`. `approveFiberPayment` is intentionally omitted so section unlocks and live chat payments settle with zero confirmation popups.
- **SDK-owned dialogs**: When the user interacts with `@ckb-keyway/react`'s hosted flows (`login()`, channel open/close/settings approvals, or on-chain transaction signing), KeyWay renders its own built-in modal dialogs. Verify that our deployed origin (and `http://localhost:5174` if testing KeyWay login locally) is registered in the KeyWay dashboard.
