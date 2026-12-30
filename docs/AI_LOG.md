# AI interaction log

| Prompt (summary) | Recommendation | Decision | Reason | Check |
|---|---|---|---|---|
| Analyze all four internship pages and plan MERN | Shopping cart with a Node-launched Codex agent | Adopted for planning | Quantity errors are reproducible | Compared with all four required scenarios |
| Use proper AI terminology and phase the work | Single-agent automated program repair with independent verification | Adopted | Separate generated edits from acceptance | Mapped responsibilities to the assignment |
| Initialize Git and verify Phase 2 | Inspect before initializing | Adopted | Preserve existing history | Empty local folder and no fetched remote branches. Sandbox blocked Git writes and npm DNS. Retried with permission and confirmed registry access and running MongoDB service. |
| Verify the real CLI from Node | Use a synthetic annotated cart and strict output schema | Adopted for feasibility only | Keeps general code execution out of the experiment | Codex returned image ID 8174 and item.price * item.quantity in 5394 ms. Checked empty, single and mixed carts. |
| Check failure handling | Exercise timeouts and nonzero exits | Changed numeric exit fallback to a string | First test exposed a TypeError when stderr was empty | All four offline tests passed on rerun. |
| Verify MERN services | Run local services outside the network sandbox | Adopted | Sandboxed Node could not reach MongoDB | Express returned HTTP 200 with a successful database ping. |
