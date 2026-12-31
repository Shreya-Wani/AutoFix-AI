# AutoFix AI

A shopping cart that repairs bugs reported through annotated screenshots. In the demo, adding a second pair of headphones leaves the total at ₹3,200. AutoFix AI corrects the calculation and reloads the cart at **₹4,700**.

**[Watch the narrated demo · 3:18](https://raw.githubusercontent.com/Shreya-Wani/AutoFix-AI/main/docs/demo/AutoFix-AI.mp4)** · [Try the bug locally](docs/OPERATIONS.md#reproduce-the-quantity-bug)

## How it works

1. **Report** — React captures the cart. Mark the problem and describe what you expected.
2. **Repair** — Express queues reports in MongoDB. A Node.js worker asks Codex CLI for a targeted code change.
3. **Verify** — Vitest and Playwright check the fix. If it passes, the server commits it locally and reloads the page. Otherwise, it explains why. **Undo Last Fix** reverts the latest repair.

## Run locally

Use Node.js 24, npm 11, Git with an author configured, and a running local MongoDB instance.

```sh
git clone https://github.com/Shreya-Wani/AutoFix-AI.git
cd AutoFix-AI
npm ci
npx playwright install chromium
npm install -g @openai/codex
codex login
npm run dev
```

Open [the cart](http://127.0.0.1:5173). Use test data only. Codex receives the marked screenshot, note and selected code.

## Results and cost

Three verified repairs using `gpt-6.3-astra` averaged **14.94 seconds** from submission to reload. Codex used account capacity and reported no per-fix price. The app defaults to 5 runs per hour and 10 per day.

[Setup and tests](docs/OPERATIONS.md) · [Demo prompts](docs/demo/README.md) · [Evidence](docs/evidence/phase8/README.md) · [Decisions and limits](docs/DECISIONS.md) · [AI log](docs/AI_LOG.md)
