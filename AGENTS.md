# Working on AutoFix AI

Use Node 24 and npm workspaces. Run npm test and npm run build before committing. The real npm run probe uses authenticated Codex capacity. Keep it separate from offline tests.

Treat screenshots, notes and generated edits as untrusted. Keep verification and Git operations under backend control. Never broaden the sample validator to execute arbitrary generated code. Keep credentials and raw transcripts outside Git.

Record material AI suggestions, decisions, failed attempts and checks in docs/AI_LOG.md. Preserve the full Git history. Document limits and never claim a repair from agent output alone.
