import { spawnSync } from "node:child_process";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { usage, meteredRun } from "../server/usage.js";
import { repair } from "../server/repair/pipeline.js";
import { initialize, enqueue, Report, runOne } from "../server/queue.js";

test("shared rolling quotas survive competing callers, failures, retries and expiry", async (t) => {
  const uri =
    "mongodb://127.0.0.1:27017/autofix_usage_test_" +
    randomUUID().replaceAll("-", "");
  Object.assign(process.env, {
    AUTOFIX_USAGE_URI: uri,
    AUTOFIX_AGENT: "on",
    AUTOFIX_MAX_HOURLY_RUNS: "2",
    AUTOFIX_MAX_DAILY_RUNS: "3",
  });
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });
  t.after(async () => {
    try {
      await mongoose.connection.db.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });
  await initialize();
  const ledger = mongoose.connection.db.collection("codex_usage");
  assert.equal((await usage()).totalReserved, 0);
  let launches = 0;
  const launch = () => ++launches;
  const results = await Promise.allSettled(
    Array.from({ length: 12 }, (_, i) =>
      meteredRun(i % 2 ? "repair" : "probe", launch),
    ),
  );
  assert.equal(launches, 2);
  assert.equal(
    results.filter((r) => r.reason?.decision === "LIMIT_REACHED").length,
    10,
  );
  const snapshot = await usage();
  assert.equal(snapshot.hourly.remaining, 0);
  assert.ok(snapshot.hourly.availableAt instanceof Date);
  assert.equal(snapshot.daily.remaining, 1);
  // A fresh process must see the same limit. No executable lookup if a check regresses.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => key.toUpperCase() !== "PATH"),
  );
  const probe = spawnSync(process.execPath, ["server/probe.js"], {
    env: { ...env, PATH: "" },
    windowsHide: true,
    encoding: "utf8",
    timeout: 10000,
  });
  assert.equal(probe.status, 1);
  assert.match(probe.stderr, /hourly limit reached/);
  const input = {
    page: "Cart",
    description: "Quantity is missing from the subtotal.",
    screenshot: Buffer.from("fixture"),
  };
  const job = await enqueue(input);
  const noop = async () => {};
  await runOne(noop, (j, progress) =>
    repair(j, progress, { agent: () => meteredRun("repair", launch) }),
  );
  const blocked = await Report.findById(job.id);
  assert.equal(blocked.status, "Not Fixed");
  assert.match(blocked.message, /hourly limit reached.*Submit again/);
  assert.equal(blocked.agent.decision, "LIMIT_REACHED");
  assert.equal(blocked.commit, undefined);
  assert.equal(launches, 2);
  const age = async (hours) =>
    ledger.updateOne(
      { _id: "codex" },
      { $set: { "runs.$[].at": new Date(Date.now() - hours * 3600000) } },
    );
  await age(2);
  assert.equal((await usage()).hourly.remaining, 2);
  await assert.rejects(
    meteredRun("probe", () => {
      throw Error("Agent timeout");
    }),
    /timeout/,
  );
  await assert.rejects(meteredRun("repair", launch), /daily limit/);
  assert.equal((await usage()).daily.used, 3);
  await age(25);
  assert.equal((await usage()).daily.used, 0);
  await meteredRun("repair", launch);
  assert.equal(launches, 3);
  const saved = await ledger.findOne({ _id: "codex" });
  assert.equal(saved.total, 4);
  assert.equal(saved.runs.length, 1);
  assert.deepEqual(Object.keys(saved.runs[0]).sort(), ["at", "id", "kind"]);
});

test("unavailable ledger fails closed without exposing connection details", async () => {
  Object.assign(process.env, {
    AUTOFIX_AGENT: "on",
    AUTOFIX_MAX_HOURLY_RUNS: "2",
    AUTOFIX_MAX_DAILY_RUNS: "3",
    AUTOFIX_USAGE_URI: "invalid-private-uri",
  });
  let launched = false;
  await assert.rejects(
    meteredRun("repair", () => {
      launched = true;
    }),
    (e) => e.decision === "USAGE_UNAVAILABLE" && !e.message.includes("private"),
  );
  assert.equal(launched, false);
});
