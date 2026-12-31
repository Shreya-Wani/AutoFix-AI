import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { validate, run, windowsCodex } from "./agent.js";
const patch = {
  cartId: "8174",
  file: "calculations.js",
  before: "item.price",
  after: "item.price * item.quantity",
  explanation: "Include quantity",
};
test("accept exact arithmetic change", () =>
  assert.ok(validate(patch).includes(patch.after)));
test("reject invalid image ID, path, source, empty edit and executable output", () => {
  for (const edit of [
    { cartId: "0" },
    { file: "../index.js" },
    { before: "sum" },
    { after: "item.price" },
    { after: "item.price * item.quantity; alert()" },
    { extra: true },
  ])
    assert.throws(() => validate({ ...patch, ...edit }));
});
test("timeout stops child", () =>
  assert.rejects(
    run(
      process.execPath,
      ["-e", "setInterval(()=>{},1000)"],
      process.cwd(),
      "",
      150,
    ),
    /timeout/,
  ));
test("nonzero exit fails", () =>
  assert.rejects(
    run(process.execPath, ["-e", "process.exit(1)"], process.cwd(), "", 3000),
    /failed/,
  ));

test("Windows resolves native or npm entry without executing a cmd shim", () => {
  const dir = join(process.cwd(), "with spaces");
  const js = join(dir, "node_modules", "@openai", "codex", "bin", "codex.js");
  const paths = new Set([join(dir, "codex.cmd")]);
  assert.throws(() => windowsCodex(dir, (p) => paths.has(p)));
  paths.add(js);
  assert.deepEqual(
    windowsCodex(dir, (p) => paths.has(p)),
    [process.execPath, js],
  );
  paths.add(join(dir, "codex.exe"));
  assert.deepEqual(
    windowsCodex(dir, (p) => paths.has(p)),
    [join(dir, "codex.exe")],
  );
});

test("launch npm-style Codex entry from a path containing spaces", async (t) => {
  const { mkdtemp, mkdir, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const dir = await mkdtemp(join(tmpdir(), "codex fixture "));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const bin = join(dir, "node_modules", "@openai", "codex", "bin");
  await mkdir(bin, { recursive: true });
  await writeFile(join(dir, "codex.cmd"), "exit /b 1");
  await writeFile(
    join(bin, "codex.js"),
    'console.error("model: fixture");process.stdin.resume()',
  );
  const [exe, ...args] = windowsCodex(dir);
  assert.equal(await run(exe, args, dir, "sample", 5000), "fixture");
});
