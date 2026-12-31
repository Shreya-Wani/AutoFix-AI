# Phase 8 · Live repair evaluation

All four cases ran through the actual local app with Playwright driving Edge. Five reports went through screenshot capture, rectangle annotation, the HTTP upload endpoint, MongoDB, the FIFO worker and the signed-in Codex CLI (gpt-6.3-astra). Each attempt used a fresh local database and browser profile. The app ran on port 4177 so the normal development database stayed separate. The clips are unedited 1440 × 900 browser recordings at 25 fps.

| Case | Queue | Agent stage | Server | Observed | Outcome | Evidence |
|---|---:|---:|---:|---:|---|---|
| 1 · Contrast | 0.658 s | 6.340 s | 13.376 s | 13.959 s | Fixed | [Clip](visual/run.webm) · [Report](visual/report.png) · [Result](visual/result.png) · [Metrics](visual/metrics.json) |
| 2 · Quantity | 0.770 s | 7.373 s | 14.341 s | 14.714 s | Fixed | [Clip](quantity/run.webm) · [Report](quantity/report.png) · [Result](quantity/result.png) · [Metrics](quantity/metrics.json) |
| 3 · Unclear report | 0.851 s | 5.338 s | 6.370 s | 6.793 s | Clarification requested | [Clip](unclear/run.webm) · [Report](unclear/report.png) · [Result](unclear/after.png) · [Metrics](unclear/metrics.json) |
| 4a · Incomplete repair | 0.339 s | 8.245 s | 12.053 s | 12.436 s | Rejected | [Clip](shipping/run.webm) · [Report](shipping/report.png) · [Result](shipping/after.png) · [Metrics](shipping/metrics.json) |
| 4b · With rounding evidence | 0.134 s | 9.330 s | 15.695 s | 16.151 s | Fixed | [Clip](shipping-2/run.webm) · [Report](shipping-2/report.png) · [Result](shipping-2/result.png) · [Metrics](shipping-2/metrics.json) |

Queue time spans Waiting to Working. Agent time includes context preparation and output checks. Server time spans report creation to completion. Observed time starts immediately before clicking Submit and ends when the runner observes completion and reads the cart, including a changed build ID on successes. Polling adds some latency. These intervals overlap. Successful runs averaged **14.94 seconds** observed (three repairs). Account usage was consumed. The CLI did not expose a per-run price.

## 1 · Looks wrong

[Planted text colour](https://github.com/Shreya-Wani/AutoFix-AI/commit/3364e90) made checkout text nearly invisible. [Codex restored white](https://github.com/Shreya-Wani/AutoFix-AI/commit/fb19aa6). Browser contrast went from 1.104:1 to 6.703:1, passing the 4.5:1 check. Compare [before](visual/before.png) and [after reload](visual/after.png).

## 2 · Counts wrong

[Removed the quantity multiplier](https://github.com/Shreya-Wani/AutoFix-AI/commit/3d1caff). Two headphones, one mouse and one keyboard cost ₹4,700. The [incorrect subtotal](quantity/before.png) showed ₹3,200. [Codex repaired the reducer](https://github.com/Shreya-Wani/AutoFix-AI/commit/f3ef8cb). The [reloaded cart](quantity/after.png) retained two headphones. The coupon and discount-cap probes also returned to their expected values.

## 3 · Unclear report

The correct mouse row was marked with exactly “This looks wrong”. The runner set AUTOFIX_REVIEW_VAGUE=1 so Codex saw the note. At the time, this bypassed the local shortcut. Since Phase 10.5, Codex review is the default and AUTOFIX_REVIEW_VAGUE=0 opts into local clarification. Both modes retain the veto on edits. Codex itself returned NEEDS_CLARIFICATION and asked what was wrong with the ₹500 mouse row. There was no patch, commit or reload. HEAD remained f3ef8cb.

## 4 · How the first attempt failed

[The fixture](https://github.com/Shreya-Wani/AutoFix-AI/commit/f2728b9) incorrectly reduced the free-shipping threshold and computed the discount rate by subtracting 0.90 from 1. The [baseline](shipping/baseline.txt) had three failing tests. The first report described the visible shipping symptom. Codex correctly repaired the shipping condition but missed the separate rounding problem. The regression gate rejected the candidate and left HEAD at f2728b9.

I reapplied the saved proposal in a temporary copy after checking the input hashes. The [isolated replay](shipping/replay.txt) passed 19 of 20 tests. In JavaScript, 105 × (1 − 0.90) evaluates to 10.499999999999998. The discount rounded to 10 paise instead of 11. This diagnostic came from the independent replay. The app itself showed the failed regression gate.

The second report included the failing 105-paise input and both expected amounts. [Codex corrected both expressions](https://github.com/Shreya-Wani/AutoFix-AI/commit/f3e10a8). Dividing by 10 gives 10.5 before rounding. The ₹2,100 basket received a ₹210 discount and ₹100 shipping, changing the displayed total from [₹1,890](shipping-2/before.png) to [₹1,990](shipping-2/after.png). The app published only this verified version. The final shop source matches the pre-evaluation baseline.

## Audit and replay

Run `node --test tests/evidence.mjs` with full Git history to check each recorded patch against the corresponding revision, the model decisions, timing fields and release outcomes. Each folder includes the marked PNG, before/after views, in-progress screen, full report data and recording. These clips are source footage for the separate submission video.

Historical checkouts predate the usage ledger. To keep the current quota policy, use the [current quantity demo instructions](../../../README.md#reproduce-the-quantity-bug) and run the scenario command below before starting the normal server.

To reproduce one historical run, use a separate clean checkout at its planted revision (or f3ef8cb for the vague report), install dependencies with npm ci, and install Playwright FFmpeg with npx playwright install ffmpeg. Use the setup in the root README for MongoDB, browser and signed-in Codex. The command below is an example for the quantity defect at 3d1caff. It consumes account usage and may create a local repair commit. Responses and timings may vary.

    node tests/scenario.live.mjs quantity "I selected two headphones. The line says ₹3,000 but the total still counts one. I expected ₹4,700, not ₹3,200."

The runner writes to runtime/phase8 under a new case name and refuses to overwrite existing footage. It leaves each local evaluation database available for inspection. The runner never pushes.
