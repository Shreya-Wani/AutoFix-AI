# AutoFix AI

AutoFix AI is a local MERN shopping cart that turns annotated bug reports into tested code changes. Shoppers can follow a repair in real time and undo the latest fix.

**[Watch the narrated demo · 3:18](https://raw.githubusercontent.com/Shreya-Wani/AutoFix-AI/main/docs/demo/AutoFix-AI.mp4)** · [Video transcript and prompts](docs/demo/README.md) · [Live repair evidence](docs/evidence/phase8/README.md)

## The problem

A shopper adds a second pair of headphones. The item line doubles to ₹3,000, but the cart total stays at ₹3,200. The shopper can point to the mistake without knowing which calculation caused it. A developer still needs to reproduce the bug, find the faulty formula and check that the fix preserves discounts and shipping.

## The solution

The shopper clicks **Report a bug**, marks the incorrect total on a screenshot and types “I expected ₹4,700 after adding the second pair.” Codex proposes a change to the subtotal formula. The server verifies the change in a separate build before publishing it.

In the [recorded repair](https://github.com/Shreya-Wani/AutoFix-AI/commit/f3ef8cb), the subtotal began multiplying each price by its quantity. The page reloaded automatically, kept both pairs in the cart and displayed **₹4,700**.

## Architecture and repair flow

```mermaid
flowchart TD
    A[React captures the marked screenshot and note] --> B[Express validates the report]
    B --> C[(MongoDB queues reports in arrival order)]
    C --> D[Node.js worker requests a patch from Codex]
    D --> E{Allowed change proposed?}
    E -->|Yes| F[Reproduce the bug and test an isolated build]
    F --> G{Fix verified?}
    G -->|Yes| H[Commit locally and publish the build]
    H --> I[Notify the browser and reload the cart]
    E -->|No| J[Keep the current build and explain why]
    G -->|No| J
```

One worker processes reports in order. **Recent reports** shows each job moving from **Waiting** to **Working**, then **Fixed** or **Not Fixed**, with an explanation. If a new build arrives while someone is writing a report, the page waits until they submit or close the draft.

## Tech stack

| Layer | Tools and responsibilities |
|---|---|
| Frontend | React, Vite and Tailwind CSS power the storefront. `html-to-image` and Canvas handle capture and annotation. |
| Backend | Node.js and Express validate uploads, run the worker and stream progress through Server-Sent Events. |
| Storage | MongoDB and Mongoose store reports, screenshots, queue state and usage records. |
| AI repair | Codex CLI proposes structured edits. Zod checks the response format and Acorn parses proposed formulas. |
| Verification and undo | Vitest checks cart logic, Playwright checks the rendered page, and Git records and reverts fixes. |

## Run locally

Install **Node.js 24**, **npm 11** and **Git**. Configure your Git author name and email, then start MongoDB locally on port `27017`.

```sh
git clone https://github.com/Shreya-Wani/AutoFix-AI.git
cd AutoFix-AI
npm ci
```

The browser checks use Microsoft Edge on Windows. If Edge is unavailable, run `npx playwright install chromium`.

For live repairs, install Codex CLI if needed and sign in.

```sh
npm install -g @openai/codex
codex login
codex login status
```

To explore without AI calls, skip the CLI setup, copy [server/.env.example](server/.env.example) to `server/.env` and set `AUTOFIX_AGENT=off`.

```sh
npm run dev
```

Open [the shopping cart](http://127.0.0.1:5173). Check [API health](http://127.0.0.1:4100/api/health) to confirm MongoDB is connected. Use one server per clean checkout. Repairs create local commits and never push automatically.

### Reproduce the quantity bug

The main branch already contains the fix. To try the complete loop, follow the [isolated demo instructions](docs/OPERATIONS.md#reproduce-the-quantity-bug). **Undo Last Fix** creates a revert commit when the queue is idle and the repair is still the latest commit.

## Results and limits

- **Live evaluation** — Five reports produced three verified repairs, one clarification and one rejected patch. The rejected shipping fix missed a rounding error. A second report with the failing example led to a verified repair.
- **Model and timing** — Codex CLI reported `gpt-6.3-astra`. The three successful repairs averaged **14.94 seconds** from submission to the observed reload.
- **Cost** — The CLI did not expose a per-repair price. Live calls use account capacity. The default [usage limits](http://127.0.0.1:4100/api/usage) allow five launches per rolling hour and ten per rolling day. Set monetary limits separately on your account.
- **Scope** — Repairs cover six cart calculations and two checkout colors. A pricing change must pass the entire cart suite, so a second pricing bug can block publication.
- **Privacy** — This local demo has no authentication. Use test data only. Codex can receive the marked screenshot, note and selected storefront code.

## Tests and documentation

Run `npm test` for backend and cart tests, `npm run build` for the production build and `npm run test:e2e` for browser tests.

[Full verification guide](docs/OPERATIONS.md#verification) · [Decisions and limitations](docs/DECISIONS.md) · [AI log](docs/AI_LOG.md) · [Sanitized chat](docs/CHAT.md) · [Submission checklist](docs/SUBMISSION.md)
