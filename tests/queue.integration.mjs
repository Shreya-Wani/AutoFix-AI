import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { fork } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import {
  initialize,
  enqueue,
  Report,
  runOne,
  snapshot,
} from "../server/queue.js";

const uri =
  "mongodb://127.0.0.1:27017/autofix_test_" + randomUUID().replaceAll("-", "");
const input = (description) => ({
  page: "Cart",
  description,
  screenshot: Buffer.from("fixture"),
});
const noop = async () => {};
test(
  "FIFO, competing claims, worker crash and bounded recovery",
  { timeout: 40000 },
  async (t) => {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });
    t.after(async () => {
      try {
        await Report.deleteMany({});
        await mongoose.connection
          .collection("counters")
          .deleteOne({ _id: "reports" });
      } finally {
        await mongoose.disconnect();
      }
    });
    await Report.create(input("legacy"));
    await initialize();
    const [one, two] = await Promise.all([
      enqueue(input("one")),
      enqueue(input("two")),
    ]);
    assert.deepEqual(
      (await snapshot()).map((r) => [r.description, r.position]),
      [
        ["two", 3],
        ["one", 2],
        ["legacy", 1],
      ],
    );
    const processed = [];
    let unblock;
    const block = new Promise((r) => (unblock = r));
    const claim = () =>
      runOne(noop, async (job) => {
        processed.push(job.description);
        await block;
        return "Checked";
      });
    const jobs = [claim(), claim()];
    await Promise.race(jobs);
    unblock();
    await Promise.all(jobs);
    assert.deepEqual(processed, ["legacy"]);
    const child = fork(new URL("./interrupt.mjs", import.meta.url), [uri]);
    t.after(() => {
      if (child.exitCode === null && !child.killed) child.kill();
    });
    const [id] = await once(child, "message", {
      signal: AbortSignal.timeout(8000),
    });
    const exited = once(child, "exit");
    child.kill();
    await exited;
    assert.equal(id, one.id);
    assert.equal(await runOne(noop), false, "unexpired claim stays protected");
    // Let the real lease expire without modifying the stored timestamps.
    await new Promise((resolve) => setTimeout(resolve, 15500));
    await runOne(noop, async (job) => {
      processed.push(job.description);
      throw Error("test failure");
    });
    const recovered = await Report.findById(one.id);
    assert.deepEqual(
      recovered.events.map((e) => e.status),
      ["Waiting", "Working", "Waiting", "Working", "Not Fixed"],
    );
    assert.equal(recovered.attempts, 2);
    assert.match(recovered.message, /failed/);
    await runOne(noop, async (job) => {
      processed.push(job.description);
      return "Skipped";
    });
    assert.deepEqual(processed, ["legacy", "one", "two"]);
    assert.equal((await Report.findById(two.id)).status, "Not Fixed");
    const stale = await enqueue(input("twice"));
    await Report.updateOne(
      { _id: stale.id },
      {
        status: "Working",
        owner: "lost",
        attempts: 2,
        leaseUntil: new Date(0),
      },
    );
    await runOne(noop);
    assert.match((await Report.findById(stale.id)).message, /twice/);
    assert.equal(await Report.countDocuments({ status: "Working" }), 0);
    await Report.updateOne({ _id: one.id }, { status: "Fixed", commit: "old" });
    await Report.updateOne(
      { _id: two.id },
      { status: "Reverted", commit: "new", revertCommit: "undo" },
    );
    const queued = await enqueue(input("still waiting"));
    await Report.insertMany(
      Array.from({ length: 31 }, (_, i) => ({
        ...input("recent " + i),
        status: "Not Fixed",
        sequence: queued.sequence + 1 + i,
      })),
    );
    const recent = await snapshot();
    assert.equal(recent.length, 32);
    assert.equal(recent.find((row) => row.commit)?.revertCommit, "undo");
    assert.equal(recent.find((row) => row._id === queued.id).position, 1);
    assert.ok(recent.every((row) => !("screenshot" in row || "patch" in row)));
  },
);
