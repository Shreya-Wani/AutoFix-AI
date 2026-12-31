import { parse } from "acorn";
import { createHash } from "node:crypto";
import { z } from "zod";

const targets = [
  "count",
  "subtotal",
  "discount",
  "shipping",
  "net",
  "total",
  "checkoutText",
  "checkoutBackground",
];
export const responseSchema = z.strictObject({
  decision: z.enum(["PROPOSE_FIX", "NEEDS_CLARIFICATION", "NO_DEFECT_FOUND"]),
  rootCause: z.string(),
  explanation: z.string(),
  edits: z.array(
    z.strictObject({
      target: z.enum(targets),
      before: z.string(),
      after: z.string(),
    }),
  ),
});
export const digest = (text) => createHash("sha256").update(text).digest("hex");
function check(condition) {
  if (!condition) throw Error("Invalid patch");
}
const js = (source) =>
  parse(source, { ecmaVersion: "latest", sourceType: "module" });
// Derive ranges from the trusted source. Agent output never supplies paths or offsets.
export function locations(files) {
  const cart = files["cart.js"];
  const functions = js(cart)
    .body.map((n) => n.declaration)
    .filter((n) => n?.type === "FunctionDeclaration");
  const body = (name) => functions.find((f) => f.id.name === name).body.body;
  const result = (name) =>
    body(name).find((n) => n.type === "ReturnStatement").argument;
  const slots = {};
  function add(name, { start, end }, file = "cart.js") {
    slots[name] = { file, start, end, before: files[file].slice(start, end) };
  }
  add(
    "count",
    body("summary")
      .flatMap((n) => n.declarations ?? [])
      .find((n) => n.id.name === "count").init.arguments[0].body,
  );
  add("subtotal", result("calculateSubtotal").arguments[0].body);
  add("discount", result("calculateDiscount"));
  add("shipping", result("calculateShipping"));
  add(
    "net",
    body("summary")
      .flatMap((n) => n.declarations ?? [])
      .find((n) => n.id.name === "net").init,
  );
  add(
    "total",
    result("summary").properties.find((n) => n.key.name === "total").value,
  );
  const block = /^\.primary\s*\{[^}]*\}/m.exec(files["shop.css"]);
  for (const [target, key] of [
    ["checkoutText", "color"],
    ["checkoutBackground", "background"],
  ]) {
    const match = new RegExp("\\b" + key + "\\s*:\\s*([^;]+);", "d").exec(
      block[0],
    );
    const [start, end] = match.indices[1];
    add(
      target,
      { start: block.index + start, end: block.index + end },
      "shop.css",
    );
  }
  return slots;
}

const allowed = {
  count: ["n", "p.quantity"],
  subtotal: ["total", "item.price", "item.quantity"],
  discount: ["subtotal", "applied"],
  shipping: ["net", "threshold"],
  net: ["subtotal", "discount"],
  total: ["net", "shipping"],
};
function arithmetic(node, names) {
  switch (node.type) {
    case "Literal":
      return (
        Number.isSafeInteger(node.value) &&
        node.value >= 0 &&
        node.value <= 500000
      );
    case "Identifier":
      return names.includes(node.name);
    case "MemberExpression":
      return (
        !node.computed &&
        node.object.type === "Identifier" &&
        names.includes(node.object.name + "." + node.property.name)
      );
    case "ConditionalExpression":
      return [node.test, node.consequent, node.alternate].every((n) =>
        arithmetic(n, names),
      );
    case "BinaryExpression":
    case "LogicalExpression":
      return (
        [
          "+",
          "-",
          "*",
          "/",
          "===",
          "!==",
          "<",
          ">",
          "<=",
          ">=",
          "||",
          "&&",
        ].includes(node.operator) &&
        arithmetic(node.left, names) &&
        arithmetic(node.right, names)
      );
    case "CallExpression": {
      const c = node.callee;
      return (
        c.type === "MemberExpression" &&
        !c.computed &&
        c.object.name === "Math" &&
        ["round", "min", "max"].includes(c.property.name) &&
        node.arguments.length > 0 &&
        node.arguments.every((n) => arithmetic(n, names))
      );
    }
    default:
      return false;
  }
}
function validateExpression(target, text) {
  if (target.startsWith("checkout"))
    return check(
      /^(?:#(?:[a-f\d]{3}|[a-f\d]{6})|white|black|var\(--blue\))$/i.test(text),
    );
  check(!/\/\*|\/\/|[;{}\\]/.test(text));
  const expr = js("(" + text + ")").body;
  check(expr.length === 1 && arithmetic(expr[0].expression, allowed[target]));
  check(allowed[target].every((name) => text.includes(name)));
}
export function validatePatch(files, raw) {
  const result = responseSchema.parse(raw);
  const { decision, edits, rootCause, explanation } = result;
  check(
    explanation.trim() && explanation.length <= 500 && rootCause.length <= 500,
  );
  if (decision !== "PROPOSE_FIX") {
    check(!edits.length);
    return { result };
  }
  check(
    rootCause.trim() &&
      edits.length > 0 &&
      edits.length <= 3 &&
      new Set(edits.map((e) => e.target)).size === edits.length,
  );
  const slots = locations(files);
  const candidate = { ...files };
  const changes = edits.map(({ target, before, after }) => {
    const slot = slots[target];
    check(
      slot.before === before &&
        after.length <= 240 &&
        before.replace(/\s/g, "") !== after.replace(/\s/g, ""),
    );
    validateExpression(target, after);
    return { ...slot, target, after };
  });
  for (const { file, start, end, after } of changes.sort(
    (a, b) => b.start - a.start,
  )) {
    const source = candidate[file];
    candidate[file] = source.slice(0, start) + after + source.slice(end);
  }
  const updated = locations(candidate);
  for (const { target, after } of changes)
    check(updated[target].before === after);
  return {
    result,
    candidate,
    patch: {
      base: Object.fromEntries(
        Object.entries(files).map(([name, text]) => [name, digest(text)]),
      ),
      edits: changes.map(({ file, target, before, after }) => ({
        file,
        target,
        before,
        after,
      })),
    },
  };
}
