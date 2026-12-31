# Design decisions and remaining work

| Decision | Alternative considered | Why it matters |
|---|---|---|
| Store the report and queue state together in MongoDB | Add Redis and a second job record | One durable sequence and lease are sufficient for a single local worker. The [queue test](../tests/queue.integration.mjs) interrupts a worker and checks recovery. |
| Give Codex a marked PNG, pricing rules and specific editable expressions | Give an agent a writable checkout | The backend can reject unexpected targets, stale edits and unsupported syntax before building. This deliberately limits which defects can be fixed. |
| Build and test an isolated candidate | Hot reload model edits directly | The first shipping proposal looked correct for the reported basket. A rounding regression blocked publication. [Replay evidence](evidence/phase8/shipping/replay.txt) shows why. |
| Commit verified repairs and use Git revert for undo | Reset branch history | Reviewers can inspect the original defect, correction and any later reversal. Undo is limited to the latest eligible fix at HEAD. |

## Why reserve before starting Codex?

An in-memory counter would reset on restart. Separate reads and writes could admit multiple requests into the final slot. One MongoDB document keeps both rolling counts and the reservation in a single atomic update. A crash can waste a slot, but refunding it could allow a second billable call. This is a shared local limit. It cannot measure actual account charges or cover launches outside this code.

## Independent repairs

Accepting any reduction in failing tests would allow the incomplete shipping proposal to ship. Requiring a completely green baseline after every change blocked independent contrast and pricing fixes. The release gate now requires the edited category to pass and checks that unresolved failures in the other category are unchanged. This intentionally groups all cart logic together.

## What changed after the demo?

The original silent cut proposed making failures easier to diagnose. The narrated version explains the change at 02:56. The [reporting update](https://github.com/Shreya-Wani/AutoFix-AI/commit/8d08e58) now lists failed cart tests, including the 105-paise case, and distinguishes an incomplete test run from a rejected candidate. Report details only claim that all checks passed when no failures remain. The browser footage preserves the original behavior.

Two pricing defects can still block each other because quantity, discounts, shipping and totals share inputs. The first shipping proposal fixed the displayed threshold while leaving rounding wrong. Accepting a smaller failure count would have published that incomplete repair. We require every cart test to pass for a cart change and allow an unchanged, independent contrast failure to remain visible.

## Known problems

- Verification covers specific pricing, checkout and contrast behavior. Passing these probes cannot establish correctness on every screen. Checkout is a simulation.
- Short reports may need clarification. The recorded ambiguity mode is now the default. The server still vetoes patches for recognized vague notes. Set `AUTOFIX_REVIEW_VAGUE=0` to conserve quota.
- One trusted local user and one server are assumed. There is no authentication, tenant isolation or automatic removal of old screenshots and builds. The CLI depends on OS sandbox support.
- A dirty tree or unexpected branch change blocks release. After a crash with partial writes, inspect Git status, the pending report and the served build before continuing. Automatic reconciliation is limited to matching history.

## Next work, in priority order

1. Add generated boundary cases around rounding, coupon caps and free shipping, then extend browser checks before expanding the permitted edits.
2. Add report expiration, build cleanup, access control and per-user usage policies before considering shared deployment.
