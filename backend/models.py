from sqlalchemy import Column, DateTime, String, Integer, Float, Boolean, ForeignKey, JSON
from sqlalchemy.orm import relationship
from backend.database import Base
import uuid
from datetime import datetime, timezone

class Restaurant(Base):
    __tablename__ = "restaurants"

    id = Column(String, primary_key=True)
    name = Column(String, nullable=False)
    city = Column(String, nullable=False, index=True)
    cuisine = Column(String)
    description = Column(String)
    lat = Column(Float)
    lng = Column(Float)
    rating = Column(Float)
    open_hours = Column(String)
    is_open = Column(Boolean)
    price_band = Column(Integer)

    dishes = relationship("Dish", back_populates="restaurant")


class Dish(Base):
    __tablename__ = "dishes"

    id = Column(String, primary_key=True)
    restaurant_id = Column(
        String,
        ForeignKey("restaurants.id"),
        nullable=False,
        index=True
    )
    name = Column(String, nullable=False)
    veg_type = Column(String)
    jain_friendly = Column(Boolean)
    spice_level = Column(Integer)
    allergens = Column(JSON)
    price = Column(Integer)
    prep_minutes = Column(Integer)
    rating = Column(Float)

    restaurant = relationship("Restaurant", back_populates="dishes")
class User(Base):
    __tablename__ = "users"

    id = Column(
        String,
        primary_key=True,
        default=lambda: str(uuid.uuid4())
    )

    name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False)
    password_hash = Column(String, nullable=False)

    city = Column(String, nullable=False)
    address = Column(String, default="")

    diet = Column(String, default="nonveg")
    allergens = Column(JSON, default=list)
    budget = Column(Integer, default=500)

    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
class CartItem(Base):
    __tablename__ = "cart_items"

    id = Column(
        String,
        primary_key=True,
        default=lambda: str(uuid.uuid4())
    )

    user_id = Column(
        String,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    dish_id = Column(
        String,
        ForeignKey("dishes.id"),
        nullable=False
    )

    quantity = Column(Integer, nullable=False, default=1)

    dish = relationship("Dish")
class Order(Base):
    __tablename__ = "orders"

    id = Column(
        String,
        primary_key=True,
        default=lambda: str(uuid.uuid4())
    )

    user_id = Column(
        String,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    total = Column(Integer, nullable=False)
    status = Column(String, default="PLACED", nullable=False)
    eta_minutes = Column(Integer, nullable=False)
    address = Column(String, nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc)
    )

    items = relationship("OrderItem", back_populates="order")

class OrderItem(Base):
    __tablename__ = "order_items"

    id = Column(
        String,
        primary_key=True,
        default=lambda: str(uuid.uuid4())
    )

    order_id = Column(
        String,
        ForeignKey("orders.id"),
        nullable=False,
        index=True
    )

    dish_id = Column(
        String,
        ForeignKey("dishes.id"),
        nullable=False
    )

    name = Column(String, nullable=False)
    quantity = Column(Integer, nullable=False)
    price = Column(Integer, nullable=False)

    order = relationship("Order", back_populates="items")

class OrderConfirmation(Base):
    __tablename__ = "order_confirmations"

    id = Column(
        String,
        primary_key=True,
        default=lambda: str(uuid.uuid4())
    )

    user_id = Column(
        String,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    cart_snapshot = Column(JSON, nullable=False)
    total = Column(Integer, nullable=False)

    requires_extra_confirmation = Column(
        Boolean,
        default=False,
        nullable=False
    )

    used = Column(Boolean, default=False, nullable=False)

    expires_at = Column(
        DateTime(timezone=True),
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc)
    )