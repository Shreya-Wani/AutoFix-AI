import { snapshot } from "./queue.js";
let currentVersion = () => null;
export function setVersionProvider(getVersion) {
  currentVersion = getVersion;
}
export const getVersion = () => currentVersion();
const clients = new Set();
function send(res, data) {
  if (res.destroyed || res.writableEnded) return;
  if (res.writableLength > 1024 * 1024) res.end();
  else res.write(data);
}
export function subscribe(req, res) {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  clients.add(res);
  res.on("close", () => clients.delete(res));
  publish();
}
// Serial snapshots avoid out-of-order UI updates during simultaneous submissions.
let pending = Promise.resolve();
export function publish() {
  if (!clients.size) return Promise.resolve();
  pending = pending
    .then(async () => {
      const frame = "data: " + JSON.stringify(await snapshot()) + "\n\n";
      const version = currentVersion();
      for (const res of clients)
        send(
          res,
          frame + (version ? "event: release\ndata: " + version + "\n\n" : ""),
        );
    })
    .catch(() => {
      for (const res of clients) res.end();
    });
  return pending;
}
setInterval(() => {
  for (const res of clients) send(res, ": heartbeat\n\n");
}, 10000).unref();
