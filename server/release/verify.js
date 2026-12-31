import { build } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { randomUUID } from "node:crypto";
import { mkdir, copyFile, writeFile, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import express from "express";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { chromium } from "@playwright/test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const exec = promisify(execFile);
const sources = [
  "index.html",
  "main.jsx",
  "package.json",
  "shop/Product.jsx",
  "shop/Store.jsx",
  "reporter/Editor.jsx",
  "reporter/Reporter.jsx",
  "reporter/reporter.css",
];
export async function bundle(repo, files) {
  const id = randomUUID(),
    dir = join(repo, "runtime", "builds", id),
    root = join(dir, "client");
  const dist = join(root, "dist");
  await mkdir(join(root, "shop"), { recursive: true });
  try {
    await mkdir(join(root, "reporter"));
    for (const name of sources)
      await copyFile(join(repo, "client", name), join(root, name));
    for (const name of ["cart.js", "shop.css"])
      await writeFile(join(root, "shop", name), files[name]);
    await build({
      root,
      configFile: false,
      envFile: false,
      publicDir: false,
      logLevel: "error",
      plugins: [react(), tailwind()],
      base: "/builds/" + id + "/",
      build: { outDir: dist },
    });
    const html = await readFile(join(dist, "index.html"), "utf8");
    await writeFile(
      join(dist, "index.html"),
      html.replace(
        "<head>",
        '<head><meta name="autofix-build" content="' + id + '">',
      ),
    );
    return { dir, dist, id };
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
}
export async function regression(repo, artifact) {
  const dir = artifact.dir;
  await mkdir(join(dir, "tests"), { recursive: true });
  await copyFile(
    join(repo, "tests/cart.test.js"),
    join(dir, "tests/cart.test.js"),
  );
  const cli = fileURLToPath(
    new URL("../../node_modules/vitest/vitest.mjs", import.meta.url),
  );
  const output = join(dir, randomUUID() + ".json");
  let failed = false;
  try {
    await exec(
      process.execPath,
      [
        cli,
        "run",
        "tests/cart.test.js",
        "--reporter=json",
        "--outputFile=" + output,
      ],
      {
        cwd: dir,
        windowsHide: true,
        timeout: 45000,
      },
    );
  } catch (error) {
    if (error.code !== 1 || error.killed) throw error;
    failed = true;
  }
  const result = JSON.parse(await readFile(output, "utf8"));
  const assertions = result.testResults.flatMap((s) => s.assertionResults);
  const failures = assertions
    .filter((a) => a.status === "failed")
    .map((a) => a.fullName)
    .sort();
  if (
    !assertions.length ||
    assertions.some((a) => !["passed", "failed"].includes(a.status)) ||
    result.numFailedTests !== failures.length ||
    failed !== Boolean(failures.length) ||
    result.success === failed ||
    result.numRuntimeErrorTestSuites > 0 ||
    result.unhandledErrors?.length
  )
    throw Error("Incomplete regression results");
  return failures;
}
export function browserOptions() {
  return existsSync(
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  )
    ? { channel: "msedge" }
    : {};
}
// Inspect the exact production assets in a fresh browser with no application API.
export async function measure(artifact) {
  const app = express();
  app.use("/builds/" + artifact.id, express.static(artifact.dist));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  let browser;
  try {
    const origin = "http://127.0.0.1:" + server.address().port;
    browser = await chromium.launch({ ...browserOptions(), timeout: 20000 });
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    await page.route("**/*", (route) =>
      route
        .request()
        .url()
        .startsWith(origin + "/builds/")
        ? route.continue()
        : route.abort(),
    );
    await page.goto(origin + "/builds/" + artifact.id + "/");
    const checkout = page.getByRole("button", { name: "Checkout" });
    await checkout.waitFor();
    const contrast = await checkout.evaluate((button) => {
      const lum = (color) =>
        color
          .match(/[\d.]+/g)
          .slice(0, 3)
          .reduce((sum, c, i) => {
            const v = c / 255;
            return (
              sum +
              [0.2126, 0.7152, 0.0722][i] *
                (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
            );
          }, 0);
      const style = getComputedStyle(button),
        a = lum(style.color),
        b = lum(style.backgroundColor);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
    const total = async () => page.getByTestId("total").innerText();
    const initial = await total();
    await page
      .getByRole("button", { name: "Increase Wave Headphones" })
      .click();
    const multiple = await total();
    const count = await page.locator("nav b").innerText();
    await page.getByLabel("Promo code").fill("SAVE10");
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    const coupon = await total();
    await checkout.click();
    await page.getByRole("dialog").waitFor();
    await page.evaluate(() =>
      localStorage.setItem(
        "autofix.cart.v1",
        JSON.stringify({ items: { type: 1, pod: 1 }, applied: true }),
      ),
    );
    await page.reload();
    const boundary = await total();
    const scenarios = {};
    for (const [key, items, applied] of [
      ["threshold", { wave: 1, arc: 1 }, false],
      ["cap", { wave: 4 }, true],
      ["single", { arc: 1 }, false],
    ]) {
      await page.evaluate(
        ({ items, applied }) =>
          localStorage.setItem(
            "autofix.cart.v1",
            JSON.stringify({ items, applied }),
          ),
        { items, applied },
      );
      await page.reload();
      scenarios[key] = await total();
    }
    return {
      ...scenarios,
      initial,
      multiple,
      count,
      coupon,
      boundary,
      contrast: Math.round(contrast * 1000) / 1000,
    };
  } finally {
    await browser?.close();
    server.closeAllConnections();
    server.close();
  }
}
export function failures(values) {
  const expected = {
    initial: "₹3,200",
    multiple: "₹4,700",
    coupon: "₹4,230",
    boundary: "₹1,990",
    threshold: "₹2,000",
    cap: "₹5,500",
    single: "₹600",
  };
  const failed = Object.keys(expected).filter((k) => values[k] !== expected[k]);
  if ("count" in values && values.count !== "4") failed.push("count");
  if (!(values.contrast >= 4.5)) failed.push("contrast");
  return failed;
}
