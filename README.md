# AutoFix AI

A shopper marks a wrong total on a screenshot. A Node.js worker asks Codex for a small source change, checks the proposed fix against the running cart and publishes a new build only after independent tests pass.

**[Watch or download the 3:18 demo](https://raw.githubusercontent.com/Shreya-Wani/AutoFix-AI/main/docs/demo/AutoFix-AI.mp4)** · [Transcript and prompts](docs/demo/README.md) · [Live evidence](docs/evidence/phase8/README.md) · [AI log](docs/AI_LOG.md) · [Submission checklist](docs/SUBMISSION.md)

## What happened in five live reports

| Case | Observed outcome | Local repair commit |
|---|---|---|
| Checkout contrast | Label contrast rose from 1.104:1 to 6.703:1 | [fb19aa6](https://github.com/Shreya-Wani/AutoFix-AI/commit/fb19aa6) |
| Quantity | Two headphones stayed in the cart after reload. The total rose from ₹3,200 to ₹4,700. | [f3ef8cb](https://github.com/Shreya-Wani/AutoFix-AI/commit/f3ef8cb) |
| “This looks wrong” | Codex asked for clarification. The page stayed unchanged. | None |
| Shipping, first attempt | A threshold fix missed a rounding defect. A separate replay passed 19 of 20 tests. | Blocked |
| Shipping, second attempt | Adding the failing 105-paise example led to both corrections. The total reached ₹1,990. | [f3e10a8](https://github.com/Shreya-Wani/AutoFix-AI/commit/f3e10a8) |

The signed-in **Codex CLI** (tested with 0.180.0-alpha.5.1) reported **gpt-6.3-astra**. The local CLI default can vary. Three successful reports averaged **14.94 seconds** from Submit to the runner observing the reloaded cart (13.959–16.151 seconds). This excludes time spent preparing reports and investigating the rejected attempt.

**Cost** was unavailable per call. Each of the five live submissions used authenticated account capacity. Check your plan and set applicable spending limits before running live tests. Interrupted jobs can use a second call.

## Run locally

Use Node.js 24, npm 11, Git with an author name and email configured, and MongoDB running locally. Use Microsoft Edge on Windows or install Chromium with `npx playwright install chromium` after dependency installation. For live repairs, install the Codex CLI on PATH (for example, `npm install -g @openai/codex`) and run `codex login` if needed.

```sh
git clone https://github.com/Shreya-Wani/AutoFix-AI.git
cd AutoFix-AI
npm ci
codex login status
npm run dev
```

Open [the cart](http://127.0.0.1:5173) and check [API health](http://127.0.0.1:4100/api/health). The default database is `mongodb://127.0.0.1:27017/autofix_ai`. For overrides, copy [server/.env.example](server/.env.example) to `server/.env`. Restart the server after configuration or manual source changes.

**Use synthetic data only.** Reports persist locally and are visible to anyone with access to this unauthenticated instance. Submitting a report can send its marked image, note, page and shop source to Codex. For a walkthrough without model calls, set `AUTOFIX_AGENT=off` before starting and skip CLI setup. Keep one server per checkout and a clean working tree. Successful repairs commit locally and never push automatically.

## Reproduce the quantity bug

The default branch has already been repaired. Use a separate clone with full history, a fresh browser profile and an unused local database. Stop any other instance using the same ports. In that clone run `git switch -c demo-quantity 3d1caff`, then `npm ci`. Set `MONGODB_URI=mongodb://127.0.0.1:27017/autofix_quantity_demo` in `server/.env` and run `npm run dev` with live repairs enabled.

1. Increase headphones to two. The line reads ₹3,000 but the total stays at ₹3,200.
2. Select **Report a bug**, draw a rectangle around the total and describe the expected ₹4,700. Review the image and submit.
3. Follow the job in **Recent reports**. On a verified fix, confirm the reloaded total and retained quantity. Inspect `git show -1`. Responses vary. A failed verification leaves the original build active.
4. With a clean checkout and idle queue, confirm **Undo Last Fix** to restore the defect with a new revert commit.

## Repair pipeline

```mermaid
flowchart TD
  A[React screenshot and note] --> B[Express validation]
  B --> C[(MongoDB FIFO queue)]
  C --> D[Node worker and read-only Codex CLI]
  D --> E{Allowed structured edit?}
  E -->|Yes| F[Reproduce defect and build candidate]
  F --> G{Cart tests and browser checks pass?}
  E -->|No| H[Keep existing version and explain]
  G -->|No| H
  G -->|Yes| I[Local Git commit and publish verified build]
  I --> J[Version event triggers browser reload]
```

[Operations guide](docs/OPERATIONS.md) covers business rules, HTTP endpoints, leases, sandbox limits, publication and undo. [Design decisions and limitations](docs/DECISIONS.md) explains the trade-offs.

## Verification

Run from the repository root with development dependencies installed. The following checks require no model calls under default settings. Browser and integration suites need local MongoDB and a browser. The evidence audit needs full Git history.

```sh
npm test
npm run build
npm run test:e2e
npm run test:queue
npm run test:release
node --test tests/evidence.mjs
```

The release suite uses deterministic proposals by default. The [recorded evaluation](docs/evidence/phase8/README.md) used real Codex. The optional `npm run probe` and `npm run test:repair:live` also consume account usage.
