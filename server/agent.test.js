import { test } from "node:test";
import assert from "node:assert/strict";
import { validate, run } from "./agent.js";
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
