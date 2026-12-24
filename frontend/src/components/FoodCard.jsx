export default function FoodCard({ dish: d, run, busy }) {
  return (
    <article>
      <small>
        {d.veg_type} · ★ {d.rating}
      </small>
      <h3>{d.name}</h3>
      <p>
        {d.prep_minutes} min prep · Spice {d.spice_level}/5
      </p>
      <p>Allergens · {d.allergens.join(", ") || "None listed"}</p>
      <button
        disabled={busy}
        onClick={() =>
          run("add_to_cart", { dish_id: d.id, quantity: 1 }, "Add " + d.name)
        }
      >
        ＋ Add · ₹{d.price}
      </button>
    </article>
  );
}
