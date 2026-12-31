const { test, expect } = require("@playwright/test");
const mongoose = require("mongoose");
const sharp = require("sharp");
const { randomUUID } = require("node:crypto");
const note = "Quantity does not update the subtotal " + randomUUID();
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function mark(page) {
  const box = await page.locator("canvas").boundingBox();
  await page.mouse.move(box.x + box.width * 0.72, box.y + box.height * 0.55);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.95, box.y + box.height * 0.72, {
    steps: 8,
  });
  await page.mouse.up();
}
test("annotate, undo, retry and read back a real MongoDB report", async ({
  page,
}) => {
  const db = await mongoose
    .createConnection("mongodb://127.0.0.1:27017/autofix_phase4_test")
    .asPromise();
  const reports = db.collection("bugreports");
  try {
    await page.goto("/");
    await button(page, "Report a bug").click();
    await expect(page.locator("canvas")).toBeVisible();
    await expect(button(page, "Submit report")).toBeDisabled();
    await mark(page);
    await expect(button(page, "Undo")).toBeEnabled();
    await button(page, "Undo").click();
    await expect(button(page, "Clear")).toBeDisabled();
    await button(page, "Rectangle").click();
    await mark(page);
    await button(page, "Clear").click();
    await mark(page);
    await page.getByRole("textbox", { name: /What went wrong/ }).fill(note);
    if (process.env.CART_PREVIEW)
      await page.screenshot({ path: "test-results/report.png" });
    await page.route("**/api/reports", (r) => r.abort(), { times: 1 });
    await button(page, "Submit report").click();
    await expect(page.getByRole("alert")).toBeVisible();
    await button(page, "Submit report").click();
    await expect(page.getByText("Report saved", { exact: true })).toBeVisible();
    const saved = await reports.findOne({ description: note });
    expect(saved.events[0].status).toBe("Waiting");
    await expect(
      page.getByText("Not Fixed", { exact: true }).first(),
    ).toBeVisible();
    await expect(page.getByText(/Screenshot checked/)).toBeVisible();
    expect(saved.page).toBe("Cart");
    expect(saved._id).toMatch(/^BUG-/);
    const image = await page.request.get(
      "/api/reports/" + saved._id + "/screenshot",
    );
    expect(
      (await image.body()).equals(Buffer.from(saved.screenshot.buffer)),
    ).toBe(true);
    const { data, info } = await sharp(await image.body())
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(info.width).toBeGreaterThan(1000);
    let marks = 0,
      ink = 0;
    for (let i = 0; i < data.length; i += 3) {
      if (data[i] === 225 && data[i + 1] === 29 && data[i + 2] === 72) marks++;
      if (data[i] < 60 && data[i + 1] < 60 && data[i + 2] < 90) ink++;
    }
    expect(marks).toBeGreaterThan(500);
    expect(ink).toBeGreaterThan(500);
    await page.reload();
    await button(page, "Recent reports").click();
    await page.getByText(note).click();
    await expect(
      page.getByAltText("Saved annotated screenshot").first(),
    ).toBeVisible();
  } finally {
    await reports.deleteMany({ description: note });
    await db.close();
  }
});
test("mobile capture, freehand and cancel preserve the cart", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await button(page, "Report a bug").click();
  await expect(page.locator("canvas")).toBeVisible();
  await mark(page);
  await expect(button(page, "Undo")).toBeEnabled();
  if (process.env.CART_PREVIEW)
    await page.screenshot({ path: "test-results/report-mobile.png" });
  await button(page, "Enlarge screenshot").click();
  await button(page, "Scroll").click();
  await expect(page.locator("canvas")).toHaveCSS("touch-action", "pan-y");
  await button(page, "Resume drawing").click();
  await button(page, "Fit screenshot").click();
  await button(page, "Cancel").click();
  await expect(page.getByTestId("total")).toHaveText("₹3,200");
});
test("reject invalid reports and ignore client-supplied status", async ({
  request,
}) => {
  const png = await sharp({
    create: { width: 20, height: 20, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  const send = (fields, buffer = png) =>
    request.post("/api/reports", {
      headers: { "X-AutoFix": "report" },
      multipart: {
        page: "Shop",
        description: note,
        ...fields,
        screenshot: { name: "image.png", mimeType: "image/png", buffer },
      },
    });
  for (const invalid of [
    { description: "  " },
    { description: "a".repeat(1001) },
    { status: "Fixed" },
    { page: "unknown" },
  ])
    expect((await send(invalid)).status()).toBe(400);
  expect((await send({}, Buffer.from("not a png"))).status()).toBe(400);
  expect((await send({}, Buffer.alloc(5242881))).status()).toBe(413);
  expect((await request.post("/api/reports")).status()).toBe(403);
  expect((await request.get("/api/reports/missing/screenshot")).status()).toBe(
    404,
  );
});
test("two nearby reports stream their transitions and survive reload", async ({
  page,
  request,
}) => {
  const db = await mongoose
    .createConnection("mongodb://127.0.0.1:27017/autofix_phase4_test")
    .asPromise();
  const notes = [randomUUID(), randomUUID()];
  try {
    await page.goto("/");
    await button(page, "Recent reports").click();
    await expect(page.getByRole("status")).toContainText("Live");
    const png = await sharp({
      create: { width: 60, height: 60, channels: 3, background: "white" },
    })
      .png()
      .toBuffer();
    const send = async (description) => {
      const response = await request.post("/api/reports", {
        headers: { "X-AutoFix": "report" },
        multipart: {
          description,
          page: "Shop",
          screenshot: {
            name: "report.png",
            mimeType: "image/png",
            buffer: png,
          },
        },
      });
      expect(response.status()).toBe(201);
      return (await response.json()).reportId;
    };
    const ids = await Promise.all(notes.map(send));
    expect(new Set(ids).size).toBe(2);
    for (const description of notes)
      await expect(
        page.locator("summary").filter({ hasText: description }),
      ).toContainText("Not Fixed");
    const rows = await db
      .collection("bugreports")
      .find({ _id: { $in: ids } })
      .sort({ sequence: 1 })
      .toArray();
    for (const row of rows)
      expect(row.events.map((e) => e.status)).toEqual([
        "Waiting",
        "Working",
        "Not Fixed",
      ]);
    expect(rows[0].completedAt.getTime()).toBeLessThanOrEqual(
      rows[1].events[1].at.getTime(),
    );
    const metadata = await (await request.get("/api/reports")).json();
    expect(metadata.every((r) => !("owner" in r || "screenshot" in r))).toBe(
      true,
    );
    await page.reload();
    await button(page, "Recent reports").click();
    for (const description of notes)
      await expect(
        page.locator("summary").filter({ hasText: description }),
      ).toContainText("Not Fixed");
  } finally {
    await db
      .collection("bugreports")
      .deleteMany({ description: { $in: notes } });
    await db.close();
  }
});

test("usage API shows aggregate caps without exposing reservations", async ({
  request,
}) => {
  const response = await request.get("http://127.0.0.1:4199/api/usage");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("no-store");
  const body = await response.json();
  expect(Object.keys(body).sort()).toEqual([
    "daily",
    "enabled",
    "hourly",
    "totalReserved",
  ]);
  expect(body.enabled).toBe(false);
  expect(body.hourly.limit).toBe(5);
  expect(body.daily.limit).toBe(10);
});

test("report details reserve the all-passed message for complete verification", async ({
  page,
}) => {
  const reports = [
    { remaining: ["multiple"] },
    { remainingTests: ["discount 105 applied=true"] },
    {},
  ].map((partial, index) => ({
    reportId: "fixture-" + index,
    commit: "abcdef1234",
    page: "Cart",
    status: "Fixed",
    createdAt: new Date().toISOString(),
    description: "Case " + index,
    message: "Verified repair.",
    verification: {
      build: "passed",
      browser: "passed",
      regressions: "passed",
      remaining: [],
      remainingTests: [],
      ...partial,
    },
  }));
  await page.route("**/api/events", (route) =>
    route.fulfill({
      contentType: "text/event-stream",
      body: "data: " + JSON.stringify(reports) + "\n\n",
    }),
  );
  await page.goto("/");
  await button(page, "Recent reports").click();
  const rows = page.locator("dialog details");
  await expect(rows).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    const row = rows.nth(i);
    if (i) await row.locator("summary").click();
    await expect(
      row.getByText(/Pricing tests, build and browser checks passed/),
    ).toHaveCount(i === 2 ? 1 : 0);
  }
});

test("a new build with the same repair does not announce another fix", async ({
  page,
}) => {
  const report = {
    reportId: "old",
    status: "Fixed",
    commit: "abcdef1234",
    page: "Cart",
    createdAt: new Date().toISOString(),
    description: "Previous repair",
  };
  await page.addInitScript(
    (commit) => sessionStorage.setItem("autofix.openHistory", commit),
    report.commit,
  );
  await page.route("**/api/events", (route) =>
    route.fulfill({
      contentType: "text/event-stream",
      body: "data: " + JSON.stringify([report]) + "\n\n",
    }),
  );
  await page.goto("/");
  await page.waitForFunction(
    () => sessionStorage.getItem("autofix.openHistory") === null,
  );
  await expect(page.locator(".release-notice")).toHaveCount(0);
  await button(page, "Recent reports").click();
  await expect(page.getByText("Previous repair")).toBeVisible();
});

test("a silent live stream recovers a real queued report after a failed poll without reload", async ({
  page,
}) => {
  const text = "Fallback " + randomUUID();
  const db = await mongoose
    .createConnection("mongodb://127.0.0.1:27017/autofix_phase4_test")
    .asPromise();
  try {
    await page.addInitScript(() => {
      window.EventSource = class extends EventTarget {
        readyState = 1;
        constructor() {
          super();
          window.mockStream = this;
        }
        close() {}
      };
    });
    let attempts = 0;
    await page.route("**/api/reports", (route) => {
      if (route.request().method() === "GET" && ++attempts === 1)
        return route.fulfill({ status: 503 });
      return route.continue();
    });
    await page.goto("/");
    await page.evaluate(() => {
      window.mockStream.onmessage({ data: "[]" });
      window.samePage = true;
    });
    await button(page, "Report a bug").click();
    await page.locator("canvas").waitFor();
    await mark(page);
    await page.getByRole("textbox", { name: /What went wrong/ }).fill(text);
    await button(page, "Submit report").click();
    await expect(page.getByText("Report saved", { exact: true })).toBeVisible();
    await expect(page.getByText(/Screenshot checked/)).toBeVisible({
      timeout: 12000,
    });
    expect(attempts).toBeGreaterThanOrEqual(2);
    expect(await page.evaluate(() => window.samePage)).toBe(true);
    const row = await db
      .collection("bugreports")
      .findOne({ description: text });
    expect(row.status).toBe("Not Fixed");
    await page.evaluate(
      (id) =>
        window.mockStream.onmessage({
          data: JSON.stringify([
            {
              reportId: id,
              status: "Waiting",
              updatedAt: new Date(0).toISOString(),
            },
          ]),
        }),
      row._id,
    );
    await expect(page.getByText(/Screenshot checked/)).toBeVisible();
  } finally {
    await db.collection("bugreports").deleteMany({ description: text });
    await db.close();
  }
});

test("returning to the tab refreshes history even without events", async ({
  page,
}) => {
  await page.route("**/api/events", (r) => r.abort());
  let generation = 0;
  await page.route("**/api/reports", (r) =>
    r.fulfill({
      json: [
        {
          reportId: "offline",
          status: "Not Fixed",
          description: "Refresh " + ++generation,
          createdAt: new Date().toISOString(),
        },
      ],
    }),
  );
  await page.goto("/");
  await button(page, "Recent reports").click();
  await expect(page.getByText("Refresh 1", { exact: true })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("Refresh 2", { exact: true })).toBeVisible({
    timeout: 1500,
  });
});

test("repeated stale Waiting events cannot starve the open report dialog", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.EventSource = class extends EventTarget {
      readyState = 1;
      constructor() {
        super();
        window.staleStream = this;
      }
      close() {}
    };
  });
  const row = {
    reportId: "delayed-status",
    status: "Waiting",
    page: "Cart",
    description: "Delayed result",
    updatedAt: "2026-01-01T00:00:00Z",
  };
  await page.route("**/api/reports", async (route) => {
    if (route.request().method() === "POST") {
      await page.evaluate((data) => {
        window.initialPage = true;
        window.staleInterval = setInterval(
          () => window.staleStream.onmessage({ data: JSON.stringify([data]) }),
          100,
        );
      }, row);
      return route.fulfill({ status: 201, json: row });
    }
    if (!(await page.evaluate(() => window.initialPage)))
      return route.fulfill({ json: [] });
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.fulfill({
      json: [
        {
          ...row,
          status: "Not Fixed",
          message: "Both units were counted.",
          updatedAt: "2026-01-01T00:00:08Z",
        },
      ],
    });
  });
  await page.goto("/");
  await button(page, "Report a bug").click();
  await page.locator("canvas").waitFor();
  await mark(page);
  await page
    .getByRole("textbox", { name: /What went wrong/ })
    .fill(row.description);
  await button(page, "Submit report").click();
  await expect(page.getByText("Both units were counted.")).toBeVisible({
    timeout: 5000,
  });
  await page.evaluate(() => clearInterval(window.staleInterval));
  expect(await page.evaluate(() => window.initialPage)).toBe(true);
});

test("report activity follows the current stage and respects reduced motion", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.EventSource = class extends EventTarget {
      readyState = 1;
      constructor() {
        super();
        window.testStream = this;
      }
      close() {}
    };
  });
  await page.route("**/api/reports", (route) => route.abort());
  await page.goto("/");
  await button(page, "Recent reports").click();
  await expect(page.getByText("Loading reports…")).toBeVisible();
  const stage = (status) =>
    page.evaluate(
      (status) =>
        window.testStream.onmessage({
          data: JSON.stringify([
            {
              reportId: "test-stage",
              page: "Cart",
              status,
              createdAt: new Date().toISOString(),
            },
          ]),
        }),
      status,
    );
  await stage("Waiting");
  await page.locator("summary").click();
  const bar = page.getByRole("progressbar");
  await expect(bar).toHaveAccessibleName("Waiting for review");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await stage("Working");
  await expect(bar).toHaveAccessibleName("Review in progress");
  await expect(page.locator(".progress .report-spinner")).toHaveCSS(
    "animation-name",
    "none",
  );
  await stage("Not Fixed");
  await expect(page.locator(".progress strong")).toHaveText("Not Fixed");
  await expect(bar).toHaveCount(0);
  await expect(page.locator(".report-spinner")).toHaveCount(0);
});
