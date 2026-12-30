const { test, expect } = require("@playwright/test");
test.beforeEach(async ({ page }) => {
  await page.goto("/");
});
const click = (page, name) => page.getByRole("button", { name }).click();
test("cart quantity, discounts and persisted totals", async ({ page }) => {
  const total = page.getByTestId("total");
  await expect(total).toHaveText("₹3,200");
  await click(page, "Increase Wave");
  await expect(total).toHaveText("₹4,700");
  await click(page, "Remove Type");
  await expect(total).toHaveText("₹3,500");
  await page.getByLabel("Promo code").fill("wrong");
  await click(page, "Apply");
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("Promo code").fill(" save10 ");
  await click(page, "Apply");
  await page.reload();
  await expect(total).toHaveText("₹3,150");
  await click(page, "Decrease Wave");
  await expect(total).toHaveText("₹1,900");
  await expect(page.getByText("₹100", { exact: true })).toBeVisible();
  await click(page, "Remove coupon");
  await expect(total).toHaveText("₹2,000");
  await expect(page.getByText("Free", { exact: true })).toBeVisible();
  await click(page, "Checkout");
  await expect(page.getByRole("dialog")).toBeVisible();
  await click(page, "Back to cart");
  await expect(page.getByRole("dialog")).not.toBeVisible();
});
test("mobile empty state and adding products", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(
    page.getByRole("button", { name: "Decrease Wave Headphones" }),
  ).toBeDisabled();
  for (const name of ["Wave", "Arc", "Type"])
    await click(page, "Remove " + name);
  await page.reload();
  await click(page, "Browse products");
  await page
    .getByRole("article")
    .filter({ hasText: "Pod Speaker" })
    .getByRole("button")
    .click();
  await click(page, "Cart 1");
  await expect(page.getByTestId("total")).toHaveText("₹1,000");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});
test("cart layout and checkout contrast", async ({ page }) => {
  for (const width of [1280, 920, 390, 320]) {
    await page.setViewportSize({ width, height: 940 });
    await expect(page.getByRole("button", { name: "Checkout" })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (process.env.CART_PREVIEW)
      await page.screenshot({
        path: "test-results/cart-" + width + ".png",
        fullPage: true,
      });
  }
  const contrast = await page
    .getByRole("button", { name: "Checkout" })
    .evaluate((button) => {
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
      const css = getComputedStyle(button);
      const a = lum(css.color),
        b = lum(css.backgroundColor);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
  expect(contrast).toBeGreaterThanOrEqual(4.5);
});
