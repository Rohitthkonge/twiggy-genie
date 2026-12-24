import { Soup, LogOut, MapPin } from "lucide-react";
import ToolTrace from "./ToolTrace";
export default function Sidebar({ profile: p, logout, clear, busy, trace }) {
  return (
    <aside>
      <h2>
        <Soup color="#ff9359" /> Twiggy <em>Genie</em>
      </h2>
      <button onClick={clear} disabled={busy}>
        ＋ New search
      </button>
      <section>
        <small>DELIVER TO</small>
        <h3>
          <MapPin size={17} /> {p.city}
        </h3>
        <p>{p.address || "City centre estimate"}</p>
      </section>
      <section>
        <small>YOUR PROFILE</small>
        <h3>{p.name}</h3>
        <p>
          {p.diet} · ₹{p.budget} budget
        </p>
        <p>Allergens · {p.allergens.join(", ") || "None listed"}</p>
      </section>
      <ToolTrace trace={trace} />
      <button disabled={busy} onClick={logout}>
        <LogOut size={15} /> Sign out
      </button>
    </aside>
  );
}
