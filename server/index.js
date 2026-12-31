import { usage } from "./usage.js";
import express from "express";
import mongoose from "mongoose";
import reports from "./reports.js";
import {
  initialize,
  startWorker,
  recoverReleases,
  mountUndo,
} from "./queue.js";
import { releases } from "./release/service.js";
import { setVersionProvider, subscribe, publish } from "./events.js";
const app = express();
app.use("/api/reports", reports);
app.get("/api/events", subscribe);
const port = Number(process.env.PORT || 4100);
app.get("/api/usage", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    res.json(await usage());
  } catch {
    res
      .status(503)
      .json({
        error: "Codex usage unavailable. Check configuration and MongoDB.",
      });
  }
});
app.get("/api/health", async (req, res) => {
  try {
    await mongoose.connection.db.admin().ping();
    res.json({ database: "connected" });
  } catch {
    res.status(503).json({ database: "unavailable" });
  }
});
try {
  await mongoose.connect(
    process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/autofix_ai",
    { serverSelectionTimeoutMS: 4000 },
  );
  await initialize();
  const release = releases();

  await recoverReleases(release);
  await release.init(app);
  setVersionProvider(() => release.version);
  mountUndo(app, release, publish);
  if (process.argv.includes("--store"))
    app.listen(5173, "127.0.0.1", () =>
      console.log("Shop http://127.0.0.1:5173"),
    );
  app.listen(port, "127.0.0.1", () => {
    startWorker(publish, release);
    console.log("API http://127.0.0.1:" + port);
  });
} catch (error) {
  console.error(error.message);
  console.error(
    "Startup failed. Check MongoDB, build dependencies and any interrupted release.",
  );
  await mongoose.disconnect();
  process.exitCode = 1;
}
