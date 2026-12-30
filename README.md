# AutoFix-AI

A local MERN demo with a responsive shopping cart and a separate Codex repair experiment.

## Local setup

Use Node.js 24, npm 11, Git and a running MongoDB instance. From the repository root run:

    npm ci
    npm run dev

Open http://127.0.0.1:5173. Vite proxies /api to Express on 127.0.0.1:4100. GET /api/health pings MongoDB. The default URI is mongodb://127.0.0.1:27017/autofix_ai. For a different URI copy server/.env.example to server/.env and edit it locally.

## Checks

- npm test runs the offline Node agent tests and Vitest cart regressions.
- npm run build compiles the React client.
- npm run probe invokes the signed-in Codex executable on PATH. Check codex login status first. This consumes account usage. Configure applicable spending limits before running.

## Phase 2 experiment

The server-side command uses a synthetic annotated cart image and a deliberately incorrect subtotal function. It passes the source inline to an ephemeral read-only Codex process in a temporary directory, with a 120-second timeout. The ID comes from the image. The backend checks the structured answer against one permitted multiplication expression and evaluates the candidate in memory on three cases. This narrow fixture is not a general code sandbox. No public agent endpoint is exposed.

Observed on Windows with Codex CLI 0.180.0-alpha.5.1 and model gpt-6.3-astra (CLI default). One run took 5.394 seconds and changed the sample result from 500 to 1500. Per-run cost was unavailable. This is a probe duration, not an estimate for a complete repair.

Applying agent edits, verifying repairs, publishing and undo are future phases. See the [AI log](docs/AI_LOG.md).

## Phase 3 shopping cart baseline

Start with a fresh browser profile to see headphones, a mouse and a keyboard totalling ₹3,200. Use Shop to add any of four products. Cart quantities (1–99) and coupon state persist under autofix.cart.v1 in local storage. Removing the last item clears the coupon. An empty cart stays empty on reload. Checkout opens a demo review only.

The catalog is local to client/shop so the same inputs can be replayed without database fixtures. All amounts use integer paise. SAVE10 takes 10% off the subtotal rounded to the nearest paise, capped at ₹500. Shipping costs ₹100 below ₹2,000 after discounts and is free at or above that threshold. An empty cart pays nothing.

To exercise the threshold, keep only the keyboard and speaker. Their ₹2,100 subtotal qualifies for free shipping. SAVE10 reduces the merchandise to ₹1,890, so shipping brings the final amount to ₹1,990.

Run npm run test:e2e to rebuild and test the production client with Playwright on port 5188. It uses Edge at the standard Windows location or Playwright Chromium (install with npx playwright install chromium if needed). The tests use isolated browser contexts and require local MongoDB on port 27017. Playwright starts a separate API on port 4199 using autofix_phase4_test. The report test removes its own uniquely named fixture. To save visual previews in test-results on Windows, set $env:CART_PREVIEW="1" in PowerShell before running.

Keep tests outside client/shop. This baseline intentionally contains no planted defects.

## Phase 4 reporting

On Cart or Shop choose **Report a bug**. Draw a freehand mark or rectangle. Undo removes one stroke and Clear removes all. For a tall page choose Enlarge screenshot, use Scroll to move around on touch screens, then resume drawing. Add a description (1–1000 characters) and review the screenshot for private content before submitting. The app captures the rendered storefront, excluding the reporting controls and dialogs. It does not capture browser chrome or other apps.

The history icon opens the latest 30 reports. Expand one to read the saved description, timestamp, ID and annotated image. Reports now enter the Phase 5 queue automatically. A failed submission keeps the draft open. If a request times out, check history before retrying because the server may already have saved it.

- POST /api/reports accepts multipart page, description and screenshot fields with X-AutoFix set to report. The client requires a mark. The API validates the image and fields but cannot determine whether the mark is meaningful.
- GET /api/reports returns recent metadata. GET /api/reports/:id/screenshot returns the PNG.
- The API decodes and re-encodes PNGs (5 MiB limit, up to 4096 pixels per side and 6 million pixels). MongoDB stores the flattened annotated image as binary alongside the note in bugreports. The server assigns the ID, timestamps and status. Reports do not trigger Codex.

This is an unauthenticated loopback demo. Reports are shared by users of the local instance and retained in MongoDB. Keep it local and use test data only.

## Phase 5 orchestration

Run npm run dev with local MongoDB. The Express process starts one background polling loop. The submission dialog and Recent reports receive Server-Sent Events at GET /api/events. Each connection receives a fresh metadata snapshot and reconnects automatically. The history view shows the latest 30 reports plus older active jobs. Position 1 means next waiting job, excluding the active job.

- Completed multipart uploads enter validation in arrival order in one local API process. A MongoDB counter assigns each accepted report a unique increasing sequence. The saved report doubles as the durable job. On startup older unnumbered reports are imported in creation order with ID as a tie breaker.
- A sorted atomic claim selects the oldest waiting report. A partial unique index permits only one Working document. An owner token prevents a stale worker from finishing a reassigned job.
- The worker checks the stored screenshot and description. It currently finishes as Not Fixed with an explanation because Phase 6 has not connected Codex. This includes previously waiting Phase 4 reports. No agent usage, file edits or Git operations occur during report processing.
- A 15-second lease renews every five seconds. On expiry, an interrupted check retries once at its original sequence. A second interruption ends as Not Fixed. Transition timestamps and messages stay in MongoDB. This retry policy is for read-only checks. Future code-changing operations need reconciliation before retry.
- The app targets a single local API, not multiple distributed servers. Clients receive current state plus persisted transitions, so a fast Working step is still visible in history.

Run npm run test:queue with MongoDB listening on localhost:27017. It exercises competing workers, terminates a test child mid-job and waits for actual lease expiry in a randomly named test database. Run npm test and npm run test:e2e for offline and full-stack regressions.
