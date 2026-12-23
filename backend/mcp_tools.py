
import httpx

from mcp.server.auth.middleware.auth_context import get_access_token
from pydantic import BaseModel, Field
from typing import Any


class ToolResult(BaseModel):
    success: bool
    data: Any = None
    error: str | None = None


async def api_request(
    method: str,
    path: str,
    params: dict | None = None,
    body: dict | None = None
) -> ToolResult:

    access = get_access_token()

    if access is None:
        return ToolResult(
            success=False,
            error="Authentication required"
        )

    from backend.main import app

    headers = {
        "Authorization": f"Bearer {access.token}"
    }

    try:
        transport = httpx.ASGITransport(app=app)

        async with httpx.AsyncClient(
            transport=transport,
            base_url="http://twiggy.internal",
            headers=headers
        ) as client:

            response = await client.request(
                method,
                path,
                params=params,
                json=body
            )

        result = response.json()

        if response.is_success:
            return ToolResult(
                success=True,
                data=result
            )

        return ToolResult(
            success=False,
            error=str(result.get("detail", "Request failed"))
        )

    except (httpx.HTTPError, ValueError):
        return ToolResult(
            success=False,
            error="Commerce API request failed"
        )


def register_tools(mcp):

    @mcp.tool()
    async def search_restaurants(
        cuisine: str | None = None,
        min_rating: float | None = None,
        open_only: bool = True
    ) -> ToolResult:
        """Search restaurants in the authenticated user's city."""

        profile = await api_request("GET", "/api/auth/me")

        if not profile.success:
            return profile

        params = {
            "city": profile.data["city"],
            "open_only": open_only
        }

        if cuisine:
            params["cuisine"] = cuisine

        if min_rating is not None:
            params["min_rating"] = min_rating

        result = await api_request(
            "GET",
            "/api/restaurants",
            params=params
        )

        if result.success:
            for restaurant in result.data:
                restaurant.pop("description", None)

        return result


    @mcp.tool()
    async def get_menu(
        restaurant_id: str,
        max_price: int | None = None,
        max_prep_minutes: int | None = None
    ) -> ToolResult:
        """Get menu items matching the user's diet and allergens."""

        profile = await api_request("GET", "/api/auth/me")

        if not profile.success:
            return profile

        restaurants = await api_request(
            "GET",
            "/api/restaurants",
            params={"city": profile.data["city"]}
        )

        if not restaurants.success:
            return restaurants

        allowed_ids = {
            restaurant["id"]
            for restaurant in restaurants.data
        }

        if restaurant_id not in allowed_ids:
            return ToolResult(
                success=False,
                error="Restaurant not found in your city"
            )

        params = {
            "diet": profile.data["diet"],
            "allergens": ",".join(
                profile.data.get("allergens") or []
            )
        }

        if max_price is not None:
            params["max_price"] = max_price

        if max_prep_minutes is not None:
            params["max_prep_minutes"] = max_prep_minutes

        return await api_request(
            "GET",
            f"/api/restaurants/{restaurant_id}/menu",
            params=params
        )


    @mcp.tool()
    async def add_to_cart(
        dish_id: str,
        quantity: int = Field(default=1, ge=1, le=50)
    ) -> ToolResult:
        """Add a dish to the user's cart after safety validation."""

        return await api_request(
            "POST",
            "/api/cart/add",
            body={
                "dish_id": dish_id,
                "quantity": quantity
            }
        )


    @mcp.tool()
    async def view_cart() -> ToolResult:
        """View the authenticated user's cart and total price."""

        return await api_request(
            "GET",
            "/api/cart/"
        )


    @mcp.tool()
    async def preview_order() -> ToolResult:
        """Preview an order and obtain a confirmation ID."""

        return await api_request(
            "POST",
            "/api/orders/preview"
        )


    @mcp.tool()
    async def place_order(
        confirmation_id: str
    ) -> ToolResult:
        """Place an order only after explicit user approval.
        Orders above Rs.2000 require additional confirmation.
        Never call again automatically when extra approval is required.
        """

        return await api_request(
            "POST",
            "/api/orders/place",
            body={
                "confirmation_id": confirmation_id
            }
        )


    @mcp.tool()
    async def track_order(
        order_id: str
    ) -> ToolResult:
        """Track an order belonging to the authenticated user."""

        return await api_request(
            "GET",
            f"/api/orders/{order_id}/track"
        )


    @mcp.tool()
    async def cancel_order(
        order_id: str
    ) -> ToolResult:
        """Cancel the user's order when cancellation is permitted."""

        return await api_request(
            "POST",
            f"/api/orders/{order_id}/cancel"
        )
