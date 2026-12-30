import mongoose from "mongoose";
import { runOne } from "../server/queue.js";
await mongoose.connect(process.argv[2]);
await runOne(
  async () => {},
  async (job) => {
    process.send(job.id);
    return new Promise(() => {});
  },
);
