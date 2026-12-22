"""The built card in a real browser, on the demo's pretend Home Assistant. Run: npm run build && pytest test_browser"""
import subprocess
import time

import pytest
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8099/demo/"


@pytest.fixture(scope="session")
def browser():
    server = subprocess.Popen(["node", "demo/serve.mjs"], stdout=subprocess.PIPE)
    server.stdout.readline()
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        yield b
        b.close()
    server.kill()


@pytest.fixture
def page(browser):
    pages = []

    def make(query="", width=440, height=900):
        pg = browser.new_page(viewport={"width": width, "height": height})
        pg.problems = []
        pg.on("pageerror", lambda e: pg.problems.append(str(e)))
        pg.on("console", lambda m: pg.problems.append(m.text) if m.type == "error" and "favicon" not in m.text and "404" not in m.text else None)
        pg.goto(URL + "?" + query)
        pg.wait_for_function("window.demo && (demo.el._built || demo.el.shadowRoot?.querySelector('.msg, .e'))")
        pg.wait_for_timeout(500)
        pages.append(pg)
        return pg

    yield make
    for pg in pages:
        assert pg.problems == []
        pg.close()


AT = """(name) => { const el = demo.el, r = el._rooms.find((x) => x.r.name === name), v = r.anchor.clone(); v.x += r.fl.dx; v.y = 0; v.project(el._camera);
  const b = el._r.domElement.getBoundingClientRect(); return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height]; }"""


def tap(pg, name):
    pg.mouse.click(*pg.evaluate(AT, name))


def level(pg, name):
    """How bright a room's part of the light map is."""
    return pg.evaluate("""(name) => { const el = demo.el; for (const fl of el._floors) { const lm = fl.lm, k = lm.rooms.findIndex((r) => r.r.name === name); if (k < 0) continue;
      let s = 0, n = 0; for (let i = 0; i < lm.N; i++) if (lm.room[i] === k) { s += lm.now[i * 4 + 3]; n++; } return s / n; } }""", name)


def test_a_room_opens_its_sheet_and_switches_its_lights(page):
    pg = page()
    tap(pg, "Office")
    sheet = pg.locator(".sheet")
    assert "Office" in sheet.inner_text() and "20.2 °C" in sheet.inner_text()
    assert pg.evaluate("demo.calls.length") == 0, "a tap on a room never switches anything"
    before = level(pg, "Office")
    sheet.get_by_text("All off").click()
    pg.wait_for_timeout(1000)
    assert pg.evaluate("demo.calls.at(-1).slice(0, 2)") == ["light", "turn_off"]
    assert level(pg, "Office") < before * 0.4
    sheet.get_by_role("switch").first.click()
    assert pg.evaluate("demo.states()['light.office'].state") == "on"
    sheet.get_by_label("Close").click()
    assert sheet.count() == 0


def test_light_passes_openings_but_not_walls_or_shut_doors(page):
    pg = page()
    assert level(pg, "Hall") > 0.03, "from the living room, through the opening"
    pg.evaluate("Object.keys(demo.states()).filter((e) => e.startsWith('light.')).forEach((e) => demo.set(e, 'off'))")
    pg.evaluate("demo.set('media_player.living_tv', 'off')")
    pg.wait_for_timeout(1000)
    assert max(level(pg, n) for n in ("Hall", "Office", "Garage", "Living room")) == 0
    pg.evaluate("demo.set('media_player.living_tv', 'playing')")
    pg.wait_for_timeout(1000)
    assert level(pg, "Living room") > 0.05 and level(pg, "Garage") < 0.01


def test_doors_locks_and_motion(page):
    pg = page()
    assert "All locked" in pg.locator(".sum").inner_text()
    pg.evaluate("demo.set('lock.front', 'unlocked')")
    pg.evaluate("demo.set('cover.garage', 'open')")
    text = pg.locator(".sum").inner_text()
    assert "Front door unlocked" in text and "Garage door open" in text
    pg.locator(".sum").get_by_text("Garage door open").click()
    assert pg.evaluate("demo.more") == "cover.garage"
    pg.evaluate("demo.set('binary_sensor.kitchen_motion', 'on')")
    pg.wait_for_timeout(1200)
    assert pg.evaluate("Math.max(...demo.el._floors[0].lm.vnow)") > 0.3
    pg.evaluate("demo.set('binary_sensor.kitchen_motion', 'off')")
    pg.wait_for_timeout(1200)
    assert pg.evaluate("Math.max(...demo.el._floors[0].lm.vnow)") == 0


def test_the_robot_is_where_the_map_shows_it(page):
    pg = page()
    pg.wait_for_function("demo.el._bots[0].g.visible")
    x, z = pg.evaluate("[demo.el._bots[0].g.position.x, demo.el._bots[0].g.position.z]")
    assert abs(x - 860) < 5 and abs(z - 560) < 5
    pg.evaluate("demo.set('vacuum.robot_0', 'docked')")
    assert not pg.evaluate("demo.el._bots[0].g.visible")


def test_floors_change_and_a_theme_change_leaves_nothing_behind(page):
    pg = page()
    pg.get_by_role("tab", name="Upstairs").click()
    pg.wait_for_timeout(700)
    assert pg.evaluate("[demo.el._floor, demo.el.shadowRoot.querySelectorAll('.ghost').length]") == [1, 0]
    first = None
    for dark in ("true", "false", "true", "false"):
        pg.evaluate("(d) => { demo.el.hass = { ...demo.el._hass, themes: { darkMode: d === 'true' } }; }", dark)
        pg.wait_for_timeout(600)
        now = pg.evaluate("({...demo.el._r.info.memory})")
        first = first or now
        assert now == first
    assert pg.evaluate("demo.el._floor") == 1


def test_all_floors_side_by_side_when_wide_and_every_weather(page):
    pg = page("weather=pouring", 1200)
    assert pg.evaluate("demo.el._wide") and not pg.locator(".seg").is_visible()
    for w in ("snowy", "fog", "sunny", "cloudy"):
        pg.evaluate("(w) => demo.set('weather.home', w)", w)
        pg.wait_for_timeout(150)


def test_a_new_card_shows_the_house_at_once(page):
    pg = page("stub")
    pg.wait_for_function("demo.el._built")
    assert pg.evaluate("demo.el._rooms.length") == 6
    assert "Pick your vacuum's map" in page("empty").locator(".msg").inner_text()


# ---- the setup screen ----
SVG = """([x, y]) => { const s = demo.el.shadowRoot.querySelector('svg'), p = new DOMPoint(x, y).matrixTransform(s.getScreenCTM()); return [p.x, p.y]; }"""


def on_plan(pg, x, y):
    pg.locator("svg").scroll_into_view_if_needed()
    return pg.evaluate(SVG, [x, y])


def test_setup_from_nothing_to_a_named_house(page):
    pg = page("empty&edit")
    pg.get_by_role("button", name="Add a floor").click()
    pg.wait_for_function("demo.config.floors[0]?.rooms?.length === 6")
    f = pg.evaluate("demo.config.floors[0]")
    assert {r["name"] for r in f["rooms"]} == {"Living room", "Kitchen", "Hall", "Office", "Bathroom", "Garage"}
    assert next(r for r in f["rooms"] if r["name"] == "Living room")["area"] == "living_room"
    assert f["vacuum"] == "vacuum.robot_0" and len(f["open"]) == 6
    # rename a room
    pg.mouse.click(*on_plan(pg, 300, 350))
    pg.get_by_label("Name").nth(1).fill("Lounge")
    pg.get_by_label("Name").nth(1).blur()
    assert "Lounge" in pg.evaluate("demo.config.floors[0].rooms.map((r) => r.name)")
    # reading again keeps what was set
    pg.get_by_text("Read the map again").click()
    pg.wait_for_timeout(1500)
    assert "Lounge" in pg.evaluate("demo.config.floors[0].rooms.map((r) => r.name)")


def test_setup_doors_openings_tvs_draw_and_erase(page):
    pg = page("edit")
    pg.get_by_role("button", name="Doors").click()
    pg.mouse.click(*on_plan(pg, 250, 912))
    pg.get_by_label("Open/closed sensor").select_option("binary_sensor.front")
    d = pg.evaluate("demo.config.floors[0].doors.at(-1)")
    assert d["contact"] == "binary_sensor.front" and d["at"][1] == d["at"][3] == 910 and d["at"][2] - d["at"][0] == 95
    pg.get_by_role("button", name="Openings").click()
    n = pg.evaluate("demo.config.floors[0].open.length")
    pg.mouse.click(*on_plan(pg, 250, 580))
    assert pg.evaluate("demo.config.floors[0].open.length") == n - 1, "a tap on an opening closes it"
    pg.mouse.click(*on_plan(pg, 250, 580))
    assert pg.evaluate("demo.config.floors[0].open.length") == n, "and one on the wall opens it"
    pg.get_by_role("button", name="TVs").click()
    pg.mouse.click(*on_plan(pg, 960, 120))
    pg.get_by_label("TV").select_option("media_player.living_tv")
    assert pg.evaluate("demo.config.floors[0].tvs.at(-1).side") == [0, 1]

    def drag(a, b):
        pg.mouse.move(*on_plan(pg, *a)); pg.mouse.down(); pg.mouse.move(*on_plan(pg, *b), steps=4); pg.mouse.up()

    pg.get_by_role("button", name="Draw").click()
    drag((108, 100), (300, 260))
    rooms = pg.evaluate("demo.config.floors[0].rooms")
    assert len(rooms) == 7 and rooms[-1]["points"][0] == [100, 100]
    assert len(rooms[0]["points"]) == 6, "the living room made way"
    pg.get_by_label("Kind").select_option("stairs")
    pg.get_by_role("button", name="Erase").click()
    drag((1000, 20), (1300, 440))
    rooms = pg.evaluate("demo.config.floors[0].rooms")
    assert max(p[0] for p in next(r for r in rooms if r["name"] == "Kitchen")["points"]) == 1000
    # what the editor makes, the card can draw
    pg.evaluate("""() => { const c = document.createElement('vac-map-card'); c.setConfig(demo.config); document.body.append(c); c.hass = { ...demo.el._hass }; demo.el2 = c; }""")
    pg.wait_for_function("demo.el2._built && demo.el2._rooms.length === 13")


def test_setup_works_on_a_turned_plan(page):
    pg = page("edit")
    pg.get_by_label("Turn this floor").select_option("90")
    pg.mouse.click(*on_plan(pg, -350, 300))  # the living room, a quarter-turn on
    assert pg.get_by_label("Name").nth(1).input_value() == "Living room"
    assert pg.evaluate("[demo.config.floors[0].rotate, demo.config.floors[1].rotate]") == [90, None], "each floor turns on its own"
