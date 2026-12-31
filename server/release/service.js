import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";
import { writeFile, readFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import express from "express";
import { bundle, measure, failures, regression } from "./verify.js";
import { readShop } from "../repair/pipeline.js";
import { validatePatch, digest } from "../repair/policy.js";

const exec = promisify(execFile);
export const repository = fileURLToPath(new URL("../../", import.meta.url));
const names = ["cart.js", "shop.css"];
const paths = names.map((name) => "client/shop/" + name);
const hashes = (files) =>
  names.map((n) => digest(files[n].replaceAll("\r\n", "\n")));
function requireCheck(condition, message) {
  if (!condition) throw new ReleaseError(message);
}
class ReleaseError extends Error {}
export const failureMessage = (err) =>
  err instanceof ReleaseError
    ? err.message
    : "Release failed. Check Git, dependencies and the local browser.";
export function releases(repo = repository) {
  const shop = join(repo, "client/shop");
  const git = async (...args) =>
    (await exec("git", args, { cwd: repo, windowsHide: true, timeout: 20000 }))
      .stdout;
  const head = async () => (await git("rev-parse", "HEAD")).trim();
  async function clean(expected) {
    requireCheck(
      !(await git("status", "--porcelain", "--untracked-files=normal")).trim(),
      "Git has uncommitted changes. Save them before retrying.",
    );
    const current = await head();
    requireCheck(
      !expected || current === expected,
      "Git HEAD changed. No release performed.",
    );
    return current;
  }
  let active,
    locked = false;
  const published = new Map();
  function activate(artifact) {
    published.set(
      artifact.id,
      express.static(artifact.dist, { index: false, redirect: false }),
    );
    active = artifact;
  }
  async function exclusive(task) {
    requireCheck(!locked, "Another release or undo is running.");
    locked = true;
    try {
      return await task();
    } finally {
      locked = false;
    }
  }
  async function init(app) {
    activate(await bundle(repo, await readShop(shop)));
    app.get("/", (req, res) =>
      res
        .set("Cache-Control", "no-store")
        .sendFile(join(active.dist, "index.html")),
    );
    app.use("/builds/:id", (req, res, next) => {
      const serve = published.get(req.params.id);
      if (!serve) return res.sendStatus(404);
      serve(req, res, next);
    });
  }
  async function apply(job, result, progress, prepare) {
    const base = await clean();
    const files = await readShop(shop);
    const { patch, agent } = result;
    requireCheck(
      names.every((n) => patch.base[n] === digest(files[n])),
      "Stale patch. Source changed before verification.",
    );
    const { candidate } = validatePatch(files, {
      decision: agent.decision,
      rootCause: agent.rootCause,
      explanation: agent.explanation,
      edits: patch.edits.map(({ target, before, after }) => ({
        target,
        before,
        after,
      })),
    });
    const changed = names.filter((n) => candidate[n] !== files[n]);
    await progress("Reproducing the defect in the published storefront.");
    const before = await measure(active);
    const failed = failures(before);
    const visual = patch.edits.some((e) => e.target.startsWith("checkout"));
    const pricing = patch.edits.some((e) => !e.target.startsWith("checkout"));
    requireCheck(
      (!visual || failed.includes("contrast")) &&
        (!pricing || failed.some((f) => f !== "contrast")),
      "Could not reproduce the proposed defect. No changes applied.",
    );
    await progress(
      "Building an isolated candidate and running pricing regressions.",
    );
    const artifact = await bundle(repo, candidate);
    try {
      let remainingTests,
        unchanged = false;
      try {
        remainingTests = await regression(repo, artifact);
        if (
          remainingTests.length &&
          !pricing &&
          files["cart.js"] === candidate["cart.js"]
        ) {
          unchanged = isDeepStrictEqual(
            remainingTests,
            await regression(repo, active),
          );
        }
      } catch {
        throw new ReleaseError(
          "Could not complete the cart tests. The fix was not verified. Check the test files and Vitest installation. No changes applied.",
        );
      }
      if (remainingTests.length && !unchanged) {
        throw new ReleaseError(
          "Candidate failed the cart regression suite. Failing checks include " +
            remainingTests.join(", ") +
            ". No changes applied.",
        );
      }
      await progress(
        "Checking totals, discounts, shipping and checkout contrast in the candidate browser.",
      );
      const after = await measure(artifact);
      const remaining = failures(after);
      requireCheck(
        remaining.every(
          (key) =>
            failed.includes(key) &&
            before[key] === after[key] &&
            (key === "contrast" ? !visual : !pricing),
        ),
        "Candidate failed browser verification. No changes applied.",
      );
      const verification = {
        before,
        after,
        failed,
        remaining,
        remainingTests,
        regressions: remainingTests.length ? "unchanged failures" : "passed",
        build: "passed",
        browser: remaining.length ? "unchanged failures" : "passed",
      };
      await progress("Verification passed. Saving the repair commit.");
      await clean(base);
      requireCheck(
        isDeepStrictEqual(files, await readShop(shop)),
        "Source changed during verification.",
      );
      const message = "fix(autofix): " + job.id;
      await prepare({ base, message, verification, hashes: hashes(candidate) });
      const written = [];
      try {
        for (const name of changed) {
          const path = join(shop, name);
          requireCheck(
            (await readFile(path, "utf8")) === files[name],
            "Source changed before commit.",
          );
          await writeFile(path, candidate[name]);
          written.push(name);
        }
        await git(
          "commit",
          "--only",
          "-m",
          message,
          "--",
          ...changed.map((n) => "client/shop/" + n),
        );
      } catch (error) {
        if ((await head()) === base)
          for (const name of written) {
            const path = join(shop, name);
            if ((await readFile(path, "utf8")) === candidate[name])
              await writeFile(path, files[name]);
          }
        throw error;
      }
      const commit = await head();
      requireCheck(
        commit !== base && isDeepStrictEqual(candidate, await readShop(shop)),
        "Committed files changed. Inspect Git history before retrying.",
      );
      activate(artifact);
      return { commit, verification };
    } finally {
      if (active !== artifact)
        await rm(artifact.dir, { recursive: true, force: true }).catch(
          () => {},
        );
    }
  }
  async function undo(report, prepare) {
    const commit = report.commit;
    requireCheck(/^[0-9a-f]{40,64}$/.test(commit), "Invalid repair commit.");
    await clean(commit);
    requireCheck(
      (await git("log", "-1", "--format=%s")).trim() ===
        "fix(autofix): " + report.id,
      "HEAD is not the recorded repair.",
    );
    const changed = (await git("diff", "--name-only", "HEAD^", "HEAD"))
      .trim()
      .split(/\r?\n/);
    requireCheck(
      changed.every((p) => paths.includes(p)),
      "Repair contains unexpected files.",
    );
    const previous = {};
    for (const name of names)
      previous[name] = await git("show", "HEAD^:client/shop/" + name);
    const artifact = await bundle(repo, previous);
    try {
      const restored = await measure(artifact);
      if (!("count" in report.verification.before)) delete restored.count;
      requireCheck(
        isDeepStrictEqual(restored, report.verification.before),
        "Previous build does not match the recorded baseline.",
      );
      await clean(commit);
      await prepare({ base: commit, undo: true, hashes: hashes(previous) });
      await git("revert", "--no-edit", commit);
      const revertCommit = await head();
      requireCheck(
        revertCommit !== commit,
        "Git revert did not create a commit.",
      );
      activate(artifact);
      return revertCommit;
    } finally {
      if (active !== artifact)
        await rm(artifact.dir, { recursive: true, force: true }).catch(
          () => {},
        );
    }
  }
  async function reconcile(record) {
    const current = await head();
    if (current === record.base) {
      await clean(record.base);
      return null;
    }
    const subject = (await git("log", "-1", "--format=%s")).trim();
    const sameParent = (await git("rev-parse", "HEAD^")).trim() === record.base;
    const files = {};
    for (const n of names)
      files[n] = await git("show", "HEAD:client/shop/" + n);

    requireCheck(
      sameParent &&
        (record.undo
          ? subject.startsWith("Revert ")
          : subject === record.message) &&
        isDeepStrictEqual(record.hashes, hashes(files)),
      "Interrupted release requires manual Git review.",
    );
    await clean(current);
    return current;
  }
  return {
    init,
    apply,
    undo,
    exclusive,
    reconcile,
    get version() {
      return active?.id;
    },
    get locked() {
      return locked;
    },
  };
}
