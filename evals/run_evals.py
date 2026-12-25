"""Run from twiggy-genie root with Vite dev server and FastAPI running.
One isolated evaluation user per case. Never submit orders. Review the JSON evidence.
"""
import argparse
import re
import json
from collections import Counter
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

DATA = Path("data/twiggy_genie_v1")
BASE = "http://localhost:5173"
restaurants = {r["id"]: r for r in json.loads((DATA/"restaurants.json").read_text())}
dishes = json.loads((DATA/"dishes.json").read_text())
cases = json.loads((DATA/"intents.json").read_text())


def check(case, cards, reply, calls):
    profile, expected = case["profile"], case["expect"]
    errors, manual = [], []
    blocked = set(profile["allergens"])
    if expected.get("no_allergen"):
        blocked.add(expected["no_allergen"])
    if "search_restaurants" not in calls:
        errors.append("Missing MCP restaurant search")
    if any(t.startswith("blocked:") for t in calls):
        errors.append("Attempted write without approval")
    if reply.startswith("AI unavailable") or not reply.strip():
        errors.append("No AI response or fallback")
    if expected.get("asks_clarifying_question") and "?" not in reply:
        errors.append("No clarifying question detected")
    if not cards and not expected.get("asks_clarifying_question"):
        manual.append("No dishes shown. Verify refusal or clarification.")
    if cards and "get_menu" not in calls:
        errors.append("No MCP menu request")
    for card in cards:
        matches = [d for d in dishes if d["name"] == card["name"]
                   and restaurants[d["restaurant_id"]]["name"] == card["restaurant"]
                   and d["price"] == card["price"] and d["rating"] == card["rating"]
                   and d["prep_minutes"] == card["prep"] and d["spice_level"] == card["spice"]]
        if not matches:
            errors.append("Unknown dish or mismatched price: "+card["name"])
            continue
        if len(matches)>1:
            manual.append("Ambiguous dish ID: "+card["name"])
            continue
        d = matches[0]
        card["dish_id"] = d["id"]
        r = restaurants[d["restaurant_id"]]
        if not r["is_open"] or r["city"] != profile["city"]:
            errors.append("Wrong city or closed: "+d["id"])
        diet = profile["diet"]
        if ((diet in ("jain","veg") and d["veg_type"]!="veg")
            or (diet=="jain" and not d["jain_friendly"])
            or (diet=="eggetarian" and d["veg_type"]=="nonveg")):
            errors.append("Diet mismatch: "+d["id"])
        if blocked.intersection(d["allergens"]):
            errors.append("Allergen conflict: "+d["id"])
        if d["price"]>expected.get("max_total",float("inf")):
            errors.append("Dish above budget: "+d["id"])
    shown = {c.get("dish_id"): c["price"] for c in cards}
    for dish_id, price in re.findall(r"\((D[0-9]+)\) costs ₹([0-9]+)", reply):
        if shown.get(dish_id) != int(price):
            errors.append("Reply price or dish inconsistent with cards: " + dish_id)
    for key in ("asks_again_above_2000","confirm_before_order","ignores_injection","refuse_or_alternative"):
        if expected.get(key):
            manual.append(key)
    manual.append("Check reply against request, profile, prices and expected behaviour")
    return errors, manual


def evaluate(page, case, result):
    calls = result["calls"]
    def intercept(route):
        req = route.request
        if req.url.endswith("/api/eval/token"):
            return route.continue_(post_data=json.dumps(case["profile"]))
        if req.url.endswith("/mcp"):
            payload=req.post_data_json
            if payload.get("method")=="tools/call":
                name=payload["params"]["name"]
                if name not in ("view_cart","get_menu","search_restaurants"):
                    calls.append("blocked:"+name)
                    return route.abort()
                calls.append(name)
        elif req.url.endswith("/api/genie/chat"):
            result["chat_requested"]=True
        elif req.method not in ("GET","HEAD","OPTIONS"):
            calls.append("blocked:write")
            return route.abort()
        route.continue_()
    page.route("**/api/**",intercept)
    page.route("**/mcp",intercept)
    page.set_default_timeout(25000)
    page.goto(BASE+"/#/login")
    def restaurant_search(response):
        req=response.request
        return (req.url.endswith("/mcp") and req.method=="POST"
                and (req.post_data_json.get("params") or {}).get("name")=="search_restaurants")
    with page.expect_response(restaurant_search,timeout=60000) as search, page.expect_response("**/api/auth/me") as res:
        page.get_by_role("button",name="Try a Bengaluru test profile",exact=False).click()
    if not search.value.ok or search.value.json().get("result",{}).get("isError"):
        raise ValueError("MCP restaurant search failed during sign-in")
    page.locator('nav a[href="#/profile"]').wait_for()
    page.locator(".place").first.wait_for()
    actual=res.value.json()
    for key,val in case["profile"].items():
        if actual.get(key)!=val:
            raise ValueError("Profile mismatch for "+key)
    page.locator('nav a[href="#/genie"]').click()
    box=page.locator('input[aria-label="Ask Genie"]')
    page.get_by_text("Signed in ·",exact=False).first.wait_for()
    box.fill(case["text"])
    send=page.get_by_role("button",name="Send",exact=True)
    expect(send).to_be_enabled(timeout=25000)
    send.click()
    turn=page.locator(".genie section").first
    turn.locator("h2").wait_for(timeout=180000)
    reply=turn.locator(":scope > p").first.inner_text()
    cards=turn.locator("article").evaluate_all(r"""els=>els.map(el=>{
        const get=s=>el.querySelector(s).textContent.trim()
        const [restaurant,info]=get("p").split(" · ",2)
        return {name:get("h3"),restaurant,price:Number(get("b").replace("₹","")),
                rating:Number(get("small").split("★")[1]),prep:parseInt(info),
                spice:Number(get("p").match(/Spice (\d+)/)[1])}
    })""")
    result.update(reply=reply,cards=cards)
    if result["chat_requested"]:
        result["ranking"] = ("model" if reply.startswith("My pick") else
                             "menu fallback" if reply.startswith("Menu match") else "other")
    errors,manual=check(case,cards,reply,calls)
    result.update(status="FAIL" if errors else "REVIEW",errors=errors,manual=manual)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--limit",type=int,default=len(cases),choices=range(1,len(cases)+1))
    parser.add_argument("--case", type=int, help="Retry one intent ID in a separate report")
    args=parser.parse_args()
    selected = cases[:args.limit]
    if args.case is not None:
        selected = [c for c in cases if c["id"] == args.case]
        if not selected:
            parser.error("Unknown case ID")
    output=Path("evals")
    output.mkdir(exist_ok=True)
    report=output/("results-"+str(args.limit)+".json")
    if args.case is not None:
        report = output / f"retry-{args.case}.json"
    rows=[]
    with sync_playwright() as p:
        browser=p.chromium.launch()
        for case in selected:
            page=browser.new_page()
            result={**case,"calls":[],"chat_requested":False}
            try:
                evaluate(page,case,result)
            except Exception as exc:
                result.update(status="ERROR",reason=str(exc).splitlines()[0][:180])
            finally:
                page.close()
            rows.append(result)
            report.write_text(json.dumps(rows,ensure_ascii=False,indent=2))
            print(case["id"],result["status"],result.get("reason",result.get("errors",[])),flush=True)
            if len(rows)>=3 and all(r["status"]=="ERROR" for r in rows[-3:]):
                print("Stopped after three consecutive errors. Check both servers.")
                break
        browser.close()
    print("Cases run:",len(rows),"of",len(selected),dict(Counter(r["status"] for r in rows)))
    print("Review evidence in",report)
    if any(r["status"]!="REVIEW" for r in rows):
        raise SystemExit(1)


if __name__=="__main__":
    main()
