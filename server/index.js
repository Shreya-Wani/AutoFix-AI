import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import reports from "./reports.js";
import { initialize, startWorker } from "./queue.js";
import { subscribe, publish } from "./events.js";
const app = express();
app.use("/api/reports", reports);
app.get("/api/events", subscribe);
const port = Number(process.env.PORT || 4100);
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
  app.listen(port, "127.0.0.1", () => {
    startWorker(publish);
    console.log("API http://127.0.0.1:" + port);
  });
} catch {
  console.error(
    "MongoDB connection failed. Check server/.env and MongoDB service.",
  );
  await mongoose.disconnect();
  process.exitCode = 1;
}
