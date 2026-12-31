# AutoFix AI

AutoFix AI is a local MERN shopping cart that turns annotated bug reports into proposed code changes. Codex suggests a patch. The backend verifies it before publishing a new build.

[Watch the 3:31 demo](https://raw.githubusercontent.com/Shreya-Wani/AutoFix-AI/main/docs/demo/AutoFix-AI.mp4) · [Run locally](#run-locally) · [Reproduce the quantity bug](#reproduce-the-quantity-bug)

## Problem and solution

In the demo, a shopper doubles the headphone quantity. The item price updates, but the cart total stays at ₹3,200 instead of ₹4,700. A screenshot shows the symptom. Finding the faulty calculation and checking discounts and shipping still takes work.

With **Report a bug**, the shopper marks the incorrect total and describes the expected result. AutoFix AI traces the issue to the subtotal formula, tests the proposed change and reloads the corrected cart without losing the shopper’s selections.

## Architecture and repair flow

```mermaid
flowchart TD
    UI[React storefront] -->|Annotated screenshot and note| API[Express API]
    API --> DB[(MongoDB queue)]
    DB -->|Oldest report first| Worker[Node.js worker]
    Worker -->|Evidence, rules and source code| AI[Read-only Codex CLI]
    AI -->|Structured patch| Checks[Backend validation and tests]
    Checks -->|Verified| Release[Git commit and local build]
    Release -->|Automatic reload| UI
    API -.->|Live status and results| UI
```

1. **Report.** The API stores the screenshot and description in MongoDB. One worker processes reports in submission order.
2. **Analyze.** Codex reviews the evidence and relevant code. It can propose edits, request clarification or explain why it found no defect.
3. **Verify.** The backend restricts edits to six cart formulas and two checkout colors. It compares the original and candidate builds, checks the reported behavior and rejects new regressions.
4. **Publish.** A verified repair becomes a local Git commit. If verification fails, the current build stays live. **Undo Last Fix** reverts the latest published repair.

**Recent reports** shows **Waiting → Working → Fixed or Not Fixed**. Live events and backup polling update the status without a manual refresh.

## Tools and technologies

| Layer | Tools | Purpose |
| --- | --- | --- |
| Storefront | React, Vite, Tailwind CSS | Cart interface and production builds |
| Bug reporting | html-to-image, Canvas, Sharp | Capture, annotate and validate screenshots |
| Backend | Node.js, Express, Server-Sent Events | Report API, background worker and live updates |
| Storage | MongoDB, Mongoose | Reports, FIFO queue and usage tracking |
| AI repair | Codex CLI, Zod, Acorn | Propose edits, validate their structure and inspect code expressions |
| Verification and release | Node.js test runner, Vitest, Playwright, Git | Backend, pricing and browser checks, commits and rollback |

## Run locally

Install Node.js 24, npm 11, Git and MongoDB. Configure your Git author name and email, then start MongoDB at `127.0.0.1:27017`.

### 1. Install dependencies

```sh
git clone https://github.com/Shreya-Wani/AutoFix-AI.git
cd AutoFix-AI
npm ci
npx playwright install chromium
```

### 2. Choose a repair mode

**Live repairs (default)** use your Codex account. Install the CLI and sign in.

```sh
npm install -g @openai/codex
codex login
codex login status
```

To **run without AI calls**, skip the CLI setup. Copy [server/.env.example](server/.env.example) to `server/.env` and set `AUTOFIX_AGENT=off`. You can still use the cart and submit reports.

### 3. Start the app

Run this command from the repository root.

```sh
npm run dev
```

Open the [storefront](http://127.0.0.1:5173) and check [API and database health](http://127.0.0.1:4100/api/health). Keep the Git working tree clean for live repairs.

> **Local demo only.** The app has no authentication. Use test data because live repairs send screenshots, notes and selected code to Codex. The default limits are five launches per rolling hour and ten per rolling day. Actual costs depend on your account.

## Reproduce the quantity bug

The main branch already includes the fix. Follow the [isolated demo instructions](docs/OPERATIONS.md#reproduce-the-quantity-bug) to replay the defect in a separate clone. Codex CLI used `gpt-6.3-astra` in the demo. The CLI did not report a per-repair price. In the [recorded runs](docs/evidence/phase8/README.md), three successful repairs averaged **14.94 seconds** from submission to reload.

## Tests

```sh
npm test           # Backend and cart logic
npm run build      # Production frontend
npm run test:e2e   # Browser and API tests with local MongoDB
```

[Operations guide](docs/OPERATIONS.md) · [Design decisions and limitations](docs/DECISIONS.md) · [AI log](docs/AI_LOG.md) · [Demo notes](docs/demo/README.md)
