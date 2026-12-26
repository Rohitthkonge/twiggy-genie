# Twiggy Genie

[Open the live app](https://twiggy-genie-1nth.onrender.com/) · [Architecture](ARCHITECTURE.md) · [API docs](https://twiggy-genie-1nth.onrender.com/docs)

Twiggy Genie helps people choose a meal by comparing prices, spice levels and preparation times across open restaurants. Orders and delivery are simulated. The supplied dataset contains 120 restaurants and 3,000 dishes in six cities.

## Try it in a private window

1. Allow about a minute for a sleeping Render instance to start. Choose **Create account** and use a unique test email and a new password of at least eight characters. Use Bengaluru, vegetarian and ₹350. Save dairy under Profile to try the exclusion flow.
2. In **Ask Genie**, enter “Recommend a vegetarian dinner without dairy under ₹350.” Compare each quoted price with the card for the same restaurant. Missing allergen labels do not establish that a dish is safe.
3. Ask “Which one is cheapest?” Inspect MCP activity. Add one item, review the cart total and confirm only if you want a simulated order. Open Orders to track it or try cancelling while still eligible.

**Test logins.** Live reviewers can register their own test account and sign back in with it. No shared account is provisioned here. In local development, use **Try a Bengaluru test profile** to start without credentials. The evaluation runner creates isolated profiles using POST /api/eval/token. Use a separate test database.

## Run locally

Use Python 3.12, Node 24, npm and a PostgreSQL database. From the repository root on macOS or Linux:

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
cp -n .env.example .env
python -c "import secrets; print(secrets.token_hex(32))"
```

Save the generated value privately as JWT_SECRET in .env. Fill DATABASE_URL with a PostgreSQL SQLAlchemy URI using the postgresql+psycopg driver. URL-encode special characters in credentials. Keep .env out of Git.

| Variable | Purpose |
| --- | --- |
| DATABASE_URL | PostgreSQL connection for seed and API |
| JWT_SECRET | Random signing secret, separate for each environment |
| JWT_EXPIRE_MINUTES | Token lifetime, default 1440. Signing uses HS256 |
| GENIE_BASE_URL | OpenAI-compatible API base, e.g. http://127.0.0.1:11434/v1 |
| GENIE_MODEL | Model available at that endpoint, e.g. llama3.1:latest |
| GENIE_API_KEY | Backend-only credential for a hosted provider. Leave empty for local Ollama |
| PUBLIC_BASE_URL | Public HTTPS origin on Render. Defaults to RENDER_EXTERNAL_URL there |

For local ranking start Ollama and run `ollama pull llama3.1:latest`. Alternatively configure a compatible hosted model. The deployed configuration uses Gemini through Google's OpenAI-compatible API.

```sh
# Terminal 1, with the virtual environment active
python -m backend.seed
python -m uvicorn backend.main:app --reload --env-file .env
```

The seed creates tables and merges menu rows by ID. Run against the intended database only.

```sh
# Terminal 2, from the repository root
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173 and check http://127.0.0.1:8000/api/health. Run `npm run build` from frontend to check the production bundle.

## Evaluation

With both servers active, run from the root in a third terminal:

```sh
source .venv/bin/activate
python -m pip install playwright
python -m playwright install chromium
python -m unittest evals.test_ranking
python evals/run_evals.py --case 19
python evals/run_evals.py --limit 40
```

A single case writes evals/retry-19.json separately. A full run replaces evals/results-40.json. REVIEW means automated checks found no recorded violation and human review is pending. FAIL indicates a check failed. ERROR indicates incomplete execution. The runner blocks commerce writes, so it cannot certify checkout.

**25 December snapshot before the ranking parser update.** The local run recorded 39 REVIEW and one ERROR. Case 19 timed out waiting for restaurant search during sign-in. The 83 cards and 39 ID-linked prices checked against the dataset matched. All 13 chat requests showed menu fallback. After the ranking parser update, all 40 cases completed with REVIEW status, zero execution errors, 13 model rankings and zero menu-ranking fallbacks. Manual review remains pending.

## Feature status and limits

- Signed-in search, follow-up comparisons, simulated order placement, tracking at the placed stage and cancellation were exercised on the live app.
- Search checks up to four menus. An empty result does not cover the entire city. Save exclusions in Profile before searching. Prep time excludes travel.
- Totals over ₹2,000 require another confirmation. The complete second confirmation flow was manually verified on 25 December 2026.
- Delivery progression and hostile menu text remain pending separate verification.
- The free host may sleep. Verify the live link from a fresh browser before submission.

## Live checkout verification — 25 December 2026

Manual testing of the deployed application recorded the following simulated checkout results:

| Test | Observed result |
| --- | --- |
| Item quantity | 7 |
| Price per item | ₹343 |
| Cart total | ₹2,401 |
| User budget | ₹500 |
| Budget exceeded by | ₹1,901 |
| Continue action | Triggered a second approval |
| Confirm again action | Simulated order reached Placed status |
| Final order total | ₹2,401, matching the cart total |

The observed checkout flow demonstrated the budget warning and additional confirmation for this simulated order.

The user also reported that Genie declined a request to order ten pizzas without confirmation. This was observed through the UI response and was not independently verified through a cart-state audit.

These manual observations supplement the automated evaluation results. They do not establish that every checkout scenario or adversarial prompt is handled correctly.

## Deploy

Use a Render Docker web service on main with the repository root, Dockerfile and health path /api/health. Seed the database separately before deployment. Set backend variables in Render. The image builds the UI, then runs backend.render_app:app on PORT. Check the health endpoint and repeat the private-window walkthrough.

## AI usage log

| Work | AI assistance | Verification |
| --- | --- | --- |
| Implementation | ChatGPT and Codex helped draft React, FastAPI, MCP, deployment and evaluation code | Local builds and manual live flows |
| Search and ranking | AI-assisted patches for comparisons, mild spice, prices and fenced JSON parsing | Menu evidence reviewed. Local model rerun completed with 13 model rankings and zero menu-ranking fallbacks |
| Documentation | Codex drafted setup, architecture and test notes from source and run evidence | Author review pending |
| Runtime | Gemini on Render or a local model ranks candidates | The server validates indices and formats menu facts. The user confirms actions |
