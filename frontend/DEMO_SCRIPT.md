# Pennyread demo video script

**Target length:** 2:20–2:40  
**Format:** 1920×1080 screen recording, 30 or 60 fps, cursor visible  
**Live app:** https://usepennyread.vercel.app  
**Voiceover:** calm, warm, plain-spoken product walkthrough. Paste the "Continuous voiceover" block into ElevenLabs and lay it over the recording.

---

## Before recording

### 1. Check which payments mode the hosted API is running

```bash
curl -s https://pennyread-api-y2xr.onrender.com/healthz
```

- `{"ok":true,"payments":"fiber"}` — the hosted API is wired to the live Fiber node. The closing line about Fiber on CKB testnet is accurate.
- `{"ok":true,"payments":"mock"}` — the hosted API is still in simulated-payments mode. Do not claim live network payments in the video while showing this mode. Either wait for the Render env vars to be set to `fiber`, or record the product flow and keep the README/docs disclosure that the hosted demo uses simulated payments.

If recording in live mode, run one real unlock on the live UI before recording to be sure the node, channel and KeyWay balance are all working.

### 2. Browser and screen

- Use a clean Chrome profile or window at **1440×900** or **1920×1080**, 100% zoom, bookmarks bar hidden.
- Close notifications and other tabs. Turn off any pop-up blockers for KeyWay sign-in.
- Open https://usepennyread.vercel.app first and wait for the featured pieces to load so the Render free service is awake (it sleeps after 15 minutes idle and takes 30–60 s to wake).
- Do a slow lap through Landing → Explore → a piece before recording so the fonts and images are cached.

### 3. Accounts and prep

You need one reader account and, for the earnings scene, a publisher account that already has earnings.

- **Reader:** a real email you can receive KeyWay codes on. Have it ready and signed in once with balance ready. If using a brand-new account, the first balance setup can take about a minute and may ask for a second emailed code; either prepare it before recording or cut that wait in editing.
- **Publisher:** sign in with the publisher email (also a real email you can receive codes on), publish a short piece in advance, then have the reader account unlock one of its paid sections so the Earnings page has something to withdraw. **Cut** between the reader segment and the publisher segment rather than filming the sign-out/sign-in wait.
- Optional: keep a ready draft in the editor (`Publish`) before recording so the publish scene does not spend time typing. The editor auto-saves drafts.
- Demo email and password: there is no password. KeyWay sends a one-time code.

### 4. Demo piece and example text

- Piece: **"Pay for the Paragraph: A Case for Smaller Writing"** by Daniel Ortiz
- URL: https://usepennyread.vercel.app/piece/piece-pay-for-the-paragraph
- Sections: 4; Section 1 is free, Sections 2–4 cost 1 credit each.
- Chat: **Chat with the author**, first minute free, then 2 credits per minute, spending limit chosen by the reader.
- Chat question to type: `What does it mean to say a paragraph is worth something?`
- Publish draft title: `Why Small Payments Matter`
- Publish draft Section 1 title: `The opening is free` (body: a short paragraph)
- Publish draft Section 2 title: `Pay for what you read` (body: a short paragraph; price 1 credit)

---

## Scene-by-scene script

### Scene 1 — Cold open on Landing (0:00–0:12)

**Screen recording**
- Start on the Landing page at `usepennyread.vercel.app`.
- Move the cursor gently across the hero once so the interactive board and grass hills react.
- Pause on the headline: **"Read what you want, pay by the section."**
- Scroll slowly past the three use-case cards to the **"Start reading right now"** section.

**Voiceover**
> Read what you want, pay by the section. Pennyread lets you open an essay or study guide free, unlock only the parts you want, and talk live with the person who wrote it.

---

### Scene 2 — Explore and free opening section (0:12–0:27)

**Screen recording**
- Click **"Browse all pieces"** in the "Start reading right now" section (or open Explore from the sidebar).
- In the **"Search pieces…"** box, type `Pay for the Paragraph`.
- Click the result **"Pay for the Paragraph: A Case for Smaller Writing"**.
- Scroll slowly through Section 1, **"The subscription problem"**, so viewers can see the full text is readable.
- Stop with Section 2, **"What a paragraph is worth"**, visible in its locked card with the button **"Continue · 1 credit"**.

**Voiceover**
> Every piece starts with a free opening section. Explore essays, exam notes and guides across topics. Let's open "Pay for the Paragraph" — a case for smaller writing. The first section is open to everyone, no account needed.

---

### Scene 3 — Sign in and unlock (0:27–0:48)

**Screen recording**
- Click **"Continue · 1 credit"**.
- The **"Sign in to continue"** dialog appears. Click **"Continue with email"**.
- Show the KeyWay email-code step (enter the email, then the 6-digit code). Cut out the wait for the code if needed.
- Let the post-sign-in setup finish. In live mode this can take about a minute and may ask for a second emailed code; cut the wait in editing and return with the balance ready.
- Back on the piece, click **"Continue · 1 credit"** again if it has not already unlocked.
- Show the button change to **"Unlocking…"**, then Section 2 appears with **"Unlocked"** in its kicker and the toast **"Unlocked · 1 credit"**.
- Point the cursor at the balance in the sidebar (top-left) and let the new balance show briefly.

**Voiceover**
> Section two is locked, and its price is clear: one credit. No subscription, no bundle. Tap Continue, and sign in with just your email. A one-time code gets you in, and new readers get starter credit added automatically.

---

### Scene 4 — Unlocked text and receipt (0:48–1:07)

**Screen recording**
- Scroll slowly through the unlocked Section 2, **"What a paragraph is worth"**.
- Open the **"Sections"** table of contents once to show the statuses: Section 1 Free, Section 2 Unlocked, remaining sections 1 credit each. Close it.
- Click **"Receipts"** in the sidebar.
- Open the newest **"Unlock · …"** receipt.
- Hold for two seconds on the receipt: title, **Total paid: 1 credit**, the item line, Publisher, Date and Receipt ID.
- Go back to the piece.

**Voiceover**
> One tap unlocks the section. The text appears in a moment, and your balance goes down by exactly one credit. Sections you unlock stay open, and every payment leaves a clear, itemised receipt. The server only releases the text after the payment is confirmed.

---

### Scene 5 — Live chat with the author (1:07–1:38)

**Screen recording**
- On the piece, click **"Chat with the author"** in the author bar.
- Hold on the chat-start sheet: **"First minute is free"**, **"Then 2 credits per minute, billed automatically while you chat."**, and **"Set your spending limit"**. Pick **10** credits (the default preset) or type `6`.
- Click **"Start chat"**.
- In the message box, type: `What does it mean to say a paragraph is worth something?` and press Send.
- Let the author's automated reply arrive. Hold on the message and the **"First minute free · … remaining"** banner, plus the header meter (`0 / 10 credits · 2/min`).
- Optional if you want to show the paid minute: keep the chat open until the free minute ends, wait for the banner **"Minute billed · 2 credits"** (and the spent meter to move), then cut the 60-second wait in editing. If you do not wait, do not claim a billed minute was shown.
- Click **"End chat"**. Hold on the ended card: **"Chat ended"**, **"You ended this chat."**, **"Total spent: …"**, and the **"View receipt"** button.
- Click **"View receipt"** and show the **"Chat receipt"** page for two seconds, then return to the piece.

**Voiceover**
> Need to ask the author something? Start a live chat. The first minute is free, then a few credits per minute, with a spending limit you choose before you begin. A live meter shows what you've spent. End the chat whenever you like and get a receipt. If the author steps away, you aren't charged for the idle minute. The demo authors are automated, and the first reply tells you so.

---

### Scene 6 — Publish a piece (1:38–2:03)

**Screen recording**
- Click **"Publish"** in the sidebar.
- Show the editor already filled with the prepared draft (or type the title briefly):
  - Title: `Why Small Payments Matter`
  - First section: `The opening is free` — free
  - Second section: `Pay for what you read` — 1 credit
- Show the section outline on the left with **Free** and **1c**, and the action bar with **Publish**.
- Click **"Publish"** to open the review modal, then click **"Publish piece"**.
- On the **"Published"** screen, pause on the shareable link and click **"Copy"** briefly, then click **"View piece"**.
- Show the new piece page: opening section readable, second section locked at 1 credit.
- Cut to the publisher account for the next scene.

**Voiceover**
> Pennyread is two-sided. Publish is a simple studio: write or paste your piece, split it into sections, keep the first one free, and put a whole-credit price on the rest. Publish, share the link, and readers can start reading immediately.

---

### Scene 7 — Earnings and withdrawal (2:03–2:24)

**Screen recording**
- (Signed in as the prepared publisher account.) Click **"Earnings"** in the sidebar.
- Hold on the dashboard: **"Earnings available to withdraw"**, the pieces/readers/recent activity, and the **"Withdraw"** button.
- Click **"Withdraw"**. The **"Withdraw earnings"** sheet opens with the available amount prefilled.
- Click **"Withdraw"** (the button changes to **"Moving earnings…"**).
- Show the success notice **"Done. … moved to your balance."** and the withdrawal in **"Past withdrawals"** with its status (**Sent** / **In progress**). Hold for two seconds.

**Voiceover**
> Every unlock and every chat minute becomes earnings. Publishers see exactly what they've earned and withdraw it to their balance in a few taps. Small payments, tiny fees, settled over Fiber on CKB testnet.

---

### Scene 8 — Closing card (2:24–2:34)

**Screen recording**
- Cut back to the Landing page or the piece page.
- Freeze or slow-pan on the hero headline.
- Add an end card in editing:
  - **Pennyread**
  - **Read what you want, pay by the section.**
  - `usepennyread.vercel.app`
- Hold the final frame for three seconds.

**Voiceover**
> Pennyread is live at usepennyread dot vercel dot app. Read what you want, pay by the section, and talk to the writer.

---

## Continuous voiceover (paste into ElevenLabs)

> Read what you want, pay by the section. Pennyread lets you open an essay or study guide free, unlock only the parts you want, and talk live with the person who wrote it.
>
> Every piece starts with a free opening section. Explore essays, exam notes and guides across topics. Let's open "Pay for the Paragraph" — a case for smaller writing. The first section is open to everyone, no account needed.
>
> Section two is locked, and its price is clear: one credit. No subscription, no bundle. Tap Continue, and sign in with just your email. A one-time code gets you in, and new readers get starter credit added automatically.
>
> One tap unlocks the section. The text appears in a moment, and your balance goes down by exactly one credit. Sections you unlock stay open, and every payment leaves a clear, itemised receipt. The server only releases the text after the payment is confirmed.
>
> Need to ask the author something? Start a live chat. The first minute is free, then a few credits per minute, with a spending limit you choose before you begin. A live meter shows what you've spent. End the chat whenever you like and get a receipt. If the author steps away, you aren't charged for the idle minute. The demo authors are automated, and the first reply tells you so.
>
> Pennyread is two-sided. Publish is a simple studio: write or paste your piece, split it into sections, keep the first one free, and put a whole-credit price on the rest. Publish, share the link, and readers can start reading immediately.
>
> Every unlock and every chat minute becomes earnings. Publishers see exactly what they've earned and withdraw it to their balance in a few taps. Small payments, tiny fees, settled over Fiber on CKB testnet.
>
> Pennyread is live at usepennyread dot vercel dot app. Read what you want, pay by the section, and talk to the writer.

**ElevenLabs direction:** calm, conversational, slightly upbeat; no hard sell. Use a short pause between paragraphs (0.4–0.6 s). Keep the last line slower so the end card lands.

---

## Editing notes

- Cut dead time: Render cold start, KeyWay code wait, post-sign-in balance setup, any 60-second chat wait, and the sign-out/sign-in between reader and publisher.
- Keep cursor movement slow and deliberate; park the cursor away from text while it is being read.
- Optional lower-third captions: `First section free` · `1 credit per section` · `First minute free, then 2 credits/min` · `Withdraw to balance`.
- Background music: low, instrumental, ducked under the voice. No lyrics.
- Do not add fake "live payment" badges or overlays. If the hosted API is still in `mock` mode when recorded, the video shows the product flow; the real-network evidence is in `docs/TECHNICAL_BREAKDOWN.md` and the README.
- Export: H.264 MP4, 1080p, 8–12 Mbps, AAC audio.
