# Twiggy Genie architecture

## Request flow

```mermaid
flowchart TD
  UI[React and Vite] -->|Bearer token| MCP[FastMCP /mcp]
  MCP -->|Internal ASGI requests| API[FastAPI commerce routes]
  UI -->|Auth and profile| API
  API -->|SQLAlchemy| DB[(PostgreSQL)]
  UI -->|Question and candidate dishes| Chat[FastAPI /api/genie/chat]
  Chat -->|Ranking request| Model[Gemini or Ollama]
  Model -->|Candidate indices| Chat
  Chat -->|NDJSON reply| UI
```

React uses hash routes. Vite serves the local UI. In production the Docker image serves compiled assets and the API from the same origin. FastMCP uses Streamable HTTP and checks the bearer token. Its tools call the commerce app in process with the caller's identity.

## API and tool contracts

| MCP tool | Commerce route |
| --- | --- |
| search_restaurants | GET /api/restaurants |
| get_menu | GET /api/restaurants/{restaurant_id}/menu |
| add_to_cart | POST /api/cart/add |
| view_cart | GET /api/cart/ |
| preview_order | POST /api/orders/preview |
| place_order | POST /api/orders/place |
| track_order | GET /api/orders/{order_id}/track |
| cancel_order | POST /api/orders/{order_id}/cancel |

Other routes include POST /api/auth/signup, POST /api/auth/login, GET /api/auth/me, PUT /api/auth/profile, DELETE /api/cart/remove/{dish_id}, DELETE /api/cart/clear and GET /api/health.

## Data model

| Entity | Relationships and responsibility |
| --- | --- |
| User | Owns cart items, confirmations and orders. Stores a password hash, city, diet, allergens, budget and delivery details |
| Restaurant | Parent of dishes. Stores city, location, cuisine and open status |
| Dish | Belongs to one restaurant. Stores price, dietary labels, allergens, rating, spice and prep time |
| CartItem | Links a user to a dish and quantity |
| OrderConfirmation | User-bound snapshot, amount, expiry, used flag and extra confirmation flag |
| Order | Belongs to a user and records the simulated purchase |
| OrderItem | Links an order to a dish and records the ordered quantity |

## Decision boundaries

1. The UI searches open restaurants and filters menu candidates. A saved exclusion can remove a dish with a matching label. Missing labels leave uncertainty.
2. The chat route sends the question, recent conversation and candidate data to the configured provider. It accepts a short list of unique, in-range integer indices. Invalid rankings fall back to menu ordering with preference rules. A provider failure can trigger a UI fallback.
3. Reply prices come from the supplied candidate rows. Those rows are client input. Checkout independently recalculates amounts from database records and checks restaurant availability, city, diet and listed allergens.
4. Preview invalidates unused confirmations and records a snapshot. Placement locks the user and checks ownership, expiry, reuse and snapshot equality. Above ₹2,000 the first confirmation is consumed and a second ID is issued. A changed cart requires another preview.
5. The tracking screen polls every 15 seconds. The backend simulates status progression and checks cancellation eligibility.

## Trade-offs

- Four menus bound latency but can miss available dishes. Broader retrieval with pagination would improve coverage.
- Ranking by index prevents generated prices reaching the reply, at the cost of less flexible explanations. The model cannot directly invoke checkout.
- One deployment simplifies same-origin authentication and hosting. A cold start delays both API and UI.
- Polling is easy to retry but can show stale status between requests. Delivery is simulated and no payment is collected.
