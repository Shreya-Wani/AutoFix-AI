# AutoFix-AI

Phase 2 establishes the local MERN application and an isolated Codex repair experiment.

## Local setup

Use Node.js 24, npm 11, Git and a running MongoDB instance. From the repository root run:

    npm ci
    npm run dev

Open http://127.0.0.1:5173. Vite proxies /api to Express on 127.0.0.1:4100. GET /api/health pings MongoDB. The default URI is mongodb://127.0.0.1:27017/autofix_ai. For a different URI copy server/.env.example to server/.env and edit it locally.

## Checks

- npm test runs offline Node tests for patch validation and process failures.
- npm run build compiles the React client.
- npm run probe invokes the signed-in Codex executable on PATH. Check codex login status first. This consumes account usage. Configure applicable spending limits before running.

## Phase 2 experiment

The server-side command uses a synthetic annotated cart image and a deliberately incorrect subtotal function. It passes the source inline to an ephemeral read-only Codex process in a temporary directory, with a 120-second timeout. The ID comes from the image. The backend checks the structured answer against one permitted multiplication expression and evaluates the candidate in memory on three cases. This narrow fixture is not a general code sandbox. No public agent endpoint is exposed.

Observed on Windows with Codex CLI 0.180.0-alpha.5.1 and model gpt-6.3-astra (CLI default). One run took 5.394 seconds and changed the sample result from 500 to 1500. Per-run cost was unavailable. This is a probe duration, not an estimate for a complete repair.

The current UI checks service health. The shopping cart, live reporting, queue, general repair pipeline, verified publishing and undo are future phases. See [AI log](docs/AI_LOG.md).
