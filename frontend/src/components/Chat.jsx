import { useEffect, useRef } from "react";
import { ArrowUp, Utensils } from "lucide-react";
import FoodCard from "./FoodCard";
export default function Chat({ feed, run, busy, error }) {
  const end = useRef(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [feed, error]);
  function search(q) {
    run(
      "search_restaurants",
      q ? { cuisine: q, open_only: true } : { open_only: true },
      q || "All open restaurants",
    );
  }
  return (
    <main className="chat">
      <header>
        <strong>Discover</strong>
        <span>Simulated orders</span>
      </header>
      <div className="feed">
        {!feed.length && (
          <section className="intro">
            <Utensils size={40} color="#ff9359" />
            <h1>
              What’s on
              <br />
              your <em>mind?</em>
            </h1>
            <p>Pick a cuisine to explore open restaurants near you.</p>
            <div className="chips">
              {["South Indian", "North Indian", "Chinese", ""].map((c) => (
                <button key={c} disabled={busy} onClick={() => search(c)}>
                  {c || "Browse all"} ↗
                </button>
              ))}
            </div>
          </section>
        )}
        {feed.map((m, i) =>
          m.user ? (
            <div key={i} className="bubble">
              {m.user}
            </div>
          ) : (
            <section key={i}>
              <h3>{m.text}</h3>
              {m.restaurants?.map((r) => (
                <button
                  key={r.id}
                  disabled={busy}
                  className="row"
                  onClick={() =>
                    run("get_menu", { restaurant_id: r.id }, r.name)
                  }
                >
                  <div>
                    {r.name}
                    <p>{r.cuisine}</p>
                  </div>
                  <em>★ {r.rating} →</em>
                </button>
              ))}
              {m.dishes && (
                <div className="grid">
                  {m.dishes.map((d) => (
                    <FoodCard key={d.id} dish={d} busy={busy} run={run} />
                  ))}
                </div>
              )}
            </section>
          ),
        )}
        <div ref={end} />
      </div>
      {error && <p role="alert">{error}</p>}
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          search(e.currentTarget.elements.cuisine.value.trim());
          e.currentTarget.reset();
        }}
      >
        <input
          name="cuisine"
          aria-label="Cuisine"
          placeholder={
            busy ? "Checking…" : "Search by cuisine, e.g. South Indian"
          }
          disabled={busy}
        />
        <button className="primary" disabled={busy} aria-label="Search">
          <ArrowUp />
        </button>
      </form>
    </main>
  );
}
