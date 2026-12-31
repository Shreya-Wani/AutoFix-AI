# Operations and verification guide

Start with the [setup instructions](../README.md). Commands run from the repository root.

## Phase 10 usage policy

See [configuration and billing scope](#codex-usage-and-cost-controls). All current live entry points call `runCodex` in `server/agent.js`. Before spawning the CLI, `server/usage.js` uses a single atomic MongoDB update to check both windows using database time and append a unique reservation only if both have room. A majority-acknowledged result must contain the new reservation before the child process starts. An uncertain write can therefore consume a slot without launching a child. This conservative choice protects the cap across crashes. No background reset job is required.

Use `npm run test:usage` with local MongoDB to exercise contention, cross-process persistence, failed launches, blocked reports and expiry with synthetic callbacks in an isolated database. Use `GET /api/usage` for aggregate monitoring. A 503 means the policy could not be evaluated. Check the usage URI, database connectivity and environment values before submitting again. Reports and usage counters have separate database configuration.

## Phase 2 experiment

The server-side command uses a synthetic annotated cart image and a deliberately incorrect subtotal function. It passes the source inline to an ephemeral read-only Codex process in a temporary directory, with a 120-second timeout. The ID comes from the image. The backend checks the structured answer against one permitted multiplication expression and evaluates the candidate in memory on three cases. This narrow fixture is not a general code sandbox. No public agent endpoint is exposed.

Observed on Windows with Codex CLI 0.180.0-alpha.5.1 and model gpt-6.3-astra (CLI default). One run took 5.394 seconds and changed the sample result from 500 to 1500. Per-run cost was unavailable. This is a probe duration, not an estimate for a complete repair.

See the [AI log](AI_LOG.md) for the experiment history.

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
- The API decodes and re-encodes PNGs (5 MiB limit, up to 4096 pixels per side and 6 million pixels). MongoDB stores the flattened annotated image as binary alongside the note in bugreports. The server assigns the ID, timestamps and status. Phase 6 connects this queue to Codex by default.

This is an unauthenticated loopback demo. Reports are shared by users of the local instance and retained in MongoDB. Keep it local and use test data only.

## Phase 5 orchestration

Run npm run dev with local MongoDB. The Express process starts one background polling loop. The submission dialog and Recent reports receive Server-Sent Events at GET /api/events. Each connection receives a fresh metadata snapshot and reconnects automatically.

The browser also fetches `GET /api/reports` after submission and when the tab regains focus, becomes visible or comes back online. It polls every two seconds while a report is pending, the stream is disconnected or a check needs retrying, and every twelve seconds when idle. The endpoint returns the current build ID in `X-AutoFix-Build`. A missed release or undo event can therefore trigger the same draft-safe reload. Polling only reads saved status and never resubmits a report or invokes Codex.

The history view includes the latest 30 reports, older active jobs and the latest repair or revert. Retaining the revert prevents an older repair from becoming eligible for undo again. The browser compares commit IDs across automatic reloads so a server restart alone does not announce a fix. Position 1 means next waiting job, excluding the active job.

- Completed multipart uploads enter validation in arrival order in one local API process. A MongoDB counter assigns each accepted report a unique increasing sequence. The saved report doubles as the durable job. On startup older unnumbered reports are imported in creation order with ID as a tie breaker.
- A sorted atomic claim selects the oldest waiting report. A partial unique index permits only one Working document. An owner token prevents a stale worker from finishing a reassigned job.
- The worker checks the stored screenshot and description. It then runs the Phase 6 proposal stage unless disabled. Only the release service can mark a proposal Fixed.
- A 15-second lease renews every five seconds. On expiry, an interrupted check retries once at its original sequence. A second interruption ends as Not Fixed. Transition timestamps and messages stay in MongoDB. This retry policy is for read-only checks. The release worker reconciles pending Git changes before retry.
- The app targets a single local API, not multiple distributed servers. Clients receive current state plus persisted transitions, so a fast Working step is still visible in history.

Run npm run test:queue with MongoDB listening on localhost:27017. It exercises competing workers, terminates a test child mid-job and waits for actual lease expiry in a randomly named test database. Run npm test and npm run test:e2e for offline and full-stack regressions.

## Phase 6 candidate generation

**Account usage**. By default, submitting a report can send its annotated image, page, note and two shop source files to the signed-in Codex CLI. Use only test data. Run codex login status and configure applicable account spending limits first. To prevent agent calls, set AUTOFIX_AGENT=off in server/.env and restart the server. Playwright sets this automatically. Interrupted jobs may use a second invocation under the lease retry policy.

The worker checks the evidence, passes the pricing rules, cart.js, shop.css and exact editable expressions to Codex. By default Codex reviews “This looks wrong” under a backend veto. Set AUTOFIX_REVIEW_VAGUE=0 to answer recognized vague phrases locally. Other reports can produce PROPOSE_FIX, NEEDS_CLARIFICATION or NO_DEFECT_FOUND. Recent reports shows the outcome and agent timing when available.

- The backend starts an ephemeral CLI process in a fresh temporary directory with a restricted environment and a 120-second timeout. It requests read-only sandboxing, disables shell tools, web search, subagents, plugins, apps and computer use, and does not load user config. This relies on the installed CLI and OS sandbox, not a dedicated VM.
- The note and screenshot are untrusted. Instructions in the prompt are backed by a strict JSON schema and independent checks. The model has no choice of output path. The server accepts at most three distinct changes to item count, subtotal, discount, shipping, net, total or the checkout text and background colours. Other UI defects are outside the repair scope.
- Acorn parses arithmetic edits without running generated code. The server checks allowed syntax, source matches, target ranges, colour values and stale files. It stages the two files temporarily and removes the workspace. MongoDB retains the edits and SHA-256 hashes of the source versions. Neither the public reports endpoint nor the event stream includes raw patches.
- Valid syntax does not establish correct behaviour. Only the Phase 7 release service can promote a candidate and mark it Fixed.

Run npm run test:repair:live explicitly for a real account-backed integration test with local MongoDB. It creates an isolated subtotal defect, uses a synthetic annotated cart and compares the generated expression with the known baseline. Two measured candidate runs took 6.180 s and 7.565 s. The second reported gpt-6.3-astra. The CLI provided no per-run cost. These times exclude release checks.

## Phase 7 verification, publishing and undo

Run npm run dev from a clean Git checkout with a configured Git author, npm development dependencies, MongoDB and a working Playwright browser. Use Edge on Windows or install Chromium with npx playwright install chromium. The worker makes local commits automatically. It never pushes those commits remotely. Use test data and only run one server per repository.

1. On startup, the server builds the current local client under runtime/builds. For a manual demo, commit one planted defect **before** starting the server. Manual edits do not hot reload. The original clean cart has no intentional bug.
2. After Codex proposes a repair, the server checks source hashes and allowed expressions again. It must reproduce a pricing or contrast failure matching the proposed category on the served build.
3. It builds a separate candidate, runs the 20 cart regressions against the candidate source and checks the actual bundle in headless Edge or Chromium. Browser probes cover the initial basket, quantity, discount, post-discount shipping, free-shipping threshold, cap, single item, checkout dialog and 4.5:1 text contrast. Changes outside this coverage cannot be reliably diagnosed. New failures always block release. A cart change must clear the cart suite and all non-contrast browser checks, including a four-unit count after increasing headphones. A CSS-only change must clear contrast and can retain the same named cart failures only with unchanged cart source and identical failing browser measurements. The report lists remaining failures.
4. The server checks Git HEAD and cleanliness again, writes only the approved cart.js or shop.css edits and commits those paths with the report ID. The verified bundle becomes active and the report records the commit and before/after measurements. A version event waits for an open draft to be submitted or closed, then reloads the browser and preserves cart state.
5. Use **Undo Last Fix** in the notification or Recent reports. Confirm to restore the previous behaviour, including the original defect. POST /api/fixes/undo requires the latest fix hash and the undo header. It rejects a busy queue, dirty tree, stale commit or unexpected paths. It rebuilds the parent and compares its browser measurements with the pre-repair baseline before git revert creates a history-preserving commit. This is single-level undo at HEAD.
6. A pending record lets startup reconcile a matching Git commit with MongoDB if the final database update was interrupted. Mismatched history or an interrupted partial file write may require manual Git review. Use the local demo with a single trusted developer. Old build directories remain under ignored runtime/builds for open tabs.

### Repeatable release test

Run npm run test:release. This uses a disposable Git repository and separate local MongoDB database. The test rejects a deliberately incorrect proposal, submits a real annotated report in Edge, verifies the commit and automatic reload, simulates an interrupted database update and exercises undo. By default it supplies deterministic model responses. For a real Codex proposal, run in PowerShell:

    $env:AUTOFIX_LIVE_RELEASE='1'
    npm run test:release
    Remove-Item Env:AUTOFIX_LIVE_RELEASE

The live option uses authenticated account capacity. The initial wrong proposal remains a test double. In the measured live run gpt-6.3-astra proposed the correction in 6.381 seconds. The complete test including rejection and undo took about 29 seconds. No per-call cost was reported. These disposable commits are separate from final demonstration history.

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

The release suite uses deterministic proposals by default. The [recorded evaluation](evidence/phase8/README.md) used real Codex. The optional `npm run probe` and `npm run test:repair:live` also consume account usage.

## Phase 10.5 recheck

The [new run summary](evidence/phase10-5.json) separates five live Codex attempts from two recorded-response replays in disposable checkouts. The first contrast and quantity runs proposed the same edits as Phase 8 but the evaluation copy lacked the local Vitest executable. Both were blocked. After connecting the installed dependencies, replaying those responses through the browser produced two verified commits and reloads. The live vague report requested clarification. The incomplete shipping proposal was blocked and the corrected attempt reloaded at ₹1,990. The original video and timing table above still describe Phase 8.

Run `npm run test:release` for both orders of the combined contrast and quantity fixture, a draft held across publication, rollback and the two shipping proposals. This uses saved responses and test doubles by default.
