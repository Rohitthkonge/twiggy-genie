import { useState, useEffect } from "react";
import { ShoppingBag, RefreshCw } from "lucide-react";
export default function Cart({
  cart,
  preview: p,
  order: o,
  run,
  dismiss,
  busy,
  remove,
  add,
}) {
  const items = p?.items || cart?.items || [];
  const total = p?.total ?? cart?.total;
  return (
    <aside className="cart">
      <header>
        <h2>
          <ShoppingBag size={21} /> Your cart
        </h2>
        <button
          disabled={busy}
          aria-label="Refresh cart"
          onClick={() => run("view_cart")}
        >
          <RefreshCw size={15} />
        </button>
      </header>
      {!cart ? (
        <p>Refresh to check your cart.</p>
      ) : !items.length ? (
        o ? null : (
          <section className="empty">
            <ShoppingBag size={36} />
            <h3>Your cart is empty</h3>
            <p>Add a dish from a menu to get started.</p>
          </section>
        )
      ) : (
        <>
          {items.map((d) => (
            <div className="row" key={d.dish_id}>
              <div>
                {d.name}
                <p>
                  {d.quantity} × ₹{d.price}
                </p>
              </div>
              <b>₹{d.subtotal}</b>
              {remove && !p && (
                <>
                  <button disabled={busy} onClick={() => add(d.dish_id)}>
                    +1
                  </button>
                  <button disabled={busy} onClick={() => remove(d.dish_id)}>
                    Remove
                  </button>
                </>
              )}
            </div>
          ))}
          <section>
            <h3 className="row">
              Total <b>₹{total}</b>
            </h3>
            <progress value={Math.min(total, cart.budget)} max={cart.budget} />
            <p>
              ₹{Math.abs(cart.budget - total)}{" "}
              {total > cart.budget ? "over budget" : "remaining"} · ₹
              {cart.budget} budget
            </p>
          </section>
          {p ? (
            <section className="panel">
              <small>{p.extra ? "SECOND APPROVAL" : "REVIEW ORDER"}</small>
              <p>
                {p.address || p.city} · {p.eta_minutes} min
              </p>
              {p.extra && (
                <strong>Over ₹2,000. Confirm again to place this order.</strong>
              )}
              {p.over_budget && (
                <em>This exceeds your budget by ₹{total - p.budget}.</em>
              )}
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  run("place_order", { confirmation_id: p.confirmation_id })
                }
              >
                {p.extra
                  ? "Confirm again"
                  : p.requires_extra_confirmation
                    ? "Continue"
                    : "Place test order"}{" "}
                · ₹{total}
              </button>
              <button disabled={busy} onClick={dismiss}>
                Go back
              </button>
            </section>
          ) : (
            <button
              className="primary"
              disabled={busy}
              onClick={() => run("preview_order")}
            >
              Review order →
            </button>
          )}
        </>
      )}
      {o && <Tracker key={o.order_id} order={o} run={run} busy={busy} />}
    </aside>
  );
}

const stages = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];
const labels = [
  "Placed",
  "Accepted",
  "Preparing",
  "Out for delivery",
  "Delivered",
];
const clock = (date) =>
  date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

export function Tracker({ order: o, run, busy }) {
  const [checked, setChecked] = useState(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const index = stages.indexOf(o.status);
  const cancelled = o.status === "CANCELLED";
  const active = !cancelled && o.status !== "DELIVERED";
  const arrival = Date.parse(o.created_at) + Number(o.eta_minutes) * 60000;
  async function check() {
    if (busy || pending) return;
    setPending(true);
    const ok = await run("track_order", { order_id: o.order_id });
    if (ok) setChecked(new Date());
    setFailed(!ok);
    setPending(false);
  }
  useEffect(() => {
    if (!checked || failed || !active || busy || pending) return;
    const timer = setTimeout(() => {
      if (!document.hidden) check();
    }, 15000);
    const onVisible = () => {
      if (!document.hidden) check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [checked, failed, active, busy, pending, run]);
  return (
    <section className="panel">
      <small>
        LATEST ORDER · ₹{o.total} · #{o.order_id.slice(0, 8)}
      </small>
      <strong aria-live="polite">
        {cancelled ? "Order cancelled" : labels[index] || o.status}
      </strong>
      {active && Number.isFinite(arrival) && (
        <span>
          Estimated arrival ·{" "}
          {new Date(arrival).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      )}
      {checked && !cancelled && (
        <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {labels.map((label, i) => (
            <li
              key={label}
              aria-current={i === index ? "step" : undefined}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "5px 0",
                fontSize: 14,
                color: i > index ? "#766f64" : "#29221b",
                fontWeight: i === index ? 750 : 450,
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  display: "grid",
                  placeItems: "center",
                  width: 20,
                  height: 20,
                  borderRadius: "100%",
                  background: i <= index ? "#ba3906" : "#eeeae4",
                  color: "white",
                }}
              >
                {i < index || (i === 4 && index === 4)
                  ? "✓"
                  : i === index
                    ? "●"
                    : ""}
              </span>
              {label}
            </li>
          ))}
        </ol>
      )}
      {o.items?.map((item, i) => (
        <span key={i}>
          {item.quantity} × {item.name}
        </span>
      ))}
      <div role="status" style={{ fontSize: 13, lineHeight: 1.5 }}>
        {pending
          ? "Checking order…"
          : failed
            ? "Couldn’t refresh. Last known status shown. Check the error above and retry."
            : checked && !cancelled
              ? "Checked at " +
                clock(checked) +
                (active ? " · Refreshes every 15 seconds" : "")
              : null}
      </div>
      {active && (
        <button disabled={busy || pending} onClick={check}>
          {pending ? "Checking…" : checked ? "Refresh tracking" : "Track order"}
        </button>
      )}
      {["PLACED", "ACCEPTED"].includes(o.status) && (
        <button
          disabled={busy || pending}
          onClick={() => {
            if (window.confirm("Cancel this simulated order?"))
              run("cancel_order", { order_id: o.order_id });
          }}
        >
          Cancel order
        </button>
      )}
    </section>
  );
}
