
from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Literal
from contextlib import asynccontextmanager

from backend.database import get_db
from backend.models import Restaurant, Dish
from backend.safety import is_safe_dish
from backend.auth import router as auth_router
from backend.cart import router as cart_router
from backend.orders import router as orders_router
from backend.mcp_server import mcp


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with mcp.session_manager.run():
        yield


app = FastAPI(
    title="Twiggy Genie API",
    version="1.0.0",
    lifespan=lifespan
)

app.include_router(auth_router)
app.include_router(cart_router)
app.include_router(orders_router)
from backend.genie_chat import router as chat_router
app.include_router(chat_router)


@app.get("/")
def home():
    return {"message": "Welcome to Twiggy Genie"}


@app.get("/api/health")
def health():
    return {"status": "healthy"}


@app.get("/api/restaurants")
def restaurants(
    city: str | None = None,
    cuisine: str | None = None,
    min_rating: float | None = None,
    open_only: bool = False,
    db: Session = Depends(get_db)
):
    query = db.query(Restaurant)

    if city:
        query = query.filter(Restaurant.city.ilike(city))

    if cuisine:
        query = query.filter(
            Restaurant.cuisine.ilike(f"%{cuisine}%")
        )

    if min_rating is not None:
        query = query.filter(
            Restaurant.rating >= min_rating
        )

    if open_only:
        query = query.filter(Restaurant.is_open.is_(True))

    return query.order_by(Restaurant.rating.desc()).all()


@app.get("/api/restaurants/{restaurant_id}/menu")
def get_menu(
    restaurant_id: str,
    diet: Literal["veg", "jain", "eggetarian", "nonveg"] | None = None,
    max_price: int | None = None,
    allergens: str | None = None,
    max_prep_minutes: int | None = None,
    db: Session = Depends(get_db)
):
    restaurant = db.get(Restaurant, restaurant_id)

    if not restaurant:
        raise HTTPException(404, "Restaurant not found")

    query = db.query(Dish).filter(
        Dish.restaurant_id == restaurant_id
    )

    if max_price is not None:
        query = query.filter(Dish.price <= max_price)

    if max_prep_minutes is not None:
        query = query.filter(
            Dish.prep_minutes <= max_prep_minutes
        )

    dishes = query.order_by(Dish.rating.desc()).all()

    blocked = allergens.split(",") if allergens else []

    return [
        dish for dish in dishes
        if is_safe_dish(dish, diet, blocked)
    ]


app.mount("/", mcp.streamable_http_app())
