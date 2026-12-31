import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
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
      enum: ["Waiting", "Working", "Not Fixed"],
      default: "Waiting",
    },
    sequence: Number,
    agent: {
      decision: String,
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
export async function snapshot() {
  const rows = await Report.find()
    .sort({ sequence: -1 })
    .select("-owner -leaseUntil -screenshot -patch")
    .lean();
  let position = 0;
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    row.reportId = row._id;
    if (row.status === "Waiting") row.position = ++position;
  }
  return rows.filter((row, i) => i < 30 || row.status !== "Not Fixed");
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
export async function runOne(publish, processJob = inspect) {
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
        $unset: { owner: 1, leaseUntil: 1 },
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
    let reason, agent, patch;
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
    } catch {
      reason = "Evidence check failed. No repair verified.";
    }
    const finished = await Report.updateOne(claim, {
      $set: {
        status: "Not Fixed",
        message: reason,
        agent,
        patch,
        completedAt: new Date(),
      },
      $unset: { owner: 1, leaseUntil: 1 },
      $push: { events: event("Not Fixed", reason) },
    });
    if (finished.modifiedCount) await publish();
    return true;
  } finally {
    clearInterval(heartbeat);
  }
}
export function startWorker(publish) {
  async function poll() {
    let more = false;
    try {
      more = await runOne(publish);
    } catch (err) {
      console.error("Queue unavailable, retrying", err.name);
    }
    setTimeout(poll, more ? 0 : 1000).unref();
  }
  poll();
}
