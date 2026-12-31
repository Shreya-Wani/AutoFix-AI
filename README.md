# AutoFix AI

AutoFix AI is a local MERN shopping cart that turns annotated bug reports into tested code changes.

**[Watch the 3:18 demo](https://raw.githubusercontent.com/Shreya-Wani/AutoFix-AI/main/docs/demo/AutoFix-AI.mp4)** · [Try the same bug locally](docs/OPERATIONS.md#reproduce-the-quantity-bug)

## The problem

A shopper adds a second pair of headphones. The item line doubles to ₹3,000, but the cart total stays at ₹3,200. The shopper can point to the error, but finding its cause and checking whether a fix breaks discounts or shipping takes more work.

## The solution

The shopper selects **Report a bug**, circles the total on a screenshot and explains what they expected. AutoFix AI uses Codex to propose a repair and tests it in a separate build.

In the demo, the subtotal counted each product only once. The repair multiplied each price by its quantity. The cart reloaded with both pairs still selected and the correct total of **₹4,700**.

## Architecture and workflow

```mermaid
flowchart TD
    A[React storefront] -->|Screenshot and note| B[Express API]
    B --> C[(MongoDB report queue)]
    C -->|Oldest report first| D[Node.js worker]
    D -->|Evidence and selected code| E[Codex CLI]
    E -->|Proposed edits| F[Backend validation and tests]
    F -->|Verified| G[Git commit and publish build]
    G -->|Automatic reload| A
    E -->|Needs clarification| B
    F -->|Failed checks| B
    B -. Live status and explanation .-> A
```

One worker processes reports in order. **Recent reports** shows each job moving from **Waiting** to **Working**, then **Fixed** or **Not Fixed**. Reports remain available after reload. **Undo Last Fix** restores the previous version with a Git revert.

## How the AI agent works

1. **Analyze** — The worker starts Codex CLI in read-only mode with the marked screenshot, user note, pricing rules and relevant source code.
2. **Propose** — Codex returns structured edits, asks for clarification or explains why it found no defect. Edits are limited to six cart formulas and two checkout colors.
3. **Verify** — The backend validates the edits, reproduces the defect and tests a separate build. It publishes only if the affected checks pass and no new failures appear. Otherwise, the current version stays live.

## Tools and technologies

| Layer | Tools |
|---|---|
| Storefront and annotation | React, Vite, Tailwind CSS, html-to-image, Canvas |
| API and live updates | Node.js, Express, Server-Sent Events |
| Reports, queue and usage tracking | MongoDB, Mongoose |
| AI repair and patch validation | Codex CLI, Zod, Acorn |
| Testing and version control | Vitest, Playwright, Git |

## Run locally

Install Node.js 24, npm 11 and Git. Configure your Git author name and email, then start MongoDB on `127.0.0.1:27017`.

**1. Clone the repository and install dependencies**

```sh
git clone https://github.com/Shreya-Wani/AutoFix-AI.git
cd AutoFix-AI
npm ci
npx playwright install chromium
```

**2. Set up Codex for live repairs**

```sh
npm install -g @openai/codex
codex login
codex login status
```

To explore without AI calls, skip this step, copy [server/.env.example](server/.env.example) to `server/.env` and set `AUTOFIX_AGENT=off`.

**3. Start the application**

```sh
npm run dev
```

Open [the shopping cart](http://127.0.0.1:5173) and check [MongoDB connectivity](http://127.0.0.1:4100/api/health). Keep the Git working tree clean so verified repairs can commit locally. Use test data only. The app has no authentication and sends report evidence to Codex when enabled.

## Repair time and cost

In the [recorded runs](docs/evidence/phase8/README.md), three successful repairs using `gpt-6.3-astra` averaged **14.94 seconds** from submission to reload. The CLI used account capacity and did not report a per-fix price. The default limits are five launches per rolling hour and ten per rolling day.

[Setup and tests](docs/OPERATIONS.md) · [Decisions and limitations](docs/DECISIONS.md) · [AI log](docs/AI_LOG.md) · [Demo prompts](docs/demo/README.md)
