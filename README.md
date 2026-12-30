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

Live reporting, queueing, general repair, publishing and undo are future phases. See the [AI log](docs/AI_LOG.md).

## Phase 3 shopping cart baseline

Start with a fresh browser profile to see headphones, a mouse and a keyboard totalling ₹3,200. Use Shop to add any of four products. Cart quantities (1–99) and coupon state persist under autofix.cart.v1 in local storage. Removing the last item clears the coupon. An empty cart stays empty on reload. Checkout opens a demo review only.

The catalog is local to client/shop so the same inputs can be replayed without database fixtures. All amounts use integer paise. SAVE10 takes 10% off the subtotal rounded to the nearest paise, capped at ₹500. Shipping costs ₹100 below ₹2,000 after discounts and is free at or above that threshold. An empty cart pays nothing.

To exercise the threshold, keep only the keyboard and speaker. Their ₹2,100 subtotal qualifies for free shipping. SAVE10 reduces the merchandise to ₹1,890, so shipping brings the final amount to ₹1,990.

Run npm run test:e2e to rebuild and test the production client with Playwright on port 5188. It uses Edge at the standard Windows location or Playwright Chromium (install with npx playwright install chromium if needed). The tests use isolated browser contexts. To save visual previews in test-results on Windows, set $env:CART_PREVIEW="1" in PowerShell before running.

Keep tests outside client/shop. This baseline intentionally contains no planted defects.
