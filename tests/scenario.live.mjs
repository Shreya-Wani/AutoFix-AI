// Run explicitly, only from a clean, committed evaluation baseline.
// The real application may commit a verified repair. No automatic pushes.
import { chromium } from "@playwright/test";
import { browserOptions } from "../server/release/verify.js";
import { spawn, execFileSync } from "node:child_process";
import { mkdir, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import assert from "node:assert/strict";
import mongoose from "mongoose";
const [name, note] = process.argv.slice(2);
assert.match(name, /^(visual|quantity|unclear|shipping|cap)(-\d+)?$/);
assert.ok(note);
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
assert.equal(git("status", "--porcelain"), "");
const base = git("rev-parse", "HEAD");
const dir = join("runtime", "phase8", name);
await mkdir("runtime/phase8", { recursive: true });
await mkdir(dir);
const db =
  "mongodb://127.0.0.1:27017/autofix_phase8_" +
  randomUUID().replaceAll("-", "");
const origin = "http://127.0.0.1:4177";
const child = spawn(process.execPath, ["server/index.js"], {
  env: {
    ...process.env,
    MONGODB_URI: db,
    PORT: "4177",
    AUTOFIX_AGENT: "on",
    AUTOFIX_REVIEW_VAGUE: "1",
  },
  stdio: ["ignore", "pipe", "inherit"],
  windowsHide: true,
});
let browser, context, video;
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("API startup timeout")), 40000);
    child.stdout.on("data", (buf) => {
      if (buf.toString().includes("API http")) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.once("exit", () => {
      clearTimeout(timer);
      reject(Error("API exited"));
    });
  });
  await mongoose.connect(db);
  browser = await chromium.launch(browserOptions());
  const size = { width: 1440, height: 900 };
  context = await browser.newContext({
    viewport: size,
    recordVideo: { dir, size },
  });
  const page = await context.newPage();
  video = page.video();
  const click = async (name) => {
    await page.getByRole("button", { name }).click();
    await pause(350);
  };
  const shot = async (file) =>
    page.screenshot({ path: join(dir, file + ".png") });
  const total = () => page.getByTestId("total").innerText();
  await page.goto(origin);
  await page.getByTestId("total").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await pause(1000);
  if (name.startsWith("quantity")) await click("Increase Wave");
  if (name.startsWith("shipping")) {
    await click("Remove Wave");
    await click("Remove Arc");
    await click("Continue shopping");
    await page
      .getByRole("article")
      .filter({ hasText: "Pod Speaker" })
      .getByRole("button")
      .click();
    await click("Cart 2");
  }
  if (name.startsWith("cap")) {
    await click("Remove Arc");
    await click("Remove Type");
    for (let i = 0; i < 3; i++) await click("Increase Wave");
  }
  if (/^(shipping|cap)/.test(name)) {
    await page.getByLabel("Promo code").fill("SAVE10");
    await click("Apply");
  }
  const before = await total();
  const oldVersion = await page
    .locator('meta[name="autofix-build"]')
    .getAttribute("content");
  const target = name.startsWith("visual")
    ? page.getByRole("button", { name: "Checkout" })
    : name.startsWith("unclear")
      ? page.getByRole("article", { name: "Arc Wireless Mouse" })
      : page.locator(".total");
  const rect = await target.boundingBox();
  const dims = await page
    .locator("#root")
    .evaluate((n) => [n.scrollWidth, n.scrollHeight]);
  await shot("before");
  await pause(850);
  await click("Report a bug");
  await click("Rectangle");
  const canvas = await page.locator("canvas").boundingBox();
  const x = (n) => canvas.x + (n * canvas.width) / dims[0];
  const y = (n) => canvas.y + (n * canvas.height) / dims[1];
  await page.mouse.move(x(rect.x - 6), y(rect.y - 4));
  await page.mouse.down();
  await page.mouse.move(
    x(rect.x + rect.width + 6),
    y(rect.y + rect.height + 4),
    { steps: 22 },
  );
  await page.mouse.up();
  await page
    .getByRole("textbox", { name: /What went wrong/ })
    .pressSequentially(note, { delay: 20 });
  await shot("report");
  await pause(900);
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/api/reports") && r.request().method() === "POST",
  );
  const start = Date.now();
  await click("Submit report");
  const { reportId } = await (await response).json();
  assert.ok(reportId);
  const reports = mongoose.connection.collection("bugreports");
  let report,
    working = false;
  while (Date.now() - start < 220000) {
    report = await reports.findOne(
      { _id: reportId },
      { projection: { screenshot: 0, owner: 0, leaseUntil: 0 } },
    );
    if (
      report.status === "Working" &&
      !working &&
      report.message.includes("Codex")
    ) {
      await pause(250);
      await shot("working");
      working = true;
    }
    if (["Fixed", "Not Fixed"].includes(report.status)) break;
    await pause(180);
  }
  const end = Date.now();
  if (report.status === "Fixed")
    await page.waitForFunction(
      (old) =>
        document.querySelector('meta[name="autofix-build"]').content !== old,
      oldVersion,
      { timeout: 10000 },
    );
  await page.getByTestId("total").waitFor();
  const after = await total();
  const observedMs = Date.now() - start;
  await pause(700);
  await shot("after");
  if (report.status === "Fixed") {
    await click("Details");
    await pause(500);
    await shot("result");
  }
  const screenshot = await page.request.get(
    origin + "/api/reports/" + reportId + "/screenshot",
  );
  await writeFile(join(dir, "marked.png"), await screenshot.body());
  const head = git("rev-parse", "HEAD");
  const metrics = {
    name,
    base,
    head,
    before,
    after,
    observedMs,
    pollMs: end - start,
    serverMs: report.completedAt - report.createdAt,
    reloaded:
      oldVersion !==
      (await page
        .locator('meta[name="autofix-build"]')
        .getAttribute("content")),
    report,
  };
  await writeFile(
    join(dir, "metrics.json"),
    JSON.stringify(metrics, null, 2) + "\n",
  );
  console.log(
    JSON.stringify({
      name,
      base,
      head,
      before,
      after,
      observedMs,
      status: report.status,
      agent: report.agent,
      message: report.message,
      verification: report.verification,
      edits: report.patch?.edits,
    }),
  );
  await pause(1800);
  assert.ok(report.agent.model);
  assert.equal(report.status === "Fixed" ? report.commit : base, head);
  assert.equal(metrics.reloaded, report.status === "Fixed");
} finally {
  await context?.close();
  await browser?.close();
  child.kill();
  await mongoose.disconnect();
  if (video) await rename(await video.path(), join(dir, "run.webm"));
}
