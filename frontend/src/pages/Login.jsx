import { useState } from "react";
import { connect } from "../services/api";
import Signup from "./Signup";

export default function Login({ onConnect, city }) {
  const [signup, toggle] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function start(path, body) {
    setBusy(true);
    setError("");
    try {
      onConnect(await connect(path, body));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (signup) {
      data.budget = Number(data.budget);
      data.allergens = data.allergens
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
    }
    start(signup ? "/api/auth/signup" : "/api/auth/login", data);
  }
  return (
    <main className="welcome">
      <section>
        <small>TWIGGY / GENIE</small>
        <h1>
          What are you
          <br />
          in the mood <em>for?</em>
        </h1>
        <p>Explore menus, check your budget and follow your order.</p>
      </section>
      <form onSubmit={submit} className="panel">
        <h2>{signup ? "Create your account" : "Welcome back"}</h2>
        <label>
          Email
          <input required name="email" type="email" />
        </label>
        <label>
          Password
          <input
            required
            name="password"
            type="password"
            minLength={8}
            maxLength={128}
          />
        </label>
        {signup && <Signup city={city} />}
        <button className="primary" disabled={busy}>
          {busy ? "Connecting…" : signup ? "Create account" : "Sign in"}
        </button>
        <button type="button" disabled={busy} onClick={() => toggle(!signup)}>
          {signup ? "Already registered? Sign in" : "Create account"}
        </button>
        {import.meta.env.DEV && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              start("/api/eval/token", {
                city: "Bengaluru",
                diet: "veg",
                allergens: ["peanut"],
                budget: 500,
              })
            }
          >
            Try a Bengaluru test profile →
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
    </main>
  );
}
