import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, writeFile, cp, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join, resolve } from "node:path";
import express from "express";
import mongoose from "mongoose";
import { chromium } from "@playwright/test";
import { browserOptions } from "../server/release/verify.js";
import { releases } from "../server/release/service.js";
import {
  Report,
  outstanding,
  runOne,
  initialize,
  enqueue,
  mountUndo,
  recoverReleases,
} from "../server/queue.js";
import { setVersionProvider, publish, subscribe } from "../server/events.js";
import reports from "../server/reports.js";
import { repair } from "../server/repair/pipeline.js";

test(
  "reject regressions, publish an isolated fix, reload and undo via Git",
  { timeout: 300000 },
  async (t) => {
    const parent = resolve("runtime");
    await mkdir(parent, { recursive: true });
    const repo = await mkdtemp(join(parent, "release-test-"));
    t.after(async () => {
      await rm(repo, { recursive: true, force: true, maxRetries: 4 });
    });
    const git = async (...args) =>
      (
        await promisify(execFile)("git", args, { cwd: repo, windowsHide: true })
      ).stdout.trim();
    await cp("client", join(repo, "client"), {
      recursive: true,
      filter: (path) =>
        !/(^|[\\/])(dist|node_modules|\.env.*)([\\/]|$)/.test(path),
    });
    await cp("tests/cart.test.js", join(repo, "tests/cart.test.js"));
    await writeFile(join(repo, ".gitignore"), "runtime/\n");
    const root = join(repo, "client/shop"),
      cart = join(root, "cart.js");
    const good = await readFile(cart, "utf8");
    const bad = good.replace("item.price * item.quantity", "item.price");
    assert.notEqual(good, bad);
    await writeFile(cart, bad);
    await git("init", "-b", "main");
    await git("config", "user.email", "fixture@example.invalid");
    await git("config", "user.name", "AutoFix integration");
    await git("add", ".");
    await git("commit", "-m", "Fixture with missing quantity");
    const base = await git("rev-parse", "HEAD");
    await mongoose.connect(
      "mongodb://127.0.0.1:27017/autofix_release_" +
        randomUUID().replaceAll("-", ""),
    );
    t.after(async () => {
      await Report.deleteMany({});
      await mongoose.connection
        .collection("counters")
        .deleteOne({ _id: "reports" });
      await mongoose.disconnect();
    });
    await initialize();
    const app = express(),
      release = releases(repo);
    await release.init(app);
    setVersionProvider(() => release.version);
    app.use("/api/reports", reports);
    app.get("/api/events", subscribe);
    mountUndo(app, release, publish);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    const browser = await chromium.launch(browserOptions());
    t.after(async () => {
      await browser.close();
      server.closeAllConnections();
      server.close();
    });
    const page = await browser.newPage();
    page.setDefaultTimeout(12000);
    await page.goto(origin);
    await page
      .getByRole("button", { name: "Increase Wave Headphones" })
      .click();
    const total = () => page.getByTestId("total").innerText();
    assert.equal(await total(), "₹3,200");
    const start = release.version;
    let journal;
    async function submit(after) {
      let job;
      if (!after) {
        await page.getByRole("button", { name: "Report a bug" }).click();
        await page.getByRole("button", { name: "Rectangle" }).click();
        const box = await page.locator("canvas").boundingBox();
        await page.mouse.move(
          box.x + box.width * 0.7,
          box.y + box.height * 0.55,
        );
        await page.mouse.down();
        await page.mouse.move(
          box.x + box.width * 0.96,
          box.y + box.height * 0.74,
        );
        await page.mouse.up();
        await page
          .getByRole("textbox", { name: /What went wrong/ })
          .fill(
            "The two headphones cost 1500 each but the subtotal still counts just one. It should be 4700 instead of 3200.",
          );
        await page.getByRole("button", { name: "Submit report" }).click();
        await page.getByText("Report saved", { exact: true }).waitFor();
        job = await Report.findOne({ status: "Waiting" });
      } else
        job = await enqueue({
          description: "The subtotal ignores quantity.",
          page: "Cart",
          screenshot: await readFile("server/fixtures/cart.png"),
        });
      const agent = async () => ({
        model: "test-double",
        raw: {
          decision: "PROPOSE_FIX",
          rootCause: "quantity",
          explanation: "include quantity",
          edits: [
            {
              target: "subtotal",
              before: "total + item.price",
              after: after ?? "total + item.price * item.quantity",
            },
          ],
        },
      });
      await release.exclusive(() =>
        runOne(
          publish,
          (j, progress) =>
            repair(j, progress, {
              root,
              agent:
                !after && process.env.AUTOFIX_LIVE_RELEASE === "1"
                  ? undefined
                  : agent,
            }),
          release,
        ),
      );
      const result = await Report.findById(job.id);
      console.log(result.status, result.message);
      return result;
    }
    const rejected = await submit("total + item.price * item.quantity + 1");
    assert.match(rejected.message, /regression suite/);
    assert.equal(release.version, start);
    assert.equal(await git("rev-parse", "HEAD"), base);
    const apply = release.apply;
    release.apply = (job, result, progress, prepare) =>
      apply(job, result, progress, async (record) => {
        journal = record;
        await prepare(record);
      });
    // An unavailable event stream must not prevent publication or undo reloads.
    const offlineStream = await browser.newPage();
    await offlineStream.route("**/api/events", (route) => route.abort());
    await offlineStream.goto(origin);
    const draft = await browser.newPage();
    await draft.goto(origin);
    await draft.getByRole("button", { name: "Report a bug" }).click();
    const note = draft.getByRole("textbox", { name: /What went wrong/ });
    await note.fill("Keep this note");
    const fixed = await submit();
    console.log(fixed.agent.model, fixed.agent.durationMs);
    assert.equal(fixed.status, "Fixed");
    await page.waitForFunction(
      (old) =>
        document.querySelector('meta[name="autofix-build"]').content !== old,
      start,
    );
    await offlineStream.waitForFunction(
      (expected) =>
        document.querySelector('meta[name="autofix-build"]').content ===
        expected,
      release.version,
      { timeout: 18000 },
    );
    await draft.getByText(/Update ready/).waitFor();
    assert.equal(await note.inputValue(), "Keep this note");
    await Promise.all([
      draft.waitForEvent("load"),
      draft.getByRole("button", { name: "Cancel" }).click(),
    ]);
    assert.equal(
      await draft.locator('meta[name="autofix-build"]').getAttribute("content"),
      release.version,
    );
    await draft.close();
    await Report.updateOne(
      { _id: fixed.id },
      { $set: { status: "Working", pending: journal }, $unset: { commit: 1 } },
    );
    await recoverReleases(release);
    assert.equal((await Report.findById(fixed.id)).commit, fixed.commit);
    assert.equal(await total(), "₹4,700");
    assert.equal(await git("rev-parse", "HEAD"), fixed.commit);
    assert.equal(
      await git("diff", "--name-only", "HEAD^", "HEAD"),
      "client/shop/cart.js",
    );
    assert.notEqual(start, release.version);
    await page.getByText("Verified fix published", { exact: true }).waitFor();
    const button = page.getByRole("button", { name: "Undo Last Fix" });
    await button.waitFor();
    await writeFile(join(repo, "unrelated.txt"), "keep");
    const headers = { "X-AutoFix": "undo", "X-Fix-Commit": fixed.commit };
    assert.equal(
      (await fetch(origin + "/api/fixes/undo", { method: "POST", headers }))
        .status,
      409,
    );
    assert.equal(await readFile(join(repo, "unrelated.txt"), "utf8"), "keep");
    await rm(join(repo, "unrelated.txt"));
    page.once("dialog", (dialog) => dialog.accept());
    await Promise.all([
      page.waitForEvent("load", { timeout: 30000 }),
      button.click(),
    ]);
    assert.equal(await total(), "₹3,200");
    await page.getByText("Last fix reverted", { exact: true }).waitFor();
    await offlineStream.waitForFunction(
      (expected) =>
        document.querySelector('meta[name="autofix-build"]').content ===
        expected,
      release.version,
      { timeout: 18000 },
    );
    await offlineStream.close();
    const reverted = await Report.findById(fixed.id);
    assert.equal(reverted.status, "Reverted");
    assert.equal(await git("rev-parse", "HEAD"), reverted.revertCommit);
    assert.equal(await git("diff", base, "HEAD"), "");
    assert.equal(await git("status", "--porcelain"), "");
    assert.equal(
      (await fetch(origin + "/api/fixes/undo", { method: "POST", headers }))
        .status,
      409,
    );
    // Replay real proposals against independent defects in both orders.
    const noop = async () => {};
    const evidence = async (name) =>
      JSON.parse(
        await readFile(
          "docs/evidence/phase8/" + name + "/metrics.json",
          "utf8",
        ),
      );
    const css = join(root, "shop.css");
    const cleanCss = await readFile(css, "utf8");
    const visual = await evidence("visual");
    const brokenCss = cleanCss.replace(
      /(\.primary\s*\{[^}]*?color: )white;/,
      "$1" + visual.report.patch.edits[0].before + ";",
    );
    assert.notEqual(brokenCss, cleanCss);
    async function fixture(js, style) {
      await writeFile(cart, js);
      await writeFile(css, style);
      await git("commit", "-am", "Plant independent defects");
      const service = releases(repo);
      await service.init(express());
      return service;
    }
    async function replay(service, name) {
      const { report } = await evidence(name);
      const raw = {
        decision: "PROPOSE_FIX",
        rootCause: report.agent.rootCause,
        explanation: report.agent.explanation,
        edits: report.patch.edits.map(({ target, before, after }) => ({
          target,
          before,
          after,
        })),
      };
      const candidate = await repair(
        {
          ...report,
          screenshot: await readFile(
            "docs/evidence/phase8/" + name + "/marked.png",
          ),
        },
        noop,
        {
          root,
          agent: async () => ({ model: "replay", raw }),
        },
      );
      assert.ok(candidate.patch, candidate.message);
      return service.apply({ id: randomUUID() }, candidate, noop, noop);
    }
    for (const order of [
      ["visual", "quantity"],
      ["quantity", "visual"],
    ]) {
      const service = await fixture(bad, brokenCss);
      const first = await replay(service, order[0]);
      assert.ok(first.verification.remaining.length);
      assert.match(
        outstanding(first.verification),
        order[0] === "visual"
          ? /total after increasing quantity.*discount cap/
          : /checkout text contrast/,
      );
      assert.equal(
        first.verification.remaining.includes("contrast"),
        order[0] === "quantity",
      );
      const second = await replay(service, order[1]);
      assert.deepEqual(second.verification.remaining, []);
      assert.deepEqual(second.verification.remainingTests, []);
    }
    const missing = await fixture(bad, cleanCss);
    await git("rm", "tests/cart.test.js");
    await git("commit", "-m", "Simulate missing test file");
    const unverifiedHead = await git("rev-parse", "HEAD");
    await assert.rejects(
      replay(missing, "quantity"),
      /Could not complete the cart tests/,
    );
    assert.equal(await git("rev-parse", "HEAD"), unverifiedHead);
    await git("revert", "--no-edit", unverifiedHead);
    const shipping = await evidence("shipping-2");
    let broken = good;
    for (const edit of shipping.report.patch.edits)
      broken = broken.replace(edit.after, edit.before);
    const service = await fixture(broken, cleanCss);
    await assert.rejects(
      replay(service, "shipping"),
      /regression suite.*discount 105 applied=true/,
    );
    assert.deepEqual(
      (await replay(service, "shipping-2")).verification.remaining,
      [],
    );
  },
);
