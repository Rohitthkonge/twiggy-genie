from datetime import datetime, timedelta, timezone
from pydantic import BaseModel
from backend.models import Order, OrderItem
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from backend.tracking import calculate_order_status
from backend.database import get_db
from backend.models import (
    User,
    CartItem,
    OrderConfirmation
)
from backend.auth import get_current_user
from backend.safety import is_safe_dish
from backend.delivery import calculate_eta


router = APIRouter(
    prefix="/api/orders",
    tags=["Orders"]
)


def lock_user(user, db):

    return db.query(User).filter(
        User.id == user.id
    ).populate_existing().with_for_update().one()


def build_order_summary(user, db):

    cart_items = db.query(CartItem).filter(
        CartItem.user_id == user.id
    ).order_by(CartItem.dish_id).all()

    if not cart_items:
        raise HTTPException(400, "Cart is empty")

    items = []
    total = 0
    eta_minutes = 0

    for item in cart_items:

        dish = item.dish
        restaurant = dish.restaurant

        if not restaurant.is_open:
            raise HTTPException(
                400, "Restaurant is closed"
            )

        if restaurant.city != user.city:
            raise HTTPException(
                400, "Restaurant is outside your city"
            )

        if not is_safe_dish(
            dish, user.diet, user.allergens
        ):
            raise HTTPException(
                400,
                "Dish violates dietary or allergen restrictions"
            )

        subtotal = dish.price * item.quantity
        total += subtotal

        delivery = calculate_eta(
            restaurant,
            user,
            dish.prep_minutes
        )

        eta_minutes = max(
            eta_minutes,
            delivery["eta_minutes"]
        )

        items.append({
            "dish_id": dish.id,
            "name": dish.name,
            "restaurant_id": restaurant.id,
            "restaurant": restaurant.name,
            "price": dish.price,
            "quantity": item.quantity,
            "subtotal": subtotal
        })

    return {
        "items": items,
        "total": total,
        "budget": user.budget,
        "over_budget": total > user.budget,
        "eta_minutes": eta_minutes,
        "address": user.address,
        "city": user.city,
        "requires_extra_confirmation": total > 2000
    }


def confirmation_snapshot(user, summary):

    return {
        "summary": summary,
        "diet": user.diet,
        "allergens": sorted(user.allergens or []),
        "lat": user.lat,
        "lng": user.lng
    }


@router.post("/preview")
def preview_order(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):

    user = lock_user(user, db)

    summary = build_order_summary(user, db)

    db.query(OrderConfirmation).filter(
        OrderConfirmation.user_id == user.id,
        OrderConfirmation.used.is_(False)
    ).update({"used": True})

    confirmation = OrderConfirmation(
        user_id=user.id,
        cart_snapshot=confirmation_snapshot(
            user, summary
        ),
        total=summary["total"],
        requires_extra_confirmation=(
            summary["requires_extra_confirmation"]
        ),
        expires_at=datetime.now(timezone.utc)
        + timedelta(minutes=10)
    )

    db.add(confirmation)
    db.commit()
    db.refresh(confirmation)

    return {
        **summary,
        "confirmation_id": confirmation.id,
        "expires_at": confirmation.expires_at,
        "confirmation_required": True,
        "message": "Please confirm before placing your order"
    }
class PlaceOrderRequest(BaseModel):
    confirmation_id: str


@router.post("/place")
def place_order(
    data: PlaceOrderRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):

    user = lock_user(user, db)

    confirmation = db.query(OrderConfirmation).filter(
        OrderConfirmation.id == data.confirmation_id,
        OrderConfirmation.user_id == user.id
    ).with_for_update().first()

    if not confirmation:
        raise HTTPException(404, "Invalid confirmation ID")

    if confirmation.used:
        raise HTTPException(400, "Confirmation already used")

    if confirmation.expires_at <= datetime.now(timezone.utc):
        raise HTTPException(400, "Confirmation expired")

    summary = build_order_summary(user, db)

    snapshot = confirmation_snapshot(user, summary)

    if snapshot != confirmation.cart_snapshot:
        raise HTTPException(
            400, "Cart or profile changed. Preview again"
        )

    if confirmation.requires_extra_confirmation:

        confirmation.used = True

        extra = OrderConfirmation(
            user_id=user.id,
            cart_snapshot=snapshot,
            total=summary["total"],
            requires_extra_confirmation=False,
            expires_at=datetime.now(timezone.utc)
            + timedelta(minutes=10)
        )

        db.add(extra)
        db.commit()
        db.refresh(extra)

        return {
            "status": "EXTRA_CONFIRMATION_REQUIRED",
            "total": summary["total"],
            "confirmation_id": extra.id,
            "message": "Order exceeds Rs.2000. Please confirm again."
        }

    order = Order(
        user_id=user.id,
        total=summary["total"],
        status="PLACED",
        eta_minutes=summary["eta_minutes"],
        address=user.address
    )

    db.add(order)
    db.flush()

    for item in summary["items"]:

        order_item = OrderItem(
            order_id=order.id,
            dish_id=item["dish_id"],
            name=item["name"],
            quantity=item["quantity"],
            price=item["price"]
        )

        db.add(order_item)

    confirmation.used = True

    db.query(CartItem).filter(
        CartItem.user_id == user.id
    ).delete()

    db.commit()
    db.refresh(order)

    return {
        "message": "Order placed successfully",
        "order_id": order.id,
        "status": order.status,
        "total": order.total,
        "eta_minutes": order.eta_minutes
    }
@router.get("/{order_id}/track")
def track_order(
    order_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):

    order = db.query(Order).filter(
        Order.id == order_id,
        Order.user_id == user.id
    ).with_for_update().first()

    if not order:
        raise HTTPException(404, "Order not found")

    order.status = calculate_order_status(order)

    db.commit()
    db.refresh(order)

    return {
        "order_id": order.id,
        "status": order.status,
        "total": order.total,
        "eta_minutes": order.eta_minutes,
        "created_at": order.created_at,
        "items": [
            {
                "name": item.name,
                "quantity": item.quantity,
                "price": item.price
            }
            for item in order.items
        ]
    }
@router.post("/{order_id}/cancel")
def cancel_order(
    order_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):

    order = db.query(Order).filter(
        Order.id == order_id,
        Order.user_id == user.id
    ).with_for_update().first()

    if not order:
        raise HTTPException(404, "Order not found")

    current_status = calculate_order_status(order)

    if current_status == "CANCELLED":
        raise HTTPException(
            400, "Order already cancelled"
        )

    if current_status not in ["PLACED", "ACCEPTED"]:
        raise HTTPException(
            400,
            f"Cannot cancel order with status {current_status}"
        )

    order.status = "CANCELLED"

    db.commit()
    db.refresh(order)

    return {
        "message": "Order cancelled successfully",
        "order_id": order.id,
        "status": order.status,
        "total": order.total
    }