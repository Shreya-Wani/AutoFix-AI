# AutoFix AI · Narrated demonstration

[Download the 3:18 video](https://raw.githubusercontent.com/Shreya-Wani/AutoFix-AI/main/docs/demo/AutoFix-AI.mp4) · [Captions](AutoFix-AI.srt) · [Original browser recordings](../evidence/phase8/README.md)

Codex directed [Playwright in Edge](../../tests/scenario.live.mjs), wrote the script and assembled the footage with Python, Pillow and FFmpeg. OpenAI Sound generated the English narration using one VoiceCaster voice throughout. The production uses real local application sessions, with explanatory cards and brief holds on final frames. The main quantity case is continuous. The checkout, shipping and retry clips omit 6, 5 and 8 seconds of waiting respectively. Each is labeled on screen. No user actions or results were synthesized.

The [Phase 8 measurements](../evidence/phase8/README.md) cover three published repairs, a clarification and a rejected attempt. The video explains Undo Last Fix with a card. The [release test](../../tests/release.integration.mjs) exercises the actual undo. The isolated diagnostic replay is labeled separately from the live sessions.

## Production prompts

> Let's start Phase 8 now. Run all four mandatory internship scenarios through the actual application with real Codex, capture evidence and execution metrics, maintain the AI log and Git history, and push to GitHub after verification.

> Let's start Phase 9 now. Complete the professional README, documentation, AI log and 3–5 minute AI-generated demo video using our real recordings. Prepare the final submission checklist and push everything to GitHub after verification.

> Let's start Phase 11 now. Create the final 3–5 minute demo video with professional AI voice-over using our real recordings, cover all PDF requirements, update the AI log and push everything to GitHub after verification.

Each Sound request used this direction with the corresponding timed transcript below. The caption file gives absolute cue times.

> Professional product walkthrough, conversational and composed, close studio microphone, dry solo narration. Clear articulation with thoughtful pauses, steady volume and natural sentence endings.

## Voice-over transcript

### 00:00 · The cart and the repair pipeline

What happens when a shopper adds a second pair of headphones, but the total stays the same? With AutoFix A I, the shopper marks the problem on screen. Codex proposes a change to the actual source code. React captures the cart. Express checks the image and note, and a Node worker takes the oldest report from Mongo D B. The agent has read-only access. The server decides whether to accept the edit, commit it in Git, and reload the page.

### 00:31 · Quantity · full loop

Watch the headphones. The line doubles to three thousand rupees, but the total barely reacts. I select Report a Bug, draw a box around the total, and type what I expected. The worker sends that evidence to Codex. The subtotal formula was counting each product only once. The proposed fix multiplies each price by its quantity. After verification, the cart reloads with both pairs still selected.

### 00:58 · Verification and Undo Last Fix

Here's the arithmetic. Three thousand for the headphones, five hundred for the mouse, and twelve hundred for the keyboard. That's forty-seven hundred rupees. Each repair gets its own commit, so Undo Last Fix can restore the previous build without erasing history.

### 01:14 · Checkout contrast

Now look at the purple checkout button. Its label is almost the same color as the background. The browser measures the contrast before and after the edit. Our minimum is four and a half to one. Changing the text to white raises that ratio to six point seven to one. You can read the label again.

### 01:36 · Ambiguous report

What if the shopper just says, this looks wrong? The highlighted mouse really does cost five hundred rupees. Codex asks for clarification. The server also blocks edits for that vague report, so the cart stays exactly as it was.

### 01:51 · Rejected shipping patch

Here's the harder case. A discount brings the order below the free shipping threshold. Codex corrects the shipping rule. That would fix this basket, but a second problem survives in the discount calculation. The regression tests catch it. The report says not fixed, and the server keeps the previous version running.

### 02:12 · Diagnosing the rounding error

Replaying the rejected patch revealed one failing test out of twenty. The key was a tiny subtotal of one hundred and five paise. Ten percent should round to eleven paise. Floating point arithmetic put the result just below ten and a half, so it rounded down instead.

### 02:29 · Retry with a counterexample

For the second attempt, I add that exact example to the report, alongside the missing shipping charge. This time, Codex corrects both expressions. Dividing by ten gives exactly ten and a half before rounding. All twenty cart tests pass. The server checks the new build in a browser before publishing it. After reload, a hundred rupees for shipping brings the total to nineteen hundred and ninety rupees.

### 02:56 · Engineering decision and next steps

I chose an isolated build over immediate hot reload because I didn't want shoppers to see an untested change. The three successful repairs averaged about fifteen seconds. Since recording, I've added the names of failing tests to the report. With more time, I'd test more prices around each discount and shipping boundary, and add automatic expiry for screenshots.
