import math


CITY_COORDINATES = {
    "Bengaluru": (12.9716, 77.5946),
    "Mumbai": (19.0760, 72.8777),
    "Delhi": (28.6139, 77.2090),
    "Hyderabad": (17.3850, 78.4867),
    "Chennai": (13.0827, 80.2707),
    "Pune": (18.5204, 73.8567)
}


def calculate_distance(lat1, lng1, lat2, lng2):

    radius = 6371

    lat1 = math.radians(lat1)
    lat2 = math.radians(lat2)

    dlat = lat2 - lat1
    dlng = math.radians(lng2 - lng1)

    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(lat1)
        * math.cos(lat2)
        * math.sin(dlng / 2) ** 2
    )

    a = max(0, min(1, a))

    c = 2 * math.atan2(
        math.sqrt(a),
        math.sqrt(1 - a)
    )

    return round(radius * c, 2)


def calculate_eta(restaurant, user, prep_minutes):

    if user.lat is None or user.lng is None:
        user_lat, user_lng = CITY_COORDINATES[user.city]
    else:
        user_lat = user.lat
        user_lng = user.lng

    distance = calculate_distance(
        restaurant.lat,
        restaurant.lng,
        user_lat,
        user_lng
    )

    speed = 25

    travel_minutes = max(
        5,
        math.ceil((distance / speed) * 60)
    )

    eta = prep_minutes + travel_minutes

    return {
        "distance_km": distance,
        "prep_minutes": prep_minutes,
        "travel_minutes": travel_minutes,
        "eta_minutes": eta
    }