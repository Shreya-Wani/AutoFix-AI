import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import reports from "./reports.js";
const app = express();
app.use("/api/reports", reports);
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
  app.listen(port, "127.0.0.1", () =>
    console.log("API http://127.0.0.1:" + port),
  );
} catch {
  console.error(
    "MongoDB connection failed. Check server/.env and MongoDB service.",
  );
  process.exitCode = 1;
}
