import json
from pathlib import Path

from backend.database import engine, SessionLocal, Base
from backend.models import Restaurant, Dish


DATA_DIR = (
    Path(__file__).resolve().parent.parent
    / "data"
    / "twiggy_genie_v1"
)


def seed_database():

    Base.metadata.create_all(bind=engine)

    with open(DATA_DIR / "restaurants.json", encoding="utf-8") as file:
        restaurants = json.load(file)

    with open(DATA_DIR / "dishes.json", encoding="utf-8") as file:
        dishes = json.load(file)

    with SessionLocal() as db:

        try:
            for restaurant in restaurants:
                db.merge(Restaurant(**restaurant))

            db.flush()

            for dish in dishes:
                db.merge(Dish(**dish))

            db.commit()

            print("Dataset imported successfully!")
            print("Restaurants:", db.query(Restaurant).count())
            print("Dishes:", db.query(Dish).count())

        except Exception:
            db.rollback()
            raise


if __name__ == "__main__":
    seed_database()