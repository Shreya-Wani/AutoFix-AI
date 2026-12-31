import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { failureMessage } from "./release/service.js";
import sharp from "sharp";
import { repair } from "./repair/pipeline.js";

const schema = new mongoose.Schema(
  {
    _id: { type: String, default: () => "BUG-" + randomUUID() },
    description: { type: String, required: true, maxLength: 1000 },
    page: { type: String, enum: ["Cart", "Shop"], required: true },
    screenshot: { type: Buffer, required: true, select: false },
    status: {
      type: String,
      enum: ["Waiting", "Working", "Not Fixed", "Fixed", "Reverted"],
      default: "Waiting",
    },
    sequence: Number,
    commit: String,
    revertCommit: String,
    verification: mongoose.Schema.Types.Mixed,
    pending: { type: mongoose.Schema.Types.Mixed, select: false },
    agent: {
      decision: String,
      reviewDecision: String,
      model: String,
      durationMs: Number,
      rootCause: String,
      explanation: String,
      targets: { type: [String], default: undefined },
    },
    patch: { type: mongoose.Schema.Types.Mixed, select: false },
    attempts: { type: Number, default: 0 },
    owner: String,
    leaseUntil: Date,
    message: { type: String, default: "Queued for review." },
    completedAt: Date,
    events: [{ _id: false, status: String, message: String, at: Date }],
  },
  { timestamps: true },
);
schema.index({ createdAt: -1 });
schema.index({ sequence: 1 }, { unique: true, sparse: true });
schema.index({ status: 1, sequence: 1 });
// The database rejects a second active claim even if two workers race.
schema.index(
  { status: 1 },
  { unique: true, partialFilterExpression: { status: "Working" } },
);
export const Report = mongoose.model("BugReport", schema);
const event = (status, message) => ({ status, message, at: new Date() });
const nextSequence = async () => {
  const counter = await mongoose.connection
    .collection("counters")
    .findOneAndUpdate(
      { _id: "reports" },
      { $inc: { value: 1 } },
      { upsert: true, returnDocument: "after", includeResultMetadata: false },
    );
  return counter.value;
};
export async function initialize() {
  await Report.init();
  const legacy = Report.find({ sequence: { $exists: false } })
    .sort({ createdAt: 1, _id: 1 })
    .select("_id")
    .cursor();
  for await (const row of legacy) {
    await Report.updateOne(
      { _id: row.id, sequence: { $exists: false } },
      {
        $set: { sequence: await nextSequence(), message: "Queued for review." },
        $push: { events: event("Waiting", "Imported from report history.") },
      },
    );
  }
}
// Serialize admission through the single local API so a later insert cannot overtake an earlier one.
let tail = Promise.resolve();
export function enqueue(data) {
  const job = tail.then(async () =>
    Report.create({
      ...data,
      sequence: await nextSequence(),
      events: [event("Waiting", "Queued for review.")],
    }),
  );
  tail = job.catch(() => {});
  return job;
}
const historySize = 30;
const releaseStates = ["Fixed", "Reverted"];
const publicReports = (filter) =>
  Report.find(filter)
    .sort({ sequence: -1 })
    .select("-owner -leaseUntil -screenshot -patch -pending")
    .lean();

export async function snapshot() {
  const rows = await publicReports({}).limit(historySize);
  if (rows.length === historySize) {
    const sequence = { $lt: rows.at(-1).sequence };
    const older = await publicReports({
      sequence,
      status: { $in: ["Waiting", "Working"] },
    });
    // A revert supersedes every older fix, even after it leaves recent history.
    if (!rows.some((row) => releaseStates.includes(row.status))) {
      const [last] = await publicReports({
        sequence,
        status: { $in: releaseStates },
      }).limit(1);
      if (last) older.push(last);
    }
    rows.push(...older.sort((a, b) => b.sequence - a.sequence));
  }
  let position = 0;
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    row.reportId = row._id;
    if (row.status === "Waiting") row.position = ++position;
  }
  return rows;
}
export async function inspect(job, progress) {
  if (!job.description?.trim() || !job.screenshot?.length)
    return "Missing report evidence.";
  await sharp(Buffer.from(job.screenshot), {
    limitInputPixels: 6000000,
  }).stats();
  if (process.env.AUTOFIX_AGENT === "off")
    return "Screenshot checked. Repair agent disabled. No code changed.";
  return repair(job, progress);
}
const leaseMs = 15000;
const browserLabels = {
  initial: "starting cart total",
  multiple: "total after increasing quantity",
  coupon: "total after applying SAVE10",
  boundary: "shipping after discount",
  threshold: "free shipping threshold",
  cap: "discount cap",
  single: "single-item total",
  count: "cart item count",
  contrast: "checkout text contrast",
};
export function outstanding(checks) {
  const labels = [
    ...(checks?.remaining ?? []).map(
      (key) => browserLabels[key] ?? "other browser check",
    ),
    ...(checks?.remainingTests ?? []),
  ];
  return labels.length
    ? " Still failing independently — " + labels.join(", ") + "."
    : "";
}
export async function runOne(publish, processJob = inspect, release) {
  const expired = { status: "Working", leaseUntil: { $lte: new Date() } };
  const abandoned = await Report.findOne(expired).select("attempts owner");
  if (abandoned) {
    const retry = abandoned.attempts < 2;
    const status = retry ? "Waiting" : "Not Fixed";
    const message = retry
      ? "Worker interrupted. Retrying in original order."
      : "Worker interrupted twice. No repair verified.";
    const result = await Report.updateOne(
      { ...expired, _id: abandoned.id, owner: abandoned.owner },
      {
        $set: { status, message, ...(!retry && { completedAt: new Date() }) },
        $unset: { owner: 1, leaseUntil: 1, pending: 1 },
        $push: { events: event(status, message) },
      },
    );
    if (result.modifiedCount) await publish();
  }
  if (await Report.exists({ status: "Working" })) return false;
  const owner = randomUUID();
  const message = "Checking the stored screenshot and description.";
  let job;
  try {
    job = await Report.findOneAndUpdate(
      { status: "Waiting" },
      {
        $set: {
          status: "Working",
          message,
          owner,
          leaseUntil: new Date(Date.now() + leaseMs),
        },
        $inc: { attempts: 1 },
        $push: { events: event("Working", message) },
      },
      { sort: { sequence: 1 }, returnDocument: "after" },
    ).select("+screenshot");
  } catch (err) {
    if (err.code === 11000) return false;
    throw err;
  }
  if (!job) return false;
  const claim = { _id: job.id, status: "Working", owner };
  const heartbeat = setInterval(
    () =>
      Report.updateOne(claim, {
        $set: { leaseUntil: new Date(Date.now() + leaseMs) },
      }).catch(() => console.warn("Lease renewal failed")),
    leaseMs / 3,
  );
  try {
    await publish();
    let reason, agent, patch, commit, verification;
    try {
      const progress = async (message) => {
        const update = await Report.updateOne(claim, {
          $set: { message },
          $push: { events: event("Working", message) },
        });
        if (!update.matchedCount) throw Error("Lost job ownership");
        await publish();
      };
      const result = await processJob(job, progress);
      if (typeof result === "string") reason = result;
      else ({ message: reason, agent, patch } = result);
      if (release && patch) {
        try {
          const saved = await release.apply(
            job,
            result,
            progress,
            async (pending) => {
              const write = await Report.updateOne(claim, {
                $set: { pending, patch, agent },
              });
              if (!write.matchedCount) throw Error("Claim expired");
            },
          );
          ({ commit, verification } = saved);
          reason =
            "Verified in the browser and published." +
            outstanding(verification);
        } catch (error) {
          reason = failureMessage(error);
        }
      }
    } catch {
      reason = "Evidence check failed. No repair verified.";
    }
    const status = commit ? "Fixed" : "Not Fixed";
    const finished = await Report.updateOne(claim, {
      $set: {
        status,
        commit,
        verification,
        message: reason,
        agent,
        patch,
        completedAt: new Date(),
      },
      $unset: { owner: 1, leaseUntil: 1, pending: 1 },
      $push: { events: event(status, reason) },
    });
    if (finished.modifiedCount) await publish();
    return true;
  } finally {
    clearInterval(heartbeat);
  }
}
export function startWorker(publish, release) {
  async function poll() {
    let more = false;
    try {
      if (!release.locked)
        more = await release.exclusive(async () => {
          if (await Report.exists({ pending: { $exists: true } })) {
            await recoverReleases(release);
            await publish();
          }
          return runOne(publish, inspect, release);
        });
    } catch (err) {
      console.error("Queue unavailable, retrying", err.name);
    }
    setTimeout(poll, more ? 0 : 1000).unref();
  }
  poll();
}

export async function recoverReleases(release) {
  for (const report of await Report.find({ pending: { $exists: true } }).select(
    "+pending",
  )) {
    const record = report.pending;
    const hash = await release.reconcile(record);
    if (!hash) {
      await Report.updateOne({ _id: report.id }, { $unset: { pending: 1 } });
      continue;
    }
    const status = record.undo ? "Reverted" : "Fixed";
    const message =
      "Recovered published " +
      (record.undo ? "undo" : "repair") +
      " after restart." +
      (record.undo ? "" : outstanding(record.verification));
    await Report.updateOne(
      { _id: report.id },
      {
        $set: {
          status,
          message,
          completedAt: new Date(),
          ...(record.undo
            ? { revertCommit: hash }
            : { commit: hash, verification: record.verification }),
        },
        $unset: { pending: 1, owner: 1, leaseUntil: 1 },
        $push: { events: event(status, message) },
      },
    );
  }
}
export function mountUndo(app, release, publish) {
  app.post("/api/fixes/undo", async (req, res) => {
    if (req.get("X-AutoFix") !== "undo") return res.sendStatus(403);
    try {
      const revertCommit = await release.exclusive(async () => {
        if (await Report.exists({ status: { $in: ["Working", "Waiting"] } }))
          throw Error("Busy");
        const report = await Report.findOne({
          status: { $in: releaseStates },
        }).sort({
          sequence: -1,
        });
        if (
          report?.status !== "Fixed" ||
          req.get("X-Fix-Commit") !== report.commit
        )
          return null;
        const hash = await release.undo(report, async (pending) => {
          await Report.updateOne({ _id: report.id }, { $set: { pending } });
        });
        const message = "Last fix reverted. The previous cart is active.";
        await Report.updateOne(
          { _id: report.id },
          {
            $set: { status: "Reverted", message, revertCommit: hash },
            $unset: { pending: 1 },
            $push: { events: event("Reverted", message) },
          },
        );
        await publish();
        return hash;
      });
      if (!revertCommit)
        return res
          .status(409)
          .json({ error: "No matching latest fix. Refresh history." });
      res.json({ revertCommit });
    } catch (error) {
      res.status(409).json({
        error:
          error.message === "Busy"
            ? "Wait for the repair queue to finish."
            : failureMessage(error),
      });
    }
  });
}
