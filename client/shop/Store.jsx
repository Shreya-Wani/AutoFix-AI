import { useState, useEffect, useRef } from "react";
import {
  ShoppingBag,
  Minus,
  Plus,
  Trash2,
  Truck,
  ArrowRight,
  ArrowLeft,
  Tag,
  X,
  Check,
  PackageCheck,
  Activity,
} from "lucide-react";
import {
  catalog,
  coupon,
  initial,
  limit,
  restore,
  quantity,
  summary,
  threshold,
  money,
} from "./cart";
import Product from "./Product";
const key = "autofix.cart.v1";
function load() {
  try {
    return restore(localStorage.getItem(key));
  } catch {
    return initial;
  }
}
export default function Store({ Reporter }) {
  const [cart, set] = useState(load);
  const [page, show] = useState("Cart");
  const [code, type] = useState("");
  const [error, warn] = useState("");
  const [saved, persist] = useState(true);
  const dialog = useRef(null);
  const { lines, count, subtotal, discount, shipping, total, remaining } =
    summary(cart);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(cart));
      persist(true);
    } catch {
      persist(false);
    }
  }, [cart]);
  function update(id, n) {
    set((s) => quantity(s, id, n));
    warn("");
    type("");
  }
  function apply(e) {
    e.preventDefault();
    if (code.trim().toUpperCase() !== coupon)
      return warn("Invalid code. Try SAVE10.");
    set({ ...cart, applied: true });
    warn("");
    type("");
  }
  return (
    <>
      <header>
        <div className="wrap bar">
          <button className="logo" onClick={() => show("Shop")}>
            <span className="mark">
              <Activity size={23} />
            </span>
            AutoFix <em>AI</em>
          </button>
          <nav>
            {["Shop", "Cart"].map((name) => (
              <button
                key={name}
                aria-current={page === name ? "page" : undefined}
                onClick={() => show(name)}
              >
                {name === "Cart" && <ShoppingBag size={17} />}
                {name}
                {name === "Cart" && <b>{count}</b>}
              </button>
            ))}
          </nav>
          <Reporter page={page} />
        </div>
      </header>
      <main className="wrap">
        {!saved && (
          <p role="alert">
            Storage unavailable. Changes only last until reload.
          </p>
        )}
        {page === "Shop" ? (
          <>
            <h1>Shop essentials</h1>
            <div className="gridShop">
              {catalog.map((p) => (
                <article key={p.id}>
                  <Product product={p} />
                  <h2>{p.name}</h2>
                  <p>
                    {p.color} · {money(p.price)}
                  </p>
                  <button
                    className="primary"
                    disabled={cart.items[p.id] === limit}
                    onClick={() => update(p.id, (cart.items[p.id] || 0) + 1)}
                  >
                    <Plus /> Add to cart{" "}
                    {cart.items[p.id] ? "(" + cart.items[p.id] + ")" : ""}
                  </button>
                </article>
              ))}
            </div>
          </>
        ) : (
          <>
            <h1>
              Shopping cart{" "}
              <small>
                {count} {count === 1 ? "item" : "items"}
              </small>
            </h1>
            {!count ? (
              <section className="empty">
                <ShoppingBag size={40} />
                <h2>Your cart is empty</h2>
                <button className="primary" onClick={() => show("Shop")}>
                  Browse products <ArrowRight />
                </button>
              </section>
            ) : (
              <div className="layout">
                <section aria-label="Cart items">
                  <div className="delivery">
                    <Truck />
                    <div>
                      {remaining ? (
                        <span>
                          Add <strong>{money(remaining)}</strong> more after
                          discounts for free shipping
                        </span>
                      ) : (
                        <span>
                          You qualify for <strong>free shipping!</strong>
                        </span>
                      )}
                      <div className="track">
                        <div
                          style={{
                            width: (1 - remaining / threshold) * 100 + "%",
                          }}
                        />
                      </div>
                    </div>
                  </div>
                  {lines.map((p) => (
                    <article className="line" key={p.id} aria-label={p.name}>
                      <Product product={p} />
                      <div className="details">
                        <h3>{p.name}</h3>
                        <p>{p.color}</p>
                        <span>{money(p.price)} each</span>
                      </div>
                      <div className="stepper">
                        <button
                          aria-label={"Decrease " + p.name}
                          disabled={p.quantity === 1}
                          onClick={() => update(p.id, p.quantity - 1)}
                        >
                          <Minus />
                        </button>
                        <strong>{p.quantity}</strong>
                        <button
                          aria-label={"Increase " + p.name}
                          disabled={p.quantity === limit}
                          onClick={() => update(p.id, p.quantity + 1)}
                        >
                          <Plus />
                        </button>
                      </div>
                      <strong className="amount">
                        {money(p.price * p.quantity)}
                      </strong>
                      <button
                        className="remove"
                        aria-label={"Remove " + p.name}
                        onClick={() => update(p.id, 0)}
                      >
                        <Trash2 />
                      </button>
                    </article>
                  ))}
                  <button className="back" onClick={() => show("Shop")}>
                    <ArrowLeft /> Continue shopping
                  </button>
                </section>
                <aside>
                  <h2>Order summary</h2>
                  <dl aria-live="polite">
                    <div>
                      <dt>Subtotal</dt>
                      <dd>{money(subtotal)}</dd>
                    </div>
                    <div>
                      <dt>Shipping</dt>
                      <dd className={!shipping ? "green" : ""}>
                        {shipping ? money(shipping) : "Free"}
                      </dd>
                    </div>
                    {discount > 0 && (
                      <div className="green">
                        <dt>Discount</dt>
                        <dd>−{money(discount)}</dd>
                      </div>
                    )}
                  </dl>
                  {cart.applied ? (
                    <button
                      className="applied"
                      onClick={() => set({ ...cart, applied: false })}
                    >
                      <Check /> SAVE10 applied <X />{" "}
                      <span className="sr-only">Remove coupon</span>
                    </button>
                  ) : (
                    <>
                      <form onSubmit={apply}>
                        <label>
                          <Tag />
                          <input
                            aria-label="Promo code"
                            placeholder="Promo code"
                            value={code}
                            onChange={(e) => {
                              type(e.target.value);
                              warn("");
                            }}
                          />
                        </label>
                        <button>Apply</button>
                      </form>
                      {error ? (
                        <p role="alert">{error}</p>
                      ) : (
                        <p className="hint">
                          Use{" "}
                          <button onClick={() => type(coupon)}>SAVE10</button>{" "}
                          for 10% off up to ₹500
                        </p>
                      )}
                    </>
                  )}
                  <div className="total">
                    Total <strong data-testid="total">{money(total)}</strong>
                  </div>
                  <button
                    className="primary"
                    onClick={() => dialog.current.showModal()}
                  >
                    Checkout <ArrowRight />
                  </button>
                  <p className="foot">
                    Free shipping on orders of ₹2,000 or more
                  </p>
                </aside>
              </div>
            )}
          </>
        )}
      </main>
      <dialog ref={dialog} aria-labelledby="review">
        <PackageCheck size={36} />
        <h2 id="review">Demo checkout</h2>
        <p>
          {count} items · {money(total)}
        </p>
        <p>No payment will be taken or order placed.</p>
        <button className="primary" onClick={() => dialog.current.close()}>
          Back to cart
        </button>
      </dialog>
    </>
  );
}
