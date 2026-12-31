import { test } from "node:test";
import assert from "node:assert/strict";
import { limits, meteredRun } from "./usage.js";

test("usage defaults, zero caps and strict configuration", () => {
  assert.deepEqual(limits({}), { hourly: 5, daily: 10 });
  assert.equal(limits({ AUTOFIX_MAX_DAILY_RUNS: "0" }).daily, 0);
  for (const value of ["", "-1", "1.5", "1e2", "10000", "Infinity", "5x"])
    assert.throws(() => limits({ AUTOFIX_MAX_HOURLY_RUNS: value }), /Invalid/);
});

test("disabled policy and invalid limits never reach the launcher", async () => {
  let calls = 0;
  for (const [enabled, cap, decision] of [
    ["off", "5", "DISABLED"],
    ["on", "0", "DISABLED"],
    ["on", "-2", "USAGE_UNAVAILABLE"],
  ]) {
    process.env.AUTOFIX_AGENT = enabled;
    process.env.AUTOFIX_MAX_DAILY_RUNS = cap;
    process.env.AUTOFIX_MAX_HOURLY_RUNS = "5";
    await assert.rejects(
      meteredRun("repair", () => calls++),
      { decision },
    );
  }
  assert.equal(calls, 0);
});
