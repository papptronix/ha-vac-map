"""Everything that once went wrong, so it stays right."""
from test_card import AT, drag_on, on_plan, tap


def summary(pg):
    return pg.locator(".sum").inner_text()


def test_a_tap_never_presses_what_opens_under_it(browser):
    ctx = browser.new_context(viewport={"width": 402, "height": 874}, has_touch=True, is_mobile=True)
    pg = ctx.new_page()
    pg.goto("http://127.0.0.1:8099/demo/")
    pg.wait_for_function("window.demo && demo.el._built")
    pg.evaluate("demo.set('vacuum.robot_0', 'docked')")
    pg.wait_for_timeout(500)
    for name in ("Garage", "Office", "Living room", "Kitchen", "Hall", "Bathroom"):
        pg.touchscreen.tap(*pg.evaluate(AT, name))
        pg.wait_for_timeout(250)
        assert pg.evaluate("demo.el._sheetRoom?.r.name") == name
        pg.evaluate("demo.el._close()")
    assert pg.evaluate("demo.calls") == []
    ctx.close()


def test_never_all_locked_while_something_does_not_answer(page):
    pg = page()
    assert "All locked" in summary(pg)
    pg.evaluate("demo.set('lock.front', 'unavailable')")
    assert "All locked" not in summary(pg) and "Front door not responding" in summary(pg)
    assert pg.locator(".lk.na").count() == 1
    pg.evaluate("demo.set('lock.front', 'locked')")
    pg.evaluate("demo.set('cover.garage', 'unavailable')")
    assert "All locked" not in summary(pg) and "Garage door not responding" in summary(pg)


def test_a_lock_on_an_inside_door_counts(page):
    pg = page()
    pg.evaluate("""() => { const c = structuredClone(demo.config); c.floors[0].doors.push({ name: 'Garage entry', at: [940, 700, 940, 790], lock: 'lock.entry' }); demo.el.setConfig(c); demo.change({ states: { ...demo.states(), 'lock.entry': { entity_id: 'lock.entry', state: 'unlocked', attributes: {} } } }); }""")
    pg.wait_for_timeout(500)
    assert "Garage entry unlocked" in summary(pg)


def test_rooms_open_after_a_theme_change_and_by_keyboard(page):
    pg = page()
    tap(pg, "Office")
    pg.evaluate("demo.change({ themes: { darkMode: true } })")
    pg.wait_for_timeout(600)
    tap(pg, "Office")
    assert pg.locator(".sheet").is_visible()
    pg.keyboard.press("Escape")
    pg.evaluate("demo.el._close()")
    pg.get_by_role("button", name="Kitchen", exact=True).focus()
    pg.keyboard.press("Enter")
    assert "Kitchen" in pg.locator(".sheet").inner_text()
    pg.keyboard.press("Escape")
    assert pg.locator(".sheet").count() == 0
    assert pg.evaluate("demo.el.shadowRoot.activeElement.textContent") == "Kitchen"


def test_the_sheet_keeps_its_buttons_while_values_change(page):
    pg = page()
    tap(pg, "Office")
    pg.evaluate("window.kept = demo.el.shadowRoot.querySelector('.tg')")
    pg.evaluate("demo.set('sensor.office_temperature', '23.5')")
    pg.evaluate("demo.set('light.office', 'off')")
    assert "23.5" in pg.locator(".sheet").inner_text()
    assert pg.evaluate("kept.isConnected && kept.getAttribute('aria-checked')") == "false"


def test_light_groups(page):
    pg = page()
    pg.evaluate("""() => { const h = demo.hass(), g = { entity_id: 'light.garage_all', state: 'on', attributes: { entity_id: ['light.hidden_a', 'light.hidden_b'], brightness: 255 } };
      demo.change({ states: { ...h.states, 'light.garage_all': g }, entities: { ...h.entities, 'light.garage_all': { entity_id: 'light.garage_all', area_id: 'garage' } } }); }""")
    assert "light.garage_all" in pg.evaluate("demo.el._rooms.find((r) => r.r.name === 'Garage').x.lights"), "its lights are hidden: the group stands for them"
    pg.evaluate("demo.set('light.garage_all', 'on', { entity_id: ['light.garage', 'light.garage_lamp'] })")
    assert "light.garage_all" not in pg.evaluate("demo.el._rooms.find((r) => r.r.name === 'Garage').x.lights"), "its lights are all here"


def test_a_device_that_moves_to_another_area(page):
    pg = page()
    pg.evaluate("""() => { const h = demo.hass(); demo.change({ states: { ...h.states, 'light.moved': { entity_id: 'light.moved', state: 'on', attributes: {} } }, entities: { ...h.entities, 'light.moved': { entity_id: 'light.moved', device_id: 'd1' } }, devices: { ...h.devices, d1: { id: 'd1', area_id: 'hall' } } }); }""")
    has = "(n) => demo.el._rooms.find((r) => r.r.name === n).x.lights.includes('light.moved')"
    assert pg.evaluate(has, "Hall")
    pg.evaluate("demo.change({ devices: { ...demo.hass().devices, d1: { id: 'd1', area_id: 'garage' } } })")
    assert pg.evaluate(has, "Garage") and not pg.evaluate(has, "Hall")


def test_one_vacuum_for_two_floors_is_shown_once(page):
    pg = page("", 1200)
    pg.evaluate("""() => { const c = structuredClone(demo.config); c.floors[1].vacuum = 'vacuum.robot_0'; demo.el.setConfig(c); }""")
    pg.evaluate("demo.map(1, demo.FLOORS[1], { robot: [660, 300] })")
    pg.wait_for_timeout(800)
    assert pg.evaluate("demo.el._bots.map((b) => b.g.visible)") == [False, True]
    pg.evaluate("demo.set('vacuum.robot_0', 'docked')")
    pg.wait_for_timeout(500)
    assert pg.evaluate("demo.el._bots.some((b) => b.g.visible)") is False


def test_nothing_is_drawn_for_a_floor_you_do_not_see(page):
    pg = page()
    pg.evaluate("demo.set('vacuum.robot_0', 'docked')")
    pg.evaluate("demo.set('binary_sensor.bedroom_motion', 'on')")
    pg.wait_for_timeout(1500)
    drawn = "async () => { const f = demo.el._r.info.render.frame; await new Promise((r) => setTimeout(r, 1200)); return demo.el._r.info.render.frame - f; }"
    assert pg.evaluate(drawn) == 0


def test_cards_that_are_gone_free_the_graphics_memory(page):
    pg = page()
    pg.evaluate("""async () => { window.old = []; for (let i = 0; i < 3; i++) { const c = document.createElement('vac-map-card'); c.setConfig(demo.config); document.body.append(c); c.hass = demo.hass(); old.push(c); await new Promise((r) => setTimeout(r, 300)); c.remove(); } }""")
    pg.wait_for_timeout(3600)
    assert pg.evaluate("old.every((c) => !c._built)")
    pg.evaluate("document.body.append(old[0])")
    pg.wait_for_function("old[0]._built")


def test_a_map_that_comes_late(page):
    pg = page("empty")
    pg.evaluate("""() => { window.pic = demo.states()['image.robot_0_map'].attributes.entity_picture; demo.set('image.robot_0_map', 'unavailable', { entity_picture: undefined });
      demo.el.setConfig({ floors: [{ name: 'Down', map: 'image.robot_0_map' }, { name: 'Up', map: 'image.robot_1_map' }] }); }""")
    pg.wait_for_function("demo.el._built && demo.el._floors.length === 1")
    assert pg.evaluate("demo.el._floors[0].level") == 1, "upstairs alone is still upstairs"
    pg.evaluate("demo.set('image.robot_0_map', 'now', { entity_picture: pic })")
    pg.wait_for_function("demo.el._floors.length === 2")


def test_bad_yaml_gives_a_message_not_a_blank_card(page):
    pg = page("empty")
    said = """(c) => { try { document.createElement('vac-map-card').setConfig(c); return ''; } catch (e) { return e.message; } }"""
    square = [[0, 0], [100, 0], [100, 100], [0, 100]]
    assert "at" in pg.evaluate(said, {"floors": [{"rooms": [{"points": square}], "doors": [{"name": "Front"}]}]})
    assert "number" in pg.evaluate(said, {"floors": [{"rooms": [{"points": square}], "open": [["<img src=x onerror=window.bad=1>", 0, 0, 0]]}]})
    assert "shape" in pg.evaluate(said, {"floors": [{"rooms": [{"name": "A"}]}]})
    assert pg.evaluate("window.bad") is None


# ---- the setup screen ----
def test_the_first_tap_after_typing_counts(page):
    pg = page("edit")
    pg.mouse.click(*on_plan(pg, 300, 350))
    pg.get_by_label("Name").nth(1).fill("Lounge")
    pg.mouse.click(*on_plan(pg, 950, 200))
    assert pg.get_by_label("Name").nth(1).input_value() == "Kitchen"
    assert pg.evaluate("demo.config.floors[0].rooms[0].name") == "Lounge"
    assert "Lounge" in pg.evaluate("demo.el.shadowRoot.querySelector('svg').textContent")


def test_a_swipe_over_the_drawing_is_not_a_tap(page):
    pg = page("edit")
    pg.get_by_role("button", name="Doors").click()
    n = pg.evaluate("demo.config.floors[0].doors.length")
    drag_on(pg, (250, 700), (260, 908))
    assert pg.evaluate("demo.config.floors[0].doors.length") == n


def test_reading_again_keeps_the_setup(page):
    pg = page("empty&edit")
    pg.get_by_role("button", name="Add a floor").click()
    pg.wait_for_function("demo.config.floors[0]?.rooms?.length === 6")
    pg.get_by_role("button", name="Draw").click()
    drag_on(pg, (105, 105), (300, 260))
    pg.get_by_label("Kind").select_option("stairs")
    pg.get_by_role("button", name="Erase").click()
    drag_on(pg, (1000, 20), (1300, 430))
    pg.get_by_role("button", name="Doors").click()
    pg.mouse.click(*on_plan(pg, 250, 912))
    before = pg.evaluate("demo.config.floors[0]")
    # the map grew by 3 m to the left: every number on the picture moves
    pg.evaluate("""() => { const f = structuredClone(demo.FLOORS[0]); f.rooms.forEach((r) => (r[2] += 300)); f.open.forEach((o) => { o[0] += 300; o[2] += 300; }); f.furniture.forEach((r) => (r[0] += 300)); f.dock[0] += 300; demo.map(0, f); }""")
    pg.get_by_text("Read the map again").click()
    pg.wait_for_function("demo.config.floors[0].size[0] !== %d" % before["size"][0])
    after = pg.evaluate("demo.config.floors[0]")
    assert sorted(r["name"] for r in after["rooms"]) == sorted(r["name"] for r in before["rooms"])
    for r in before["rooms"]:
        o = next(q for q in after["rooms"] if q["name"] == r["name"] and q.get("kind") == r.get("kind"))
        assert o.get("area") == r.get("area")
        assert all(abs(p[0] + 300 - q[0]) <= 10 and abs(p[1] - q[1]) <= 10 for p, q in zip(sorted(r["points"]), sorted(o["points"]))), r["name"]
    assert abs(after["doors"][0]["at"][0] - before["doors"][0]["at"][0] - 300) <= 10
    assert len(after["open"]) == len(before["open"])


def test_reading_again_keeps_rooms_drawn_with_an_older_version(page):
    pg = page("edit")
    pg.get_by_role("button", name="Draw").click()
    drag_on(pg, (105, 105), (300, 260))
    pg.get_by_label("Name").nth(1).fill("Closet")
    pg.get_by_label("Name").nth(1).blur()
    pg.evaluate("() => { const c = structuredClone(demo.config); for (const r of c.floors[0].rooms) { delete r.drawn; delete r.app; } demo.el.setConfig(c); }")
    pg.get_by_text("Read the map again").click()
    pg.wait_for_function("demo.config.floors[0].dock && demo.config.floors[0].size")
    names = pg.evaluate("demo.config.floors[0].rooms.map((r) => r.name)")
    assert sorted(names) == ["Bathroom", "Closet", "Garage", "Hall", "Kitchen", "Living room", "Office"]


def test_another_map_picked_while_one_is_read(page):
    pg = page("empty&edit")
    pg.evaluate("""() => { const real = demo.hass().callService; demo.change({ callService: async (...a) => { if (a[1] === 'get_maps' && a[3].entity_id === 'vacuum.robot_0') await new Promise((r) => setTimeout(r, 1500)); return real(...a); } }); }""")
    pg.get_by_role("button", name="Add a floor").click()
    pg.wait_for_timeout(700)
    pg.locator("[data-f=map]").select_option("image.robot_1_map")
    pg.wait_for_function("demo.config.floors[0]?.rooms?.length")
    pg.wait_for_timeout(2000)
    f = pg.evaluate("demo.config.floors[0]")
    assert f["map"] == "image.robot_1_map" and f["vacuum"] == "vacuum.robot_1" and "Landing" in [r["name"] for r in f["rooms"]]
