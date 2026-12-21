from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import User, Dish, Restaurant, CartItem
from backend.auth import get_current_user
from backend.safety import is_safe_dish


router = APIRouter(prefix="/api/cart", tags=["Cart"])


class CartRequest(BaseModel):
    dish_id: str
    quantity: int = Field(default=1, ge=1, le=50)


def cart_data(user, db):

    items = db.query(CartItem).filter(
        CartItem.user_id == user.id
    ).all()

    result = []
    total = 0

    for item in items:

        subtotal = item.dish.price * item.quantity
        total += subtotal

        result.append({
            "dish_id": item.dish_id,
            "name": item.dish.name,
            "price": item.dish.price,
            "quantity": item.quantity,
            "subtotal": subtotal
        })

    return {
        "items": result,
        "total": total,
        "budget": user.budget,
        "over_budget": total > user.budget
    }


@router.post("/add")
def add_to_cart(
    data: CartRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):

    db.query(User).filter(
        User.id == user.id
    ).with_for_update().one()

    dish = db.get(Dish, data.dish_id)

    if not dish:
        raise HTTPException(404, "Dish not found")

    restaurant = db.get(Restaurant, dish.restaurant_id)

    if not restaurant or not restaurant.is_open:
        raise HTTPException(400, "Restaurant is closed")

    if restaurant.city != user.city:
        raise HTTPException(400, "Restaurant is outside your city")

    if not is_safe_dish(dish, user.diet, user.allergens):
        raise HTTPException(
            400,
            "Dish violates dietary or allergen restrictions"
        )

    item = db.query(CartItem).filter(
        CartItem.user_id == user.id,
        CartItem.dish_id == data.dish_id
    ).first()

    if item:
        if item.quantity + data.quantity > 50:
            raise HTTPException(400, "Maximum quantity is 50")

        item.quantity += data.quantity

    else:
        item = CartItem(
            user_id=user.id,
            dish_id=data.dish_id,
            quantity=data.quantity
        )

        db.add(item)

    db.commit()

    return cart_data(user, db)


@router.get("/")
def view_cart(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return cart_data(user, db)


@router.delete("/remove/{dish_id}")
def remove_from_cart(
    dish_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):

    db.query(User).filter(
        User.id == user.id
    ).with_for_update().one()

    item = db.query(CartItem).filter(
        CartItem.user_id == user.id,
        CartItem.dish_id == dish_id
    ).first()

    if not item:
        raise HTTPException(404, "Item not found in cart")

    db.delete(item)
    db.commit()

    return cart_data(user, db)


@router.delete("/clear")
def clear_cart(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):

    db.query(User).filter(
        User.id == user.id
    ).with_for_update().one()

    db.query(CartItem).filter(
        CartItem.user_id == user.id
    ).delete()

    db.commit()

    return {"message": "Cart cleared successfully"}