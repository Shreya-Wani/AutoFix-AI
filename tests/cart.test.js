import { describe, expect, it } from "vitest";
import {
  calculateDiscount,
  calculateShipping,
  calculateSubtotal,
  summary,
  initial,
  quantity,
  restore,
  money,
} from "../client/shop/cart.js";
describe("integer paise pricing", () => {
  it("counts each unit across rows", () =>
    expect(
      calculateSubtotal([
        { price: 150000, quantity: 2 },
        { price: 50000, quantity: 1 },
      ]),
    ).toBe(350000));
  it.each([
    [210000, true, 21000],
    [500000, true, 50000],
    [990000, true, 50000],
    [105, true, 11],
    [105, false, 0],
  ])("discount %i applied=%s", (n, on, want) =>
    expect(calculateDiscount(n, on)).toBe(want),
  );
  it.each([
    [0, 0],
    [1, 10000],
    [199999, 10000],
    [200000, 0],
    [200001, 0],
  ])("shipping on net %i", (n, want) =>
    expect(calculateShipping(n)).toBe(want),
  );
  it("checks free shipping after discount", () =>
    expect(
      summary({ items: { type: 1, pod: 1 }, applied: true }),
    ).toMatchObject({
      subtotal: 210000,
      discount: 21000,
      shipping: 10000,
      total: 199000,
      remaining: 11000,
    }));
  it("caps savings on large orders", () =>
    expect(summary({ items: { wave: 4 }, applied: true }).total).toBe(550000));
  it("formats rupees and paise", () =>
    expect(money(12345678)).toBe("₹1,23,456.78"));
});
describe("cart state", () => {
  it("seeds a repeatable baseline", () =>
    expect(summary(initial)).toMatchObject({ count: 3, total: 320000 }));
  it("removes last line and clears discount", () => {
    const empty = quantity({ items: { arc: 1 }, applied: true }, "arc", 0);
    expect(empty.applied).toBe(false);
    expect(summary(empty)).toMatchObject({ count: 0, total: 0, shipping: 0 });
  });
  it("ignores malformed entries and unknown products", () =>
    expect(
      restore('{"items":{"ghost":2,"arc":1,"wave":100,"pod":-1}}').items,
    ).toEqual({ arc: 1 }));
  it("recovers corrupted storage", () =>
    expect(restore("bad")).toEqual(initial));
  it("preserves empty state", () =>
    expect(restore('{"items":{}}').items).toEqual({}));
  it("bounds quantity without mutating state", () => {
    for (const n of [-1, 100, 1.1])
      expect(quantity(initial, "arc", n)).toBe(initial);
    expect(quantity(initial, "arc", 99).items.arc).toBe(99);
    expect(initial.items.arc).toBe(1);
  });
});
