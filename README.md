# AutoFix AI

A shopper marks a wrong total on a screenshot. A Node.js worker asks Codex for a small source change, checks the proposed fix against the running cart and publishes a new build only after independent tests pass.

**[Watch or download the narrated 3:18 demo](https://raw.githubusercontent.com/Shreya-Wani/AutoFix-AI/main/docs/demo/AutoFix-AI.mp4)** · [Transcript and prompts](docs/demo/README.md) · [Live evidence](docs/evidence/phase8/README.md) · [AI log](docs/AI_LOG.md) · [Submission checklist](docs/SUBMISSION.md)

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

### Phase 10.5 recheck

The [new run summary](docs/evidence/phase10-5.json) separates five live Codex attempts from two recorded-response replays in disposable checkouts. The first contrast and quantity runs proposed the same edits as Phase 8 but the evaluation copy lacked the local Vitest executable. Both were blocked. After connecting the installed dependencies, replaying those responses through the browser produced two verified commits and reloads. The live vague report requested clarification. The incomplete shipping proposal was blocked and the corrected attempt reloaded at ₹1,990. The original video and timing table above still describe Phase 8.

Run `npm run test:release` for both orders of the combined contrast and quantity fixture, a draft held across publication, rollback and the two shipping proposals. This uses saved responses and test doubles by default.

## Repair scope and behavior

- On Windows the backend looks for a native `codex.exe` or a standard global npm `codex.cmd` installation with its adjacent `node_modules/@openai/codex/bin/codex.js`. It launches the JavaScript entry through Node without a command shell. Restart the server after changing PATH.
- Vague notes such as “This looks wrong” now go to Codex by default and consume one allowance. The server independently vetoes edits for recognized vague phrases. Set `AUTOFIX_REVIEW_VAGUE=0` for local clarification without an invocation.
- The agent may propose up to three edits across eight targets. These are the unit count, subtotal, discount, shipping, net and total formulas and the checkout foreground and background colors. Other controls, layout, product data and server behavior are outside this repair policy.
- Checkout contrast and cart logic are verified separately. A fix must clear its own category. Only unchanged failures from the other category may remain, and Recent reports identifies them. Two unrelated defects inside the same category can still block one another. A shipping fix that misses a rounding error is still rejected. Report details name failing tests. If the suite cannot run, the report says verification was incomplete and the existing build stays active.
- If a release arrives while you annotate or type, the editor keeps your draft open. The page reloads after a successful submission or cancellation. Manual refresh can still discard an unsent draft.

## Codex usage and cost controls

The app allows **5 Codex launches per rolling hour and 10 per rolling 24 hours** by default. Both limits apply at once. A run at 14:20 leaves the hourly window at 15:20 and the daily window at 14:20 the next day. There is no midnight reset.

Open [local usage](http://127.0.0.1:4100/api/usage) to inspect the policy. The read-only endpoint returns whether runs are enabled, the lifetime reservation count and each window's limit, used count, remaining allowance and next available UTC time when full. When both windows are full, wait for the later time. A disabled policy must be re-enabled before any launch.

To change the defaults, edit `server/.env` and restart the server. Environment variables supplied by the shell take precedence.

```dotenv
AUTOFIX_AGENT=on
AUTOFIX_MAX_HOURLY_RUNS=5
AUTOFIX_MAX_DAILY_RUNS=10
AUTOFIX_USAGE_URI=mongodb://127.0.0.1:27017/autofix_ai
```

- Set either limit to `0` or set `AUTOFIX_AGENT=off` to block new launches. Existing processes retain their 120-second timeout. Limits accept whole numbers from 0 to 9999 without leading zeros. Invalid settings or a failed MongoDB check block the launch.
- Repairs, retries, the CLI probe and live evaluations share the same ledger. Keep the same usage URI and limits across processes. The usage database is independent of `MONGODB_URI` so changing report databases does not reset the allowance. Configure both URIs if using a different MongoDB host.
- Each attempt reserves a slot before starting the CLI. Failed launches, timeouts, interrupted runs and rejected patches still count. Local clarification without Codex, blocked requests, usage lookups and simulated responses consume no slots.
- When blocked, the report remains **Not Fixed** with a reason and, for exhausted quotas, a retry time. Submit a new report when capacity returns. No automatic billing or deferred launch occurs on expiry.
- MongoDB stores a cumulative counter and recent reservation IDs, kinds and timestamps in `codex_usage`. Expired entries are ignored on reads and pruned during reservation checks. The ledger does not store screenshots, prompts, credentials or model output. Tracking starts with Phase 10. It excludes earlier runs and independent Codex sessions.

**Billing boundary.** These limits bound invocation counts. Token use and charges can vary per invocation. They cannot enforce a currency budget or control subscription charges. Check the account's spending settings and automatic reload separately. No billing settings are changed by this app.


## Reproduce the quantity bug

The default branch has already been repaired. Use a separate clone with full history, a fresh browser profile and an unused report database. Stop any other instance using the same ports. Start from current main and replay only the planted defect so the Phase 10 usage limits stay active.

```sh
git switch -c demo-quantity
git cherry-pick 3d1caff
npm ci
```

Set `MONGODB_URI=mongodb://127.0.0.1:27017/autofix_quantity_demo` in `server/.env` and run `npm run dev` with live repairs enabled.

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
  F --> G{Target fixed without new failures?}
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
npm run test:usage
npm run test:release
node --test tests/evidence.mjs
```

The release suite uses deterministic proposals by default. The [recorded evaluation](docs/evidence/phase8/README.md) used real Codex. The optional `npm run probe` and `npm run test:repair:live` also consume account usage.
