# Pennyread Frontend Wiring Guide

All network, sign-in, and payment calls are isolated inside three thin modules under `src/services/`:

- **`src/services/api.ts`**: Connected directly to the Pennyread backend (`api/`). Uses Vite's `/api` and `/ws` dev proxy by default (`http://127.0.0.1:8787`), or `VITE_API_URL` in production. Attaches `x-user-email` from `auth.getSession()`.
- **`src/services/auth.ts`**: Thin authentication module (email + 6-digit one-time code, deterministic testnet account address, session persistence). Swap this single file to connect `@ckb-keyway/react` without touching any screen.
- **`src/services/fiber.ts`**: Thin balance & payment execution module. Calls `api.claimStarterCredit` during post-sign-in setup and settles local payment requests via `POST /api/dev/mock-pay` (when `api/` runs with `DEV_ROUTES=true`). Swap this single file to connect KeyWay Fiber SDK payments & real balance reads without touching any screen.
- **`src/services/unlock.ts`**: Small helper composing `api.createSectionPaymentRequest` -> `fiber.pay` -> `api.confirmPayment` (polling every 1s for up to 20s, retrying once silently on expiry, handling already-unlocked via `api.getSection`).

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

Open `http://localhost:5173`.

## Calls Made by Each Page

| Page | Route | `api` calls | `auth` / `fiber` calls |
| --- | --- | --- | --- |
| **Landing** | `/` | `api.listPieces()` (`GET /api/pieces`) | None (unauthenticated) |
| **Login** | `/login` | `api.claimStarterCredit(address)` (triggered via `fiber.setupAccount`) | `auth.requestLoginCode(email)`, `auth.verifyLoginCode(email, code)`, `fiber.setupAccount(session, onStage)` |
| **Explore** | `/explore` | `api.listCategories()` (`GET /api/categories`), `api.listPieces(category)` (`GET /api/pieces?category=...`) | None (unauthenticated) |
| **Piece page (reader)** | `/piece/:id` | `api.getPiece(id)` (`GET /api/pieces/:id`), `api.createSectionPaymentRequest(sectionId)` (`POST /api/sections/:id/invoice`), `api.confirmPayment(invoiceId)` (`POST /api/invoices/:id/confirm`), `api.getSection(sectionId)` (`GET /api/sections/:id` on already-unlocked) | `auth.getSession()`, `fiber.isReady()`, `fiber.pay()` (via `unlockSection`) |
| **Live chat (reader)** | `/chat/:id` | `api.getChat(id)` (`GET /api/chats/:id`), `api.connectChatSocket(id, email)` (`WS /ws/chats/:chatId?email=...`), `api.stopChat(id)` (`POST /api/chats/:id/stop`) | `fiber.pay()` automatically on `invoice_due` socket events and pending requests |
| **Receipts** | `/receipts` | `api.listReceipts()` (`GET /api/me/receipts`) | `auth.getSession()` |
| **Receipt detail** | `/receipts/:id` | `api.getReceipt(id)` (`GET /api/receipts/:id`) | `auth.getSession()` |
| **Publish** | `/publish` | `api.listCategories()` (`GET /api/categories`), `api.createPiece(input)` (`POST /api/pieces`) | `auth.getSession()`, `fiber.isReady()` (via `requireReadyAccount`) |
| **Publisher dashboard** | `/dashboard` | `api.getPublisherDashboard()` (`GET /api/publisher/dashboard`, polled every 4s), `api.pingPublisherPresence()` (`POST /api/publisher/presence`, every 10s) | `auth.getSession()` |
| **Author chat** | `/author/chat/:id` | `api.getChat(id)` (`GET /api/chats/:id`, synced every 5s for live earnings), `api.connectChatSocket(id, email)` (`WS /ws/chats/:chatId?email=...`, sends `heartbeat` every 10s), `api.pingPublisherPresence()` (every 10s), `api.stopChat(id)` (`POST /api/chats/:id/stop`), `api.getPublisherDashboard()` (fallback lookup for reader label) | `auth.getSession()` |
| **Profile** | `/profile` | `api.listReceipts()` (`GET /api/me/receipts`) | `auth.getSession()`, `auth.signOut()`, `fiber.getBalanceShannons()` |
| **Settings** | `/settings` | None | `auth.getSession()`, `auth.signOut()`, `fiber.getBalanceShannons()`, `fiber.cashOut(email)` |

## Calls Made by Each Overlay

| Overlay | Trigger | `api` calls | `auth` / `fiber` calls |
| --- | --- | --- | --- |
| **Sign-in & setup** | First paid action (`Read on`, `Chat`), or accessing signed-in screens | `api.claimStarterCredit(address)` (`POST /api/credit/starter`, invoked inside `fiber.setupAccount`) | `auth.requestLoginCode(email)`, `auth.verifyLoginCode(email, code)`, `fiber.setupAccount(session, onStage)` |
| **Credit** | Header balance pill, or `INSUFFICIENT_BALANCE` during unlock/chat | None | `fiber.getBalanceShannons()`, `fiber.canTopUp()` |
| **Chat start** | `Chat with a tutor` / `Chat with the author` on Piece page | `api.startChat(pieceId, capShannons)` (`POST /api/chats`) | `fiber.getBalanceShannons()` |
| **Account** | Header account button | None | `auth.getSession()`, `auth.signOut()`, `fiber.cashOut(email)` |

## KeyWay Dialog Notes

- **Replaced in UI:** Email + 6-digit one-time code sign-in is implemented with our own `SignInOverlay` following all plain-language rules. When wiring `@ckb-keyway/react`, call KeyWay's programmatic OTP login functions from `src/services/auth.ts` so `SignInOverlay` stays intact.
- **To verify during SDK integration:** Any native KeyWay passkey, device-signing, or spending-approval dialog that the SDK does not allow replacing should be checked for technical wording during integration.
