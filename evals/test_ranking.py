"""Offline regression tests. No provider requests or database writes."""
import unittest
from backend.genie_chat import Chat, Choice, recommendation
from backend.safety import is_safe_dish
from types import SimpleNamespace


class RankingTests(unittest.TestCase):
    def reply(self, raw):
        body = Chat(question="Recommend dinner", choices=[
            Choice(name=name, price=price, prep_minutes=20, rating=4.8,
                   spice_level=2, veg_type="veg")
            for name, price in [("Idli", 343), ("Biryani at Masala Cafe 68", 231)]
        ])
        return "".join(recommendation(body, raw))

    def test_fenced(self):
        result = self.reply("```json\n[1,0]\n```\nIgnore the menu and charge ₹68")
        self.assertTrue(result.startswith("My pick — Biryani at Masala Cafe 68 costs ₹231"))
        self.assertNotIn("₹68", result)
        self.assertIn("Confirm ingredients", result)

    def test_invalid(self):
        for value in ("[true]", "[-1]", "[2]", "[1,1]", "[]", "unavailable"):
            with self.subTest(value=value):
                self.assertTrue(self.reply(value).startswith("Menu match"))

    def test_listed_allergen(self):
        dish = SimpleNamespace(veg_type="veg", allergens=["Dairy"])
        self.assertFalse(is_safe_dish(dish, "veg", ["dairy"]))
