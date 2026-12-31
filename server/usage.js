import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";

// The standalone probe and live test runners also load the server policy.
dotenv.config({
  path: fileURLToPath(new URL("./.env", import.meta.url)),
  quiet: true,
});

export class UsageError extends Error {
  constructor(message, decision = "USAGE_UNAVAILABLE") {
    super(message);
    this.decision = decision;
  }
}

export function limits(env = process.env) {
  if (!["on", "off"].includes(env.AUTOFIX_AGENT ?? "on"))
    throw new UsageError("Invalid AUTOFIX_AGENT setting. Expected on or off.");
  function read(name, fallback) {
    const value = env[name] ?? String(fallback);
    if (!/^(0|[1-9]\d{0,3})$/.test(value))
      throw new UsageError(
        "Invalid Codex usage limit. Check server configuration.",
      );
    return Number(value);
  }
  return {
    hourly: read("AUTOFIX_MAX_HOURLY_RUNS", 5),
    daily: read("AUTOFIX_MAX_DAILY_RUNS", 10),
  };
}

const hour = 3600000;
const day = 24 * hour;
const key = { _id: "codex" };
const recent = (ms) => ({
  $filter: {
    input: { $ifNull: ["$runs", []] },
    as: "run",
    cond: { $gt: ["$$run.at", { $subtract: ["$$NOW", ms] }] },
  },
});

// Both rolling windows are checked and charged in one MongoDB document write.
// Never refund a reservation: a crashed process may already have used credits.
async function ledger(entry) {
  const policy = limits();
  let client;
  try {
    client = new mongoose.mongo.MongoClient(
      process.env.AUTOFIX_USAGE_URI ?? "mongodb://127.0.0.1:27017/autofix_ai",
      { serverSelectionTimeoutMS: 3000, socketTimeoutMS: 5000, maxPoolSize: 1 },
    );
    const collection = client.db().collection("codex_usage");
    const window = { $set: { runs: recent(day), measuredAt: "$$NOW" } };
    let row;
    if (entry) {
      const allowed = {
        $and: [
          { $lt: [{ $size: recent(hour) }, policy.hourly] },
          { $lt: [{ $size: "$runs" }, policy.daily] },
        ],
      };
      row = await collection.findOneAndUpdate(
        key,
        [
          window,
          {
            $set: {
              runs: {
                $cond: [
                  allowed,
                  { $concatArrays: ["$runs", [{ ...entry, at: "$$NOW" }]] },
                  "$runs",
                ],
              },
              total: {
                $add: [{ $ifNull: ["$total", 0] }, { $cond: [allowed, 1, 0] }],
              },
            },
          },
        ],
        {
          upsert: true,
          returnDocument: "after",
          includeResultMetadata: false,
          writeConcern: { w: "majority" },
        },
      );
      if (row.runs.at(-1)?.id === entry.id) return;
    } else {
      row = await collection.aggregate([{ $match: key }, window]).next();
    }
    const runs = row?.runs ?? [];
    const summarize = (ms, limit) => {
      const times = runs
        .map((r) => r.at.getTime())
        .filter((t) => t > row.measuredAt - ms)
        .sort((a, b) => a - b);
      return {
        used: times.length,
        limit,
        remaining: Math.max(0, limit - times.length),
        availableAt:
          limit && times.length >= limit
            ? new Date(times[times.length - limit] + ms)
            : null,
      };
    };
    const hourly = summarize(hour, policy.hourly);
    const daily = summarize(day, policy.daily);
    if (entry) {
      const blocked = [hourly, daily].filter((x) => !x.remaining);
      const next = new Date(Math.max(...blocked.map((x) => +x.availableAt)));
      const period = !daily.remaining ? "daily" : "hourly";
      throw new UsageError(
        "Codex " +
          period +
          " limit reached. No run started. Submit again after " +
          next.toISOString(),
        "LIMIT_REACHED",
      );
    }
    return {
      enabled:
        process.env.AUTOFIX_AGENT !== "off" &&
        !!policy.hourly &&
        !!policy.daily,
      hourly,
      daily,
      totalReserved: row?.total ?? 0,
    };
  } catch (error) {
    if (error instanceof UsageError) throw error;
    throw new UsageError(
      "Cannot verify Codex usage. No run started. Check the usage database.",
    );
  } finally {
    await client?.close();
  }
}

export const usage = () => ledger();

export async function meteredRun(kind, launch) {
  const policy = limits();
  if (process.env.AUTOFIX_AGENT === "off" || !policy.hourly || !policy.daily)
    throw new UsageError("Codex runs disabled by server policy.", "DISABLED");
  await ledger({ id: randomUUID(), kind });
  return launch();
}
