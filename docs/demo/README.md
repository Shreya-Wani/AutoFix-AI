# AutoFix AI · Production notes

Codex wrote the script, directed Playwright in Edge and assembled the five original [browser recordings](../evidence/phase8/README.md) with Python, Pillow and FFmpeg. The on-screen narration carries the explanation without audio. All clips play at recorded speed, with a brief hold on the final frame. The numbers on each title identify the assignment cases.

## Prompts

> Let's start Phase 8 now. Run all four mandatory internship scenarios through the actual application with real Codex, capture evidence and execution metrics, maintain the AI log and Git history, and push to GitHub after verification.

> Let's start Phase 9 now. Complete the professional README, documentation, AI log and 3–5 minute AI-generated demo video using our real recordings. Prepare the final submission checklist and push everything to GitHub after verification.

The recording instructions appear in [the live runner](../../tests/scenario.live.mjs). Each submitted bug description and model response is preserved with its case metrics. The following script is the complete screen text, apart from navigation labels and the application itself.

## 00:00 · MERN shopping cart / Can a cart fix its own total?

- **Report the symptom**  A shopper circles a wrong amount and describes the expected price.
- **Give Codex a narrow task**  The agent sees the marked screenshot, the note and selected cart code.
- **Check the result in a browser**  Five real reports produced three fixes, one clarification and one rejected patch.

## 00:14 · Architecture / Who decides what ships?

- **React → Express → MongoDB**  Express validates the PNG and note. A single Node worker claims the oldest report.
- **Codex CLI → structured proposal**  A read-only agent can suggest edits. The server checks each target and expression.
- **Tests → Git → browser**  A passing build earns a local commit. Server-sent events tell React to reload.

## 00:31 · Case 02 / Two headphones, one missing price

- 00:31  Watch the headphones. The line reaches ₹3,000, but the basket stays at ₹3,200.
- 00:36  Report a bug captures the cart. The rectangle marks the mismatch for Codex.
- 00:41  The report asks for ₹4,700. The worker checks the running build for a pricing failure.
- 00:46  The proposed subtotal now multiplies each price by its quantity.
- 00:51  The candidate must pass 20 cart tests and browser checks before publication.
- 00:55  After reload, two headphones remain. The total is ₹4,700.   /   f3ef8cb

## 00:58 · Case 01 / A checkout label that disappears

- 00:58  The checkout button has a label, but its text nearly matches the background.
- 01:04  The marked image identifies the button. The note asks for readable text.
- 01:10  The browser measures a contrast ratio of 1.104 to 1. The minimum here is 4.5 to 1.
- 01:16  Codex proposes white text. The browser checks the rendered colors again.
- 01:21  The published label reaches 6.703 to 1. Pricing tests still pass.   /   fb19aa6

## 01:26 · Case 03 / When the evidence is ambiguous

- 01:26  The mouse costs ₹500. The report says only “This looks wrong”.
- 01:31  For this evaluation, even a vague note goes to Codex. The server still blocks edits.
- 01:36  Codex asks for clarification. No patch, commit or reload follows.

## 01:41 · Case 04A / A plausible patch fails verification

- 01:41  SAVE10 brings ₹2,100 down to ₹1,890. That falls below the free shipping threshold.
- 01:47  Shipping should add ₹100. The first report describes this visible error.
- 01:53  Codex corrects the threshold. A second defect is still hiding in the discount.
- 01:59  The regression suite blocks publication. The old build stays active.
- 02:04  Recent reports shows the failure. Git stays at f2728b9.

## 02:07 · Isolated replay / Why did one test fail?

- **Replay the rejected patch**  A separate copy passed 19 of 20 tests. The app itself only reported the failed gate.
- **Try a subtotal of 105 paise**  105 × (1 − 0.90) evaluates to 10.499999999999998. Rounding gives 10 paise.
- **Give the agent a counterexample**  Ten percent should round to 11 paise. The next report includes that exact input.

## 02:24 · Case 04B / Retry with the failing example

- 02:24  Start from the same broken revision. The previous attempt changed no source files.
- 02:31  The new report includes both expected shipping and the 105-paise example.
- 02:38  Now Codex proposes two edits. It checks shipping after the discount…
- 02:44  …and divides by ten before rounding. For 105 paise, that gives exactly 10.5.
- 02:50  All 20 tests pass. The browser checks the candidate and the server commits it.
- 02:55  ₹1,890 plus ₹100 shipping gives ₹1,990 after reload.   /   f3e10a8

## 02:59 · Engineering choices / Keep unverified edits off the page

- **Decision   /   Build a separate candidate**  Hot reload would show a proposed edit before the tests could reject it.
- **Trade-off   /   Extra build time**  The three successful reports averaged 14.94 seconds from submission to reload.
- **Next   /   Make failed tests easier to act on**  Show a safe failing input in the report so the next attempt needs no manual replay.
