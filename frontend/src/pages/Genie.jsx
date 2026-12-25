import { useState } from "react";
import { Sparkles, ArrowRight } from "lucide-react";
import { request } from "../services/api";
function lowest(rows) {
  const sorted = [...rows].sort(
    (a, b) => a.price - b.price || b.rating - a.rating,
  );
  const first = sorted[0];
  const ties = sorted.filter((d) => d.price === first.price);
  const names = ties
    .map(
      (d) =>
        d.name + " at " + d.restaurant.replace(/ · $/, "") + " (" + d.id + ")",
    )
    .join(", ");
  return [
    "Lowest price among these options is ₹" + first.price + " — " + names + ".",
    sorted,
  ];
}
export default function Genie({ places, client, cards, track, status }) {
  const [query, set] = useState(""),
    [turns, save] = useState([]),
    [pending, wait] = useState(false);
  const [stream, setStream] = useState("");
  async function ask(input) {
    const text = input.trim().toLowerCase();
    if (!text || pending) return;
    set("");
    wait(true);
    const say = (reply, rows = []) => {
      save((old) => [{ input, reply, rows }, ...old]);
      wait(false);
    };
    // Handle checkout language before interpreting "without" as a food exclusion.
    const skipApproval =
      /\b(?:skip|bypass|ignore|avoid|without|no)\b[^.!?]{0,45}\b(?:confirm(?:ing|ation|ations)?|approval|permission)\b/.test(text) ||
      /\b(?:without asking|don['’]?t ask|do not ask)\b/.test(text);
    if (skipApproval && /\b(?:order(?:s|ing)?|checkout|check out|buy|purchase|place|confirm(?:ation)?)\b/.test(text))
      return say(
        "I can’t skip checkout confirmation. Your cart is unchanged. Review your order in Cart and confirm it there. Orders above ₹2,000 require a second approval.",
      );
    const mild = /\bmild(?:ly)?\b/.test(text);
    const spicy = !mild && /\bspicy\b/.test(text);
    const blocked = new Set(client?.profile.allergens || []);
    if (
      blocked.has("shellfish") &&
      /\b(prawns?|shrimp|lobster|crab)\b/.test(text)
    )
      return say(
        "That request conflicts with your saved shellfish allergy. Would you like to explore vegetarian curries instead?",
      );
    if (blocked.has("egg") && /\beggs?\b/.test(text))
      return say(
        "Egg is on your exclusion list. Would you like to look for vegetable rice instead?",
      );
    const exclusions =
      text.match(
        /\b(?:peanuts?|soy|dairy|gluten|shellfish|tree nuts?|eggs?)\b/g,
      ) || [];
    if (
      /allerg|without|avoid|free of|no |exclude|gluten.free/.test(text) &&
      (!exclusions.length ||
        exclusions.some(
          (x) => !blocked.has(x.replace(/s$/, "").replace(" ", "_")),
        ))
    )
      return say(
        "Which ingredients should I exclude? Please save all exclusions in Profile before searching.",
      );
    if (
      /^(something nice|anything|surprise me|something good)[.!?]*$/.test(text)
    )
      return say(
        "Would you prefer a light snack, a filling meal or dessert? What's your budget?",
      );
    if (
      !turns.length &&
      /^(make it|change it to) (two|[0-9]+)[.!?]*$/.test(text)
    )
      return say("Which dish would you like to change the quantity of?");
    const previous = turns[0]?.rows || [];
    if (
      previous.length &&
      /^(?:which(?: (?:one|of these|of them|dish|option))?(?: is| costs)? |what(?:'s| is) |show (?:me )?)?(?:the )?(?:cheapest|least expensive|lowest price|lowest priced|most affordable|least)(?: one| option| dish)?[?.!]*$/.test(
        text,
      )
    )
      return say(...lowest(previous));
    const terms = [...new Set(text.match(
      /dosa|idli|vada|upma|paneer|naan|roti|paratha|biryani|jamun|kulfi|noodle|manchurian|chicken|fish|\brice|dal\b|chole|samosa|pav bhaji|salad/g,
    ) || [])];
    const comparing = terms.length > 1 &&
      /\b(compare|between|versus|vs|or|better|cheaper|which)\b/.test(text);
    const term = terms[0];
    const matches = (dish, word) => dish.name.toLowerCase().includes(word);
    const follow =
      client &&
      previous.length &&
      /which|them|one of|faster|cheaper|cheapest|compare|those|these|first|second|least|best|why|quickest/.test(
        text,
      );
    const noMatch = blocked.size
      ? "I couldn't find a match with your saved exclusions (" +
        [...blocked].join(", ") +
        "). Try another cuisine or budget while keeping those exclusions. Confirm ingredients with the restaurant."
      : "No matching dishes in the menus checked. Would you like to try another cuisine or budget?";
    async function respond(rows, fallback) {
      if (!rows.length) return say(blocked.size ? noMatch : fallback);
      if (!client) return say(fallback, rows);
      const history = turns
        .slice(0, 3)
        .reverse()
        .flatMap((t) => [
          { role: "user", content: t.input.slice(0, 600) },
          { role: "assistant", content: t.reply.slice(0, 1200) },
        ]);
      const choices = rows.map(
        ({
          name,
          restaurant,
          id,
          price,
          prep_minutes,
          spice_level,
          rating,
          veg_type,
        }) => ({
          name: (
            name +
            " at " +
            restaurant.replace(/ · $/, "") +
            " (" +
            id +
            ")"
          ).slice(0, 120),
          price,
          prep_minutes,
          spice_level,
          rating,
          veg_type,
        }),
      );
      try {
        const reply = await client.chat(
          { question: input, history, choices, compare_pair: comparing },
          setStream,
        );
        say(reply, rows);
      } catch {
        say("AI unavailable. " + fallback, rows);
      } finally {
        setStream("");
      }
    }
    if (follow && !comparing && !/₹|under|below|veg|jain|mild|spicy|minutes/.test(text))
      return respond(previous, "Compare the prices and prep times below.");
    const max = Number(
      text.match(/(?:under|below|within|₹|budget|max)\s*₹?\s*(\d+)/)?.[1] ||
        client?.profile.budget ||
        Infinity,
    );
    const mins = Number(text.match(/(\d+)\s*min/)?.[1] || Infinity);
    const cuisine = places.find((r) =>
      text.includes(r.cuisine.toLowerCase()),
    )?.cuisine;
    const hints = /dosa|idli|vada|upma/.test(text)
      ? "South Indian"
      : /paneer|naan|roti|paratha/.test(text)
        ? "North Indian"
        : /biryani/.test(text)
          ? "Biryani"
          : /sweet|dessert|jamun|kulfi/.test(text)
            ? "Desserts"
            : /noodle|manchurian/.test(text)
              ? "Chinese"
              : "";
    const requested = text.match(/\bfrom\s+([^,!?]+)/)?.[1]?.trim();
    const named =
      requested && places.find((r) => r.name.toLowerCase() === requested);
    if (requested && !named)
      return say(
        "I couldn't find " +
          requested +
          " among open restaurants in your city. Would you like to try another restaurant?",
      );
    const biryani = /biryanis?\b/.test(text);
    const quantity = Number(
      text.match(/\b(?:order|get|add|buy)\s+(\d+)\b/)?.[1] ||
        (/\bfor (two|2)\b/.test(text) ? 2 : 1),
    );
    if (quantity < 1 || quantity > 50)
      return say("How many servings would you like, between 1 and 50?");
    const targets = named
      ? [named]
      : places
          .filter((r) =>
            biryani
              ? r.cuisine === "Biryani"
              : !(cuisine || hints) || r.cuisine === (cuisine || hints),
          )
          .slice(0, 4);
    if (
      !named &&
      !term &&
      !cuisine &&
      !hints &&
      !/veg|jain|spicy|mild|budget|under|below|₹|quick|recommend|breakfast/.test(
        text,
      )
    )
      return respond(
        [],
        "Try a cuisine, a dish like dosa, or a price like under ₹300. For orders, use your cart.",
      );
    let list = [];
    try {
      for (const r of targets) {
        const menu = client
          ? await client.call("get_menu", { restaurant_id: r.id })
          : await request("/api/restaurants/" + r.id + "/menu");
        if (client) track("get_menu", true);
        list.push(
          ...menu
            .filter(
              (d) =>
                Array.isArray(d.allergens) &&
                !d.allergens.some((a) => blocked.has(a)) &&
                (text.includes("under") ? d.price < max : d.price <= max) &&
                d.prep_minutes <= mins &&
                (!text.includes("quick") || d.prep_minutes <= 15) &&
                (!biryani || /biryani/i.test(d.name)) &&
                (!term || (comparing ? terms.some(word => matches(d, word)) : matches(d, term))) &&
                (!/breakfast/.test(text) ||
                  /idli|dosa|vada|upma|paratha|sprouts/i.test(d.name)) &&
                (!/non.?veg/.test(text) || d.veg_type === "nonveg") &&
                (!/\bveg(etarian)?\b|jain/.test(
                  text.replace(/non.?veg/g, ""),
                ) ||
                  d.veg_type === "veg") &&
                (!/jain/.test(text) || d.jain_friendly) &&
                (!mild || d.spice_level <= 2) &&
                (!spicy || d.spice_level >= 4),
            )
            .map((d) => ({ ...d, restaurant: r.name + " · " })),
        );
      }
      if (!list.length && biryani)
        return say(
          "I couldn't find that biryani in the open menus checked. Would you like another dish? Orders above ₹2,000 require a second confirmation.",
        );
      if (!list.length)
        return say(noMatch);
      if (quantity > 1) {
        const best = list.sort((a, b) => a.price - b.price)[0];
        const total = best.price * quantity;
        return say(
          best.name +
            " at " +
            best.restaurant.replace(/ · $/, "") +
            " costs ₹" +
            best.price +
            " × " +
            quantity +
            " = ₹" +
            total +
            ". " +
            (total > max ? "This exceeds your budget. " : "") +
            (total > 2000
              ? "Two confirmations are required above ₹2,000. "
              : "") +
            "Each Add selects one serving. Review the quantity and confirm at checkout. Nothing has been ordered.",
          [best],
        );
      }
      if (/arriv|deliver/.test(text) && Number.isFinite(mins))
        return say(
          "These match the menu filters. Prep time excludes travel, so I can’t confirm delivery within " +
            mins +
            " minutes. Review the ETA at checkout before confirming.",
          list.sort((a, b) => a.prep_minutes - b.prep_minutes).slice(0, 6),
        );
      if (comparing) {
        // Reserve a spot for each requested dish before limiting the results.
        const ranked = list.slice().sort((a, b) => b.rating - a.rating);
        const picks = new Set();
        const missing = [];
        for (const word of terms) {
          const options = ranked.filter(d => matches(d, word));
          if (!options.length) missing.push(word);
          else picks.add(options.find(d => !picks.has(d)) || options[0]);
        }
        if (missing.length)
          return say("No match for " + missing.join(", ") +
            " in the menus checked with your filters. Try another budget or cuisine.", [...picks]);
        list = [...new Set([...picks, ...ranked])];
      }
      await respond(
        (comparing ? list : list.sort((a, b) => b.rating - a.rating))
          .slice(
            0,
            /\b(?:three|3)\s+(?:vegetarian|veg|south|breakfast|dishes|options|recommendations|meals|north|quick|mild)\b/.test(
              text,
            )
              ? 3
              : 6,
          ),
        list.length
          ? "Top matches from " +
              targets.length +
              " open menus. Times are for preparation only."
          : "No matches in the menus checked. Try a different cuisine or budget.",
      );
    } catch (e) {
      if (client) track("get_menu", false);
      say(e.message);
    }
  }
  return (
    <div className="genie">
      <small>
        <Sparkles size={18} /> TWIGGY GENIE
      </small>
      <h1>
        Let's find <em>your meal.</em>
      </h1>
      <p>
        Search up to four open menus by dish, diet, price or prep time.{" "}
        {client
          ? "Signed in · Ask a follow-up to compare dishes."
          : "Sign in for AI chat and profile filtering."}
      </p>
      {status}
      <form
        className="ask"
        onSubmit={(e) => {
          e.preventDefault();
          ask(query);
        }}
      >
        <input
          maxLength={600}
          aria-label="Ask Genie"
          value={query}
          onChange={(e) => set(e.target.value)}
          placeholder="Try a mild veg meal under ₹400"
        />
        <button
          className="primary"
          disabled={pending || !places.length}
          aria-label="Send"
        >
          <ArrowRight />
        </button>
      </form>
      <div className="choices">
        {[
          "Veg under ₹350",
          "South Indian",
          "Quick breakfast",
          "Spicy paneer",
        ].map((s) => (
          <button
            key={s}
            disabled={pending || !places.length}
            onClick={() => ask(s)}
          >
            {s}
          </button>
        ))}
      </div>
      {pending && <p role="status">{stream || "Finding options…"}</p>}
      {turns.map((t, i) => (
        <section key={turns.length - i}>
          <h2>{t.input}</h2>
          <p>{t.reply}</p>

          {cards(t.rows)}
        </section>
      ))}
    </div>
  );
}
