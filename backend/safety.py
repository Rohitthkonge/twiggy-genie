def is_safe_dish(dish, diet=None, allergens=None):

    if diet == "veg":
        if dish.veg_type != "veg":
            return False

    elif diet == "jain":
        if dish.veg_type != "veg" or not dish.jain_friendly:
            return False

    elif diet == "eggetarian":
        if dish.veg_type not in ["veg", "egg"]:
            return False

    blocked = {
        a.strip().lower() for a in (allergens or [])
    }

    ingredients = {
        a.strip().lower() for a in (dish.allergens or [])
    }

    if blocked.intersection(ingredients):
        return False

    return True