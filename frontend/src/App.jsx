import {
  Routes,
  Route,
  Link,
  NavLink,
  useLocation,
  useNavigate,
  Navigate,
} from "react-router-dom";
import { Tracker } from "./components/Cart";
import Genie from "./pages/Genie";
import { useState, useEffect } from "react";
import {
  Soup,
  MapPin,
  ShoppingBag,
  Sparkles,
  ArrowRight,
  CircleUser,
  Home,
  Compass,
  ReceiptText,
} from "lucide-react";
import { request } from "./services/api";
import Login from "./pages/Login";
import Cart from "./components/Cart";
import ToolTrace from "./components/ToolTrace";

const categories = [
  ["South Indian", ["South Indian"]],
  ["Breakfast", ["South Indian", "North Indian", "Street Food", "Healthy"]],
  ["North Indian", ["North Indian"]],
  ["Fast Food", ["Street Food", "Chinese"]],
  ["Ice Cream & Desserts", ["Desserts"]],
  ["All cuisines", []],
];
const breakfast = /idli|vada|dosa|upma|paratha|chole|sprouts|pav bhaji/i;
function restore() {
  try {
    return JSON.parse(sessionStorage.getItem("twiggyGuest")) || [];
  } catch {
    return [];
  }
}
export default function App() {
  const [client, login] = useState(null);
  const [city, location] = useState("Bengaluru");
  const [guest, save] = useState(restore);
  const go = useNavigate(),
    path = useLocation().pathname;
  const [history, remember] = useState([]);
  const [rating, rate] = useState(0);
  const [limit, cap] = useState("");
  const [notice, notify] = useState("");
  const profile = client?.profile;
  useEffect(() => {
    window.scrollTo(0, 0);
    fail("");
    search("");
    if (path !== "/checkout") setPreview(null);
  }, [path]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 2300);
    return () => clearTimeout(timer);
  }, [notice]);
  const cat = Number(
    path.match(/^\/(?:explore|restaurant\/[^/]+)\/([0-5])$/)?.[1] ?? 5,
  );
  const selected = path.split("/")[2];
  const choose = (n) => go("/explore/" + n);
  function record(data, key = profile.id) {
    const next = [
      data,
      ...history.filter((h) => h.order_id !== data.order_id),
    ].slice(0, 25);
    remember(next);
    try {
      localStorage.setItem(
        "twiggyOrders:" + key,
        JSON.stringify(
          next.map(({ order_id, total, status }) => ({
            order_id,
            total,
            status,
          })),
        ),
      );
    } catch {}
  }

  const [places, list] = useState([]);

  const [menu, items] = useState([]);
  const [q, search] = useState("");
  const [veg, filter] = useState(false);
  const [loading, load] = useState(false);
  const [problem, warn] = useState("");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [cart, setCart] = useState(null);
  const [preview, setPreview] = useState(null);

  const [trace, log] = useState([]);
  const [reload, retry] = useState(0);
  const area = client?.profile.city || city;
  const track = (name, ok) =>
    log((prev) => [{ name, ok }, ...prev].slice(0, 8));
  useEffect(() => {
    sessionStorage.setItem("twiggyGuest", JSON.stringify(guest));
  }, [guest]);
  useEffect(() => {
    let active = true;
    list([]);
    items([]);
    warn("");
    load(true);
    const task = client
      ? client.call("search_restaurants", { open_only: true })
      : request(
          "/api/restaurants?open_only=true&city=" + encodeURIComponent(area),
        );
    task
      .then((rows) => {
        if (!active) return;
        if (client) track("search_restaurants", true);
        list(rows.filter((r) => r.city === area && r.is_open));
      })
      .catch((e) => {
        if (active) warn(e.message);
      })
      .finally(() => {
        if (active) load(false);
      });
    return () => {
      active = false;
    };
  }, [client, area, reload]);
  const restaurants = places.filter(
    (r) => cat === 5 || categories[cat][1].includes(r.cuisine),
  );
  const restaurant =
    path.startsWith("/restaurant/") && places.find((r) => r.id === selected);
  const id = restaurant?.id;
  useEffect(() => {
    let active = true;
    items([]);
    if (!id) return;
    warn("");
    load(true);
    const task = client
      ? client.call("get_menu", { restaurant_id: id })
      : request("/api/restaurants/" + encodeURIComponent(id) + "/menu");
    task
      .then((rows) => {
        if (!active) return;
        if (client) track("get_menu", true);
        items(rows);
      })
      .catch((e) => {
        if (active) warn(e.message);
      })
      .finally(() => {
        if (active) load(false);
      });
    return () => {
      active = false;
    };
  }, [id, client, reload]);
  const dishes = menu.filter(
    (d) =>
      d.restaurant_id === id &&
      (cat !== 1 || breakfast.test(d.name)) &&
      (!limit || d.price <= Number(limit)) &&
      (!veg || d.veg_type === "veg") &&
      d.name.toLowerCase().includes(q.toLowerCase().trim()),
  );
  function change(d, delta) {
    save((prev) => {
      const quantity = (prev.find((x) => x.id === d.id)?.quantity || 0) + delta;
      if (quantity > 50) return prev;
      if (quantity <= 0) return prev.filter((x) => x.id !== d.id);
      return [
        ...prev.filter((x) => x.id !== d.id),
        {
          id: d.id,
          name: d.name,
          price: d.price,
          city: d.city || area,
          quantity,
        },
      ];
    });
  }
  async function run(name, args = {}, session = client) {
    if (busy) return;
    wait(true);
    fail("");
    if (["view_cart", "add_to_cart", "preview_order"].includes(name))
      setPreview(null);
    try {
      const data = await session.call(name, args);
      track(name, true);
      if (name === "view_cart" || name === "add_to_cart") setCart(data);
      else if (name === "preview_order") setPreview(data);
      else if (
        name === "place_order" &&
        data.status === "EXTRA_CONFIRMATION_REQUIRED"
      ) {
        setPreview({
          ...preview,
          confirmation_id: data.confirmation_id,
          extra: true,
        });
      } else {
        record(data);
        if (name === "place_order") {
          setPreview(null);
          go("/track/" + data.order_id);
        }
        if (name === "place_order")
          setCart({ items: [], total: 0, budget: session.profile.budget });
      }
      if (name === "preview_order") go("/checkout");
      if (name === "add_to_cart") notify("Added to cart");
      return true;
    } catch (e) {
      track(name, false);
      fail(e.message);
      return false;
    } finally {
      wait(false);
    }
  }
  function connect(c) {
    login(c);
    try {
      remember(
        JSON.parse(localStorage.getItem("twiggyOrders:" + c.profile.id)) || [],
      );
    } catch {
      remember([]);
    }
    go(guest.length ? "/cart" : "/");
    search("");
    run("view_cart", {}, c);
  }
  function logout() {
    login(null);
    setCart(null);

    setPreview(null);
    log([]);
    fail("");
    remember([]);
    go("/");
    save([]);
  }
  const count = [...guest, ...(cart?.items || [])].reduce(
    (s, d) => s + d.quantity,
    0,
  );
  async function remove(id) {
    wait(true);
    fail("");
    setPreview(null);
    try {
      setCart(await client.remove(id));
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  async function update(e) {
    e.preventDefault();
    const { budget, address, diet, allergens } = Object.fromEntries(
      new FormData(e.target),
    );
    wait(true);
    try {
      const result = await client.update({
        city: area,
        diet,
        budget: Number(budget),
        address,
        allergens: allergens
          .split(",")
          .map((x) => x.trim().toLowerCase())
          .filter(Boolean),
        lat: address === profile.address ? profile.lat : null,
        lng: address === profile.address ? profile.lng : null,
      });
      login({ ...client, profile: result });
      setPreview(null);
      notify("Profile updated");
      setCart(await client.call("view_cart"));
      fail("");
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  function add(d) {
    if (client) return run("add_to_cart", { dish_id: d.id, quantity: 1 });
    change(d, 1);
    notify("Added to cart");
  }
  const visible = restaurants.filter(
    (r) =>
      r.rating >= rating &&
      [r.name, r.cuisine]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const grid = (rows, n = 5) => (
    <div className="grid">
      {rows.map((r) => {
        const pic =
          {
            "South Indian": 0,
            "North Indian": 2,
            "Street Food": 3,
            Desserts: 4,
          }[r.cuisine] ?? 5;
        return (
          <Link
            className="place"
            key={r.id}
            to={"/restaurant/" + r.id + "/" + n}
          >
            <div className={"cover p" + (n === 1 ? 1 : pic)}>
              <b>★ {r.rating}</b>
            </div>
            <div>
              <h3>
                {r.name}
                <ArrowRight size={17} />
              </h3>
              <p>
                {r.cuisine} · {"₹".repeat(r.price_band || 1)} · Open
              </p>
            </div>
          </Link>
        );
      })}
    </div>
  );
  const filterBar = (
    <div className="filters">
      <input
        type="search"
        placeholder="Search this menu"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      <input
        type="number"
        min="1"
        placeholder="Max price ₹"
        value={limit}
        onChange={(e) => cap(e.target.value)}
      />
      <label>
        <input
          type="checkbox"
          checked={veg}
          onChange={(e) => filter(e.target.checked)}
        />{" "}
        Veg only
      </label>
    </div>
  );
  const cards = (rows) => (
    <div className="dishes">
      {rows.map((d) => (
        <article key={d.id}>
          <small>
            {d.veg_type} · ★ {d.rating}
          </small>
          <h3>{d.name}</h3>
          <p>
            {d.restaurant || ""} {d.prep_minutes} min prep · Spice{" "}
            {d.spice_level}/5
          </p>
          <p>Allergens · {d.allergens?.join(", ") || "None listed"}</p>
          <header>
            <b>₹{d.price}</b>
            <button disabled={busy} onClick={() => add(d)}>
              + Add
            </button>
          </header>
        </article>
      ))}
    </div>
  );
  const auth = (
    <Link className="btn primary" to="/login">
      Sign in or create account
    </Link>
  );
  const orders = (
    <>
      {!client ? (
        auth
      ) : !history.length ? (
        <p>No orders placed in this browser yet.</p>
      ) : (
        history.map((o) => (
          <Link key={o.order_id} className="panel" to={"/track/" + o.order_id}>
            <header>
              <b>
                #{o.order_id.slice(0, 8)} · ₹{o.total}
              </b>
              {o.status.replaceAll("_", " ")} →
            </header>
          </Link>
        ))
      )}
    </>
  );
  const current = history.find((o) => o.order_id === selected);
  const cartPage = (
    <div className="narrow">
      <h1>
        Your <em>cart</em>
      </h1>
      {guest.length > 0 && (
        <section className="panel">
          <small>Guest selections</small>
          {guest.map((d) => (
            <div className="line" key={d.id}>
              <b>{d.name}</b>
              <header>
                <button disabled={busy} onClick={() => change(d, -1)}>
                  −
                </button>
                {d.quantity}
                <button
                  disabled={busy || d.quantity >= 50}
                  onClick={() => change(d, 1)}
                >
                  +
                </button>
                <b>₹{d.quantity * d.price}</b>
              </header>
              {client && (
                <button
                  disabled={busy || area !== d.city}
                  onClick={async () => {
                    if (
                      await run("add_to_cart", {
                        dish_id: d.id,
                        quantity: d.quantity,
                      })
                    )
                      change(d, -d.quantity);
                  }}
                >
                  {area === d.city
                    ? "Add to account cart"
                    : "Only available in " + d.city}
                </button>
              )}
            </div>
          ))}
          <b>
            Guest subtotal · ₹
            {guest.reduce((a, d) => a + d.quantity * d.price, 0)}
          </b>
          {!client ? (
            <Link className="primary btn" to="/login">
              Sign in to checkout
            </Link>
          ) : (
            <p>
              Only items added to your account cart go to checkout. Your profile
              preferences will be checked.
            </p>
          )}
        </section>
      )}
      {!client && !guest.length && <p>Your cart is empty.</p>}
      {client && (
        <Cart
          cart={cart}
          run={run}
          busy={busy}
          remove={remove}
          add={(id) => run("add_to_cart", { dish_id: id, quantity: 1 })}
        />
      )}
      <Link to="/explore">← Browse more food</Link>
    </div>
  );
  const status = loading ? (
    <p>Finding food…</p>
  ) : problem ? (
    <button onClick={() => retry(reload + 1)}>{problem} · Retry</button>
  ) : null;
  return (
    <div className="store">
      <nav>
        <Link to="/" className="brand">
          <Soup color="#d44813" />
          Twiggy <em>Genie</em>
        </Link>
        <div className="city">
          <MapPin size={16} />
          {client ? (
            area
          ) : (
            <select
              aria-label="City"
              value={city}
              onChange={(e) => {
                location(e.target.value);
                go("/");
              }}
            >
              {[
                "Bengaluru",
                "Mumbai",
                "Delhi",
                "Hyderabad",
                "Pune",
                "Chennai",
              ].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          )}
        </div>
        <div className="links">
          {[
            ["/", "Home", Home],
            ["/explore", "Explore", Compass],
            ["/genie", "Ask Genie", Sparkles],
            ["/orders", "Orders", ReceiptText],
          ].map(([to, label, Icon]) => (
            <NavLink key={to} to={to}>
              <Icon size={17} />
              {label}
            </NavLink>
          ))}
        </div>
        <Link className="account" to={client ? "/profile" : "/login"}>
          <CircleUser size={20} />
          {client ? "Profile" : "Sign in"}
        </Link>
        <Link className="primary btn" to="/cart">
          <ShoppingBag size={17} />
          Cart · {count}
        </Link>
      </nav>
      {error && <p role="alert">{error}</p>}
      {notice && (
        <Link
          className="toast"
          role="status"
          to={notice.startsWith("Added") ? "/cart" : "/profile"}
        >
          {notice} →
        </Link>
      )}
      <div key={path} className="page">
        <Routes>
          <Route
            path="/"
            element={
              <>
                <section className="hero">
                  <div>
                    <small>FOOD DELIVERY · {area}</small>
                    <h1>
                      What are you
                      <br />
                      <em>craving?</em>
                    </h1>
                    <p>Pick your favourite or let Genie find something new.</p>
                    <Link className="primary btn" to="/genie">
                      <Sparkles size={18} /> Ask Genie
                    </Link>
                  </div>
                </section>
                <header className="title">
                  <h2>What's on your mind?</h2>
                  <Link to="/explore">Explore all →</Link>
                </header>
                <div className="categories">
                  {categories.map(([title], i) => (
                    <button key={title} onClick={() => choose(i)}>
                      <div className={"photo p" + i} />
                      {title}
                    </button>
                  ))}
                </div>
                <header className="title">
                  <h2>Top rated in {area}</h2>
                  <Link to="/explore">View all →</Link>
                </header>
                {status || grid(places.slice(0, 4))}
              </>
            }
          />
          <Route
            path="/explore/:category?"
            element={
              <>
                <h1>
                  Explore <em>{area}</em>
                </h1>
                <div className="filters">
                  <input
                    type="search"
                    placeholder="Restaurant or cuisine"
                    value={q}
                    onChange={(e) => search(e.target.value)}
                  />
                  <select
                    aria-label="Rating"
                    value={rating}
                    onChange={(e) => rate(Number(e.target.value))}
                  >
                    {[0, 3.5, 4, 4.5].map((x) => (
                      <option key={x} value={x}>
                        {x ? x + " stars & up" : "All ratings"}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="choices">
                  {categories.map(([title], i) => (
                    <button
                      key={title}
                      aria-pressed={i === cat}
                      onClick={() => choose(i)}
                    >
                      {title}
                    </button>
                  ))}
                </div>
                {cat === 4 && (
                  <p>
                    Local desserts only. Ice cream is unavailable in this
                    catalogue.
                  </p>
                )}
                {status ||
                  (visible.length ? (
                    grid(visible, cat)
                  ) : (
                    <p>No open restaurants match these filters.</p>
                  ))}
              </>
            }
          />
          <Route
            path="/restaurant/:id/:category?"
            element={
              <>
                <Link to={"/explore/" + cat}>← Explore</Link>
                <h1>{restaurant?.name || "Menu"}</h1>
                <p>
                  {restaurant?.cuisine} · {area}{" "}
                  {cat === 1 ? " · Breakfast" : ""}
                </p>
                {filterBar}
                {status ||
                  (dishes.length ? (
                    cards(dishes)
                  ) : (
                    <p>
                      No matching dishes. Check your filters or choose another
                      restaurant.
                    </p>
                  ))}
              </>
            }
          />
          <Route path="/cart" element={cartPage} />
          <Route
            path="/checkout"
            element={
              client && preview ? (
                <div className="narrow">
                  <h1>Checkout</h1>
                  <p>
                    Simulated delivery ·{" "}
                    {preview.address || "City centre estimate"} · {area}
                  </p>
                  <Link to="/profile">Edit delivery details</Link>
                  <Cart
                    preview={preview}
                    cart={cart}
                    busy={busy}
                    run={run}
                    dismiss={() => go("/cart")}
                  />
                </div>
              ) : (
                <Link to="/cart">Review your cart →</Link>
              )
            }
          />
          <Route
            path="/orders"
            element={
              <div className="narrow">
                <h1>Orders</h1>
                <p>
                  Recent orders on this browser · Open one to refresh its
                  status.
                </p>
                {orders}
              </div>
            }
          />
          <Route
            path="/track/:id"
            element={
              <div className="narrow">
                <Link to="/orders">← Orders</Link>
                <h1>
                  Order <em>tracking</em>
                </h1>
                {current ? (
                  <Tracker
                    key={current.order_id}
                    order={current}
                    run={run}
                    busy={busy}
                  />
                ) : client ? (
                  <p>Order missing from this browser.</p>
                ) : (
                  auth
                )}
              </div>
            }
          />
          <Route
            path="/profile"
            element={
              profile ? (
                <div className="narrow">
                  <h1>{profile.name}</h1>
                  <p>
                    {area} · {profile.email}
                  </p>
                  <form className="panel" onSubmit={update}>
                    <label>
                      Delivery address
                      <input name="address" defaultValue={profile.address} />
                    </label>
                    <label>
                      Diet
                      <select name="diet" defaultValue={profile.diet}>
                        {["veg", "jain", "eggetarian", "nonveg"].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Allergens, comma separated
                      <input
                        name="allergens"
                        defaultValue={profile.allergens?.join(", ")}
                      />
                    </label>
                    <label>
                      Budget ₹
                      <input
                        required
                        name="budget"
                        type="number"
                        min="1"
                        defaultValue={profile.budget}
                      />
                    </label>
                    <button disabled={busy} className="primary">
                      Save changes
                    </button>
                  </form>
                  <Link to="/orders">Order history →</Link>
                  <button disabled={busy} onClick={logout}>
                    Sign out
                  </button>
                </div>
              ) : (
                auth
              )
            }
          />
          <Route
            path="/login"
            element={
              client ? (
                <Link to="/profile">Profile</Link>
              ) : (
                <div className="sheet">
                  <Login city={area} onConnect={connect} />
                </div>
              )
            }
          />
          <Route
            path="/genie"
            element={
              <Genie
                key={area}
                places={places}
                client={client}
                cards={cards}
                track={track}
                status={status}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </div>
      {path !== "/genie" && (
        <Link className="float" aria-label="Ask Genie" to="/genie">
          <Sparkles />
        </Link>
      )}
      <footer>
        Simulated orders · Photos illustrate cuisines. Check individual dishes
        for allergens.
        {client && (
          <details>
            <summary>MCP activity</summary>
            <ToolTrace trace={trace} />
          </details>
        )}
      </footer>
    </div>
  );
}
