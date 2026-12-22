"""The pictures in the README, from the demo's made-up house. Run after a build: python docs/make_pictures.py"""
import io
import subprocess

from PIL import Image, ImageDraw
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

    rounded(shot("dark", 1180, 900), 40).save("docs/house.png", optimize=True)

    def sheet(pg):
        x, y = pg.evaluate("""() => { const el = demo.el, r = el._rooms.find((x) => x.r.name === 'Living room'), v = r.anchor.clone().project(el._camera), b = el._r.domElement.getBoundingClientRect();
          return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height]; }""")
        pg.mouse.click(x, y)

    phones = [shot("hour=11&width=430", 462, 800), shot("dark&weather=pouring&width=430", 462, 800), shot("dark&width=430", 462, 800, do=sheet)]
    h = max(i.height for i in phones)
    out = Image.new("RGBA", (sum(i.width for i in phones) + 80, h), (0, 0, 0, 0))
    x = 0
    for i in phones:
        out.paste(rounded(i, 40), (x, 0), i)
        x += i.width + 40
    out.save("docs/phone.png", optimize=True)
    ed = shot("edit&width=430", 462, 1200, "vac-map-card-editor", lambda pg: pg.locator("path.rm").nth(1).click(position={"x": 30, "y": 60}))
    page = Image.new("RGBA", (ed.width + 60, ed.height + 60), (255, 255, 255, 255))
    page.paste(ed, (30, 30), ed)
    rounded(page, 40).save("docs/setup.png", optimize=True)
    b.close()
server.kill()
