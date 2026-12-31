export const catalog = [
  {
    id: "wave",
    name: "Wave Headphones",
    color: "Graphite",
    price: 150000,
    bg: "#e7e5fa",
  },
  {
    id: "arc",
    name: "Arc Wireless Mouse",
    color: "Cloud White",
    price: 50000,
    bg: "#dfece7",
  },
  {
    id: "type",
    name: "Type Mini Keyboard",
    color: "Sand",
    price: 120000,
    bg: "#f6eadb",
  },
  {
    id: "pod",
    name: "Pod Speaker",
    color: "Coral",
    price: 90000,
    bg: "#fae2de",
  },
];
export const coupon = "SAVE10";
export const threshold = 200000;
export const limit = 99;
export const initial = { items: { wave: 1, arc: 1, type: 1 }, applied: false };
export function restore(raw) {
  try {
    const state = JSON.parse(raw);
    const items = {};
    for (const { id } of catalog) {
      const n = state.items[id];
      if (Number.isInteger(n) && n > 0 && n <= limit) items[id] = n;
    }
    return {
      items,
      applied: state.applied === true && Object.keys(items).length > 0,
    };
  } catch {
    return initial;
  }
}
export function quantity(state, id, n) {
  if (
    !catalog.some((p) => p.id === id) ||
    !Number.isInteger(n) ||
    n < 0 ||
    n > limit
  )
    return state;
  const items = { ...state.items };
  if (n) items[id] = n;
  else delete items[id];
  return { items, applied: state.applied && Object.keys(items).length > 0 };
}
export function calculateSubtotal(lines) {
  return lines.reduce((total, item) => total + item.price * item.quantity, 0);
}
export function calculateDiscount(subtotal, applied) {
  return applied ? Math.min(Math.round(subtotal * (1 - 0.90)), 50000) : 0;
}
export function calculateShipping(net) {
  return net === 0 || net >= threshold * 0.90 ? 0 : 10000;
}
export function summary(state) {
  const lines = catalog
    .filter((p) => state.items[p.id])
    .map((p) => ({ ...p, quantity: state.items[p.id] }));
  const count = lines.reduce((n, p) => n + p.quantity, 0);
  const subtotal = calculateSubtotal(lines);
  const discount = calculateDiscount(subtotal, state.applied);
  const net = subtotal - discount;
  const shipping = calculateShipping(net);
  return {
    lines,
    count,
    subtotal,
    discount,
    shipping,
    total: net + shipping,
    remaining: Math.max(0, threshold - net),
  };
}
export const money = (n) =>
  "₹" +
  (n / 100).toLocaleString("en-IN", { minimumFractionDigits: n % 100 ? 2 : 0 });
