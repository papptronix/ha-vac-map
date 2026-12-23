"""The pictures in the README, from the demo's made-up house. Run after a build: python docs/make_pictures.py"""
import io
import subprocess

from pathlib import Path

from PIL import Image, ImageDraw
from phones import fan
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8099/demo/?"


def rounded(im, r):
    m = Image.new("L", im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    im.putalpha(m)
    return im


server = subprocess.Popen(["node", "demo/serve.mjs"], stdout=subprocess.PIPE)
server.stdout.readline()
with sync_playwright() as p:
    b = p.chromium.launch()

    def shot(query, w, h, clip="vac-map-card", do=None):
        pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=2)
        pg.goto(URL + query)
        pg.wait_for_timeout(2500)
        if do:
            do(pg)
            pg.wait_for_timeout(1200)
        im = Image.open(io.BytesIO(pg.locator(clip).screenshot())).convert("RGBA")
        pg.close()
        return im

    def sheet(pg):
        x, y = pg.evaluate("""() => { const el = demo.el, r = el._rooms.find((x) => x.r.name === 'Living room'), v = r.anchor.clone().project(el._camera), b = el._r.domElement.getBoundingClientRect();
          return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height]; }""")
        pg.mouse.click(x, y)

    # Three phones: a plain dashboard with the card on it, by day, on a wet night, and with a room opened.
    TILES = [("Front door", "Locked"), ("Thermostat", "Heat · 21 °C"), ("Vacuum", "Cleaning"), ("Good night", "Scene"), ("Porch light", "On"), ("Washer", "Off")]

    def phone(query, dark, do=None):
        ink, soft, back, tile = ("#e3e3e3", "#9aa0a6", "#0b0d11", "#1b1f26") if dark else ("#23262b", "#6b7078", "#f3f4f7", "#ffffff")
        pg = b.new_page(viewport={"width": 390, "height": 790}, device_scale_factor=2)
        pg.goto(URL + query + "&width=370")
        pg.wait_for_timeout(2500)
        pg.add_style_tag(content=f"""html,body{{background:{back}!important;margin:0!important;padding:0!important;overflow:hidden}} .top,.bot{{font-family:system-ui,sans-serif;color:{ink}}}
          .top{{height:56px;display:flex;align-items:center;gap:14px;padding:0 18px;font-size:20px}} .top i{{width:22px;height:3px;background:{soft};box-shadow:0 -7px {soft},0 7px {soft}}}
          .bot{{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:14px 10px}} .bot div{{background:{tile};border-radius:16px;padding:15px;font-size:15px}} .bot small{{display:block;color:{soft};font-size:13px;margin-top:3px}}""")
        card = pg.locator("vac-map-card")
        pg.evaluate("""([tiles]) => { const c = document.querySelector('vac-map-card'); let n = c; while (n.parentElement !== document.body) n = n.parentElement; for (const e of [...document.body.children]) if (e !== n && !/SCRIPT|STYLE/.test(e.tagName)) e.style.display = 'none';
          n.style.cssText += ';margin:0;padding:0 10px;'; n.insertAdjacentHTML('beforebegin', '<div class="top"><i></i>Home</div>'); n.insertAdjacentHTML('afterend', `<div class="bot">${tiles.map(([a, b]) => `<div>${a}<small>${b}</small></div>`).join('')}</div>`); }""", [TILES])
        pg.wait_for_timeout(800)
        if do:
            do(pg)
            pg.wait_for_timeout(1200)
        png = pg.screenshot()
        pg.close()
        return png

    fan(b, [phone("hour=11", False), phone("dark&weather=pouring", True), phone("dark", True, sheet)], Path("docs/screens.png"))
    ed = shot("edit&width=430", 462, 1200, "vac-map-card-editor", lambda pg: pg.locator("path.rm").nth(1).click(position={"x": 30, "y": 60}))
    page = Image.new("RGBA", (ed.width + 60, ed.height + 60), (255, 255, 255, 255))
    page.paste(ed, (30, 30), ed)
    rounded(page, 40).save("docs/setup.png", optimize=True)
    b.close()
server.kill()
