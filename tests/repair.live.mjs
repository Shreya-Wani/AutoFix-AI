import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { readShop, repair } from "../server/repair/pipeline.js";
import {
  Report,
  initialize,
  enqueue,
  runOne,
  snapshot,
} from "../server/queue.js";

test(
  "real Codex proposes a repair via MongoDB on an isolated subtotal defect",
  { timeout: 150000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), "autofix-live-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const good = await readShop();
    const broken = {
      ...good,
      "cart.js": good["cart.js"].replace(
        "item.price * item.quantity",
        "item.price",
      ),
    };
    assert.notEqual(good["cart.js"], broken["cart.js"]);
    for (const [name, text] of Object.entries(broken))
      await writeFile(join(root, name), text);
    await mongoose.connect(
      "mongodb://127.0.0.1:27017/autofix_live_" +
        randomUUID().replaceAll("-", ""),
    );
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
    await initialize();
    const job = await enqueue({
      page: "Cart",
      description:
        "The mouse costs 500 and I selected three. The marked price still shows the cost of one. The subtotal should include all units.",
      screenshot: await readFile(
        new URL("../server/fixtures/cart.png", import.meta.url),
      ),
    });
    await runOne(
      async () => {},
      (job, progress) => repair(job, progress, { root }),
    );
    const stored = await Report.findById(job.id).select("+patch").lean();
    console.log(stored.agent, stored.message, stored.patch?.edits);
    assert.equal(stored.agent.decision, "PROPOSE_FIX");
    assert.equal(stored.status, "Not Fixed");
    assert.equal(stored.patch.edits.length, 1);
    const edit = stored.patch.edits[0];
    assert.equal(edit.target, "subtotal");
    assert.equal(
      edit.after.replace(/\s/g, ""),
      "total+item.price*item.quantity",
    );
    assert.equal((await snapshot())[0].patch, undefined);
    assert.deepEqual(await readShop(root), broken);
    assert.deepEqual(await readShop(), good);
  },
);
