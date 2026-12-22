from datetime import datetime, timezone


def calculate_order_status(order):

    if order.status in ["CANCELLED", "DELIVERED"]:
        return order.status

    elapsed = (
        datetime.now(timezone.utc) - order.created_at
    ).total_seconds() / 60

    eta = max(1, order.eta_minutes)

    progress = max(0, elapsed / eta)

    if progress >= 1:
        return "DELIVERED"

    elif progress >= 0.65:
        return "OUT_FOR_DELIVERY"

    elif progress >= 0.15:
        return "PREPARING"

    elif progress >= 0.05:
        return "ACCEPTED"

    return "PLACED"