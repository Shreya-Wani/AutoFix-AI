import { Router } from "express";

import multer from "multer";
import sharp from "sharp";
import { z } from "zod";
import { Report, enqueue, snapshot } from "./queue.js";
import { publish, getVersion } from "./events.js";
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 2, fieldSize: 4096 },
});
const fields = z.strictObject({
  description: z.string().trim().min(1).max(1000),
  page: z.enum(["Cart", "Shop"]),
});
const router = Router();
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
// Order complete uploads before decoding: large PNGs must not be overtaken.
let admission = Promise.resolve();
function inOrder(handler) {
  return (req, res) => {
    const pending = admission.then(() => handler(req, res));
    admission = pending.catch(() => {});
    return pending;
  };
}
router.post(
  "/",
  (req, res, next) => {
    if (req.get("X-AutoFix") !== "report")
      return res
        .status(403)
        .json({ error: "Submit through the reporting form." });
    upload.single("screenshot")(req, res, (err) => {
      if (!err) return next();
      if (err.code === "LIMIT_FILE_SIZE")
        return res.status(413).json({ error: "Screenshot exceeds 5 MB." });
      res.status(400).json({ error: "Invalid report upload." });
    });
  },
  inOrder(async (req, res) => {
    const input = fields.safeParse(req.body);
    if (!input.success || req.file?.mimetype !== "image/png")
      return res.status(400).json({
        error:
          "Include a PNG screenshot, page and a description of 1–1000 characters.",
      });
    let screenshot;
    try {
      const image = sharp(req.file.buffer, {
        limitInputPixels: 6000000,
        failOn: "warning",
      });
      const info = await image.metadata();
      if (
        info.format !== "png" ||
        info.width > 4096 ||
        info.height > 4096 ||
        (info.pages || 1) > 1
      )
        throw Error();
      screenshot = await image.png().toBuffer();
    } catch {
      return res
        .status(400)
        .json({ error: "Invalid or oversized PNG screenshot." });
    }
    if (screenshot.length > 5242880)
      return res.status(413).json({ error: "Screenshot exceeds 5 MB." });
    const report = await enqueue({ ...input.data, screenshot });
    publish();
    res.status(201).json({ reportId: report.id, status: report.status });
  }),
);
router.get("/", async (req, res) => {
  const version = getVersion();
  if (version) res.set("X-AutoFix-Build", version);
  res.json(await snapshot());
});
router.get("/:id/screenshot", async (req, res) => {
  const report = await Report.findById(req.params.id).select("+screenshot");
  if (!report) return res.sendStatus(404);
  res
    .type("png")
    .set("X-Content-Type-Options", "nosniff")
    .send(Buffer.from(report.screenshot));
});
router.use((err, req, res, next) =>
  res.status(503).json({ error: "Report storage is unavailable. Try again." }),
);
export default router;
