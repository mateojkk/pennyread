# Pennyread Frontend Wiring Guide

All network, sign-in, and payment calls are isolated inside thin modules under `src/services/`:

- **`src/services/api.ts`**: Connected directly to the Pennyread backend (`api/`). Uses Vite's `/api` and `/ws` dev proxy by default (`http://127.0.0.1:8787`), or `VITE_API_URL` in production. Attaches `x-user-email` from `auth.getSession()`.
- **`src/services/auth.ts`**: Thin authentication module wired to `@ckb-keyway/react` (`useKeyWay().login()` and `logout()`) via `KeyWayBridge`, with persistent local display names and session sync.
- **`src/services/fiber.ts`**: Thin balance & payment module wired to `@ckb-keyway/react` (`KeyWayProvider` with `fiberNode="hosted"`, `VITE_KEYWAY_APP_ID`). Calls `api.claimStarterCredit` during setup, runs `estimatePayment` + `payInvoice` for live Fiber requests (and `POST /api/dev/mock-pay` for `fibt-mock-*` requests when `api/` runs with `DEV_ROUTES=true`), and creates withdrawal requests via `node.newInvoice` (or `fibt-mock-<amount>-<16hex>` in local mock mode).
- **`src/services/keywayBridge.ts` & `src/services/KeyWayBridge.tsx`**: Bridges `useKeyWay()`, `useCkbWallet()`, and `useFiber()` into `auth.ts` and `fiber.ts`, and triggers post-sign-in setup automatically when KeyWay authenticates.
- **`src/services/keywayApprovals.ts` & `src/components/overlays/KeyWayApprovalOverlay.tsx`**: Plain-language custom UI overrides for all 9 supported `KeyWayProvider` approval callbacks.
- **`src/services/pricing.ts`**: Fetches live USD equivalents per credit from CoinGecko (with automatic CoinPaprika fallback and a 2-minute cache) for Earnings and Withdraw estimates.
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

| Page | Route | `api` calls | `auth` / `fiber` / `pricing` calls |
| --- | --- | --- | --- |
| **Landing** | `/` | `api.listPieces()` (`GET /api/pieces`) | None (unauthenticated) |
| **Login** | `/login` | `api.claimStarterCredit(address)` (triggered via `KeyWayBridge` -> `fiber.setupAccount`) | `auth.openProviderSignIn()` (`useKeyWay().login()`), `fiber.setupAccount()` |
| **Explore** | `/explore` | `api.listCategories()` (`GET /api/categories`), `api.listPieces(category)` (`GET /api/pieces?category=...`) | None (unauthenticated) |
| **Piece page (reader)** | `/piece/:id` | `api.getPiece(id)` (`GET /api/pieces/:id`), `api.getPieceProof(id)` (`GET /api/pieces/:id/proof`), `api.createSectionPaymentRequest(sectionId)` (`POST /api/sections/:id/invoice`), `api.confirmPayment(invoiceId)` (`POST /api/invoices/:id/confirm`), `api.getSection(sectionId)` (`GET /api/sections/:id` on already-unlocked) | `auth.getSession()`, `fiber.isReady()`, `fiber.pay()` (via `unlockSection`) |
| **Live chat (reader)** | `/chat/:id` | `api.getChat(id)` (`GET /api/chats/:id`), `api.connectChatSocket(id, email)` (`WS /ws/chats/:chatId?email=...`), `api.stopChat(id)` (`POST /api/chats/:id/stop`) | `fiber.pay()` automatically on `invoice_due` socket events and pending requests |
| **Receipts** | `/receipts` | `api.listReceipts()` (`GET /api/me/receipts`) | `auth.getSession()` |
| **Receipt detail** | `/receipts/:id` | `api.getReceipt(id)` (`GET /api/receipts/:id`) | `auth.getSession()` |
| **Publish (Writing Studio)** | `/publish` | `api.listCategories()` (`GET /api/categories`), `api.createPiece(input)` (`POST /api/pieces`) | `auth.getSession()`, `fiber.isReady()` (via `requireReadyAccount`) |
| **Earnings (Publisher)** | `/earnings` (alias `/dashboard`) | `api.getPublisherDashboard()` (`GET /api/publisher/dashboard`, polled every 4s), `api.getPublisherBalance()` (`GET /api/publisher/balance`, polled every 4s), `api.listPublisherPayouts()` (`GET /api/publisher/payouts`, polled every 4s), `api.pingPublisherPresence()` (`POST /api/publisher/presence`, every 10s) | `auth.getSession()`, `useCreditUsdRate()` |
| **Author chat** | `/author/chat/:id` | `api.getChat(id)` (`GET /api/chats/:id`, synced every 5s for live earnings), `api.connectChatSocket(id, email)` (`WS /ws/chats/:chatId?email=...`, sends `heartbeat` every 10s), `api.pingPublisherPresence()` (every 10s), `api.stopChat(id)` (`POST /api/chats/:id/stop`), `api.getPublisherDashboard()` (fallback lookup for reader label) | `auth.getSession()` |
| **Profile** | `/profile` | `api.listPieces()`, `api.getPublisherDashboard()`, `api.listReceipts()` | `auth.getSession()`, `auth.updateDisplayName()` |
| **Public author profile** | `/author/:name` | `api.listPieces()` | `auth.getSession()` |
| **Settings** | `/settings` | None | `auth.getSession()`, `auth.updateDisplayName()`, `auth.signOut()`, `fiber.getBalanceShannons()`, `fiber.cashOut(email)` |

## Calls Made by Each Overlay

| Overlay | Trigger | `api` calls | `auth` / `fiber` / `pricing` calls |
| --- | --- | --- | --- |
| **Sign-in** | First paid action (`Read on`, `Chat`, `Withdraw`), or accessing signed-in screens | `api.claimStarterCredit(address)` (invoked inside `fiber.setupAccount` after KeyWay login) | `auth.openProviderSignIn()` (`useKeyWay().login()`), `fiber.setupAccount()` |
| **KeyWay Approval Overlay** | Any supported KeyWay approval callback (`approveFiberChannelOpen`, `approveFiberChannelClose`, `approveFiberPeerConnect`, `approveFiberChannelSettings`, `approveCkbTransaction`, `approveCkbMessage`, `approveDailyLimit`, `approveRecovery`, `approveBackupChange`) | None | Resolves KeyWay SDK approval promises in plain-language Pennyread UI |
| **Withdraw sheet** | `Withdraw` button on Earnings page | `api.requestPublisherPayout(invoice)` (`POST /api/publisher/payout`), refreshes `getPublisherBalance` & `listPublisherPayouts` | `fiber.isReady()`, `fiber.createPayoutRequest(amountShannons)`, `fiber.creditBalance()`, `useCreditUsdRate()` |
| **Credit** | Sidebar balance button, or `INSUFFICIENT_BALANCE` during unlock/chat | None | `fiber.getBalanceShannons()`, `fiber.canTopUp()` |
| **Chat start** | `Chat with a tutor` / `Chat with the author` on Piece page | `api.startChat(pieceId, capShannons)` (`POST /api/chats`) | `fiber.getBalanceShannons()` |
| **Account** | Sidebar account control | None | `auth.getSession()`, `auth.signOut()`, `fiber.cashOut(email)` |

## KeyWay Dialog Notes

- **Replaced with our custom plain-language UI (`KeyWayApprovalOverlay`):** `approveFiberChannelOpen`, `approveFiberChannelClose`, `approveFiberPeerConnect`, `approveFiberChannelSettings`, `approveCkbTransaction`, `approveCkbMessage`, `approveDailyLimit`, `approveRecovery`, and `approveBackupChange` are all wired to Pennyread's borderless Geist modal using whole credits only and zero technical jargon.
- **Zero payment popups:** `approveFiberPayment` is intentionally omitted so section unlocks and live chat payments settle with zero confirmation popups.
- **SDK-owned dialog:** Initial email + 6-digit code sign-in uses KeyWay's built-in `useKeyWay().login()` dialog so `<KeyWayProvider>`, `useCkbWallet()`, and `useFiber()` receive a live hosted Fiber session immediately.
