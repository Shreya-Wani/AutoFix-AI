import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { validatePatch } from "../server/repair/policy.js";
import { failures } from "../server/release/verify.js";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
const filesAt = (hash) => {
  assert.match(hash, /^[a-f0-9]{40}$/);
  return Object.fromEntries(
    ["shop.css", "cart.js"].map((file) => [
      file,
      git("show", hash + ":client/shop/" + file),
    ]),
  );
};
for (const [name, status, decision] of [
  ["visual", "Fixed", "PROPOSE_FIX"],
  ["quantity", "Fixed", "PROPOSE_FIX"],
  ["unclear", "Not Fixed", "NEEDS_CLARIFICATION"],
  ["shipping", "Not Fixed", "PROPOSE_FIX"],
  ["shipping-2", "Fixed", "PROPOSE_FIX"],
])
  test(name + " evidence matches the checked-in history", async () => {
    const dir = new URL(
      "../docs/evidence/phase8/" + name + "/",
      import.meta.url,
    );
    const {
      report: r,
      base,
      head,
      serverMs,
      reloaded,
    } = JSON.parse(await readFile(new URL("metrics.json", dir)));
    assert.equal(r.status, status);
    assert.equal(r.agent.decision, decision);
    assert.ok(r.agent.model && r.agent.durationMs > 0);
    assert.equal(serverMs, Date.parse(r.completedAt) - Date.parse(r.createdAt));
    assert.equal(reloaded, status === "Fixed");
    for (const file of [
      "before.png",
      "marked.png",
      "report.png",
      "working.png",
      "after.png",
      "run.webm",
    ])
      assert.ok((await stat(new URL(file, dir))).size > 1000);
    if (status === "Not Fixed") assert.equal(head, base);
    if (name === "unclear") {
      assert.equal(r.description, "This looks wrong");
      assert.ok(!r.patch && !r.agent.reviewDecision);
      return;
    }
    const { candidate } = validatePatch(filesAt(base), {
      decision,
      rootCause: r.agent.rootCause,
      explanation: r.agent.explanation,
      edits: r.patch.edits.map(({ target, before, after }) => ({
        target,
        before,
        after,
      })),
    });
    if (status === "Fixed") {
      assert.equal(r.commit, head);
      assert.deepEqual(filesAt(head), candidate);
      assert.equal(git("rev-parse", head + "^").trim(), base);
      assert.equal(
        git("log", "-1", "--format=%s", head).trim(),
        "fix(autofix): " + r._id,
      );
      assert.ok(failures(r.verification.before).length > 0);
      assert.deepEqual(failures(r.verification.after), []);
    } else {
      assert.match(r.message, /failed the cart regression suite/);
      assert.deepEqual(r.agent.targets, ["shipping"]);
      assert.match(
        await readFile(new URL("replay.txt", dir), "utf8"),
        /expected 10 to be 11/,
      );
    }
  });
