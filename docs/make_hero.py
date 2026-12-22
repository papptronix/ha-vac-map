"""Hero picture ideas for the README, from the demo's made-up house. Run after a build: python docs/make_hero.py <out folder> [a b c d e]"""
import base64
import io
import subprocess
import sys
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

OUT = Path(sys.argv[1])
WANT = sys.argv[2:] or list("abcde")
URL = "http://127.0.0.1:8099/demo/?"
LOGO = base64.b64encode((Path(__file__).parent / "brand" / "logo@2x.png").read_bytes()).decode()
ICON = base64.b64encode((Path(__file__).parent / "brand" / "icon.png").read_bytes()).decode()
CSS = """*{margin:0;box-sizing:border-box}body{width:1600px;height:100vh;overflow:hidden;position:relative;color:#f3ead2;font-family:-apple-system,'SF Pro Display',Inter,sans-serif;
  background:radial-gradient(1100px 700px at 50% 42%,#1b1d2b 0,#0b0b10 60%,#050506 100%)} img{position:absolute;display:block}
  h1{font-family:Didot,'Bodoni 72',serif;font-weight:400;position:absolute;background:linear-gradient(#f9ebb8,#d8ad48 55%,#a8781f);-webkit-background-clip:text;color:transparent;letter-spacing:1px;line-height:1.12;padding-bottom:.18em}
  p{position:absolute;color:#b9b3a4;font-size:24px;letter-spacing:.2px}.gold{color:#d8ad48}.rule{position:absolute;height:1px;background:linear-gradient(90deg,transparent,#d8ad48aa,transparent)}"""
RENDER = """async ([w, h, az, zoom, floor, sky, off, flat]) => { const el = demo.el;
  if (off === 'garage') for (const e of ['light.garage', 'light.garage_lamp']) demo.set(e, 'on', { rgb_color: [255, 226, 190], brightness: 150 });
  if (off === true) for (const e of Object.keys(demo.states())) if (e.startsWith('light.') || e === 'media_player.living_tv') demo.set(e, 'off'); if (sky) el._sunAt = () => sky; el._floor = floor; el._wide = false; el._frame(); el._update();
  const lm = (n) => { for (let i = 0; i < 80; i++) for (const a of [...el._anim]) a.tick(performance.now() + i * 40 + n); }; lm(0); lm(4000);
  el._r.setPixelRatio(1); el._r.setSize(w, h, false); el._camera.aspect = w / h; el._view.az = az; el._view.zoom = zoom; el._r.shadowMap.needsUpdate = true; el._applyView(); el._bots.forEach((b) => b.g.visible = b.g.visible && floor === 0);
  if (flat) { // the vacuum's own map, lying where the house stands: the same camera, so the two line up
    const { FLOORS, drawMap } = await import('./house.mjs'), m = drawMap(FLOORS[0], { zone: false }), c = document.createElement('canvas'); c.width = m.width; c.height = m.height;
    c.getContext('2d').putImageData(new ImageData(m.data, m.width, m.height), 0, 0);
    const fl = el._floors[0], floorMesh = fl.g.children.find((q) => Array.isArray(q.material) && q.material[0].map), Tex = floorMesh.material[0].map.constructor, rip = el._rooms[0].ripple[0], Plane = el._tvs[0].glow.geometry.constructor;
    const t = new Tex(c); t.colorSpace = 'srgb'; const mat = rip.material.clone(); mat.color.setHex(0xffffff); mat.map = t; mat.opacity = 1; mat.toneMapped = false;
    const W = m.width * 1.25, H = m.height * 1.25, g = new Plane(W, H); g.rotateX(-Math.PI / 2); const q = new rip.constructor(g, mat); q.position.set(W / 2, 0, H / 2);
    const walls = fl.g.children.filter((o) => Array.isArray(o.material) && !o.material[0].map && !o.userData.pick);
    for (const o of fl.g.children) o.visible = flat === 'walls' && walls.includes(o);
    if (flat === 'walls') { const w = walls[0].material; w[0].color.setHex(0xe2c27a); w[1].color.setHex(0x8b93ad); } fl.g.add(q); }
  el._r.render(el._scene, el._camera); return el._r.domElement.toDataURL(); }"""
MAP = """async () => { const { FLOORS, drawMap } = await import('./house.mjs'); const m = drawMap(FLOORS[0], { zone: false, robot: [860, 560] }), c = document.createElement('canvas'); c.width = m.width; c.height = m.height;
  c.getContext('2d').putImageData(new ImageData(m.data, m.width, m.height), 0, 0); return c.toDataURL(); }"""


def picture(data, crop=True):
    im = Image.open(io.BytesIO(base64.b64decode(data.split(",")[1]))).convert("RGBA")
    return im.crop(im.getbbox()) if crop else im


def tag(im, x, y, w, extra=""):
    b = io.BytesIO()
    im.save(b, "PNG")
    return f'<img src="data:image/png;base64,{base64.b64encode(b.getvalue()).decode()}" style="left:{x}px;top:{y}px;width:{w}px;{extra}">'


server = subprocess.Popen(["node", "demo/serve.mjs"], stdout=subprocess.PIPE)
server.stdout.readline()
with sync_playwright() as p:
    b = p.chromium.launch()

    def house(query, floor=0, az=0.0, zoom=1.0, sky=None, size=(2000, 1500), off=False, flat=False, crop=True):
        pg = b.new_page(viewport={"width": 470, "height": 900})
        pg.goto(URL + query)
        pg.wait_for_timeout(2500)
        d = pg.evaluate(RENDER, [*size, az, zoom, floor, sky, off, flat])
        pg.close()
        return picture(d, crop)

    def page(name, body, h=800):
        pg = b.new_page(viewport={"width": 1600, "height": h}, device_scale_factor=1.5)
        pg.set_content(f"<style>{CSS}</style>{body}")
        pg.wait_for_timeout(400)
        pg.screenshot(path=str(OUT / f"hero-{name}.png"))
        pg.close()

    night = house("dark&width=440")
    if "a" in WANT:  # from the map to the home
        pg = b.new_page()
        pg.goto(URL + "width=440")
        flat = picture(pg.evaluate(MAP))
        pg.close()
        page("a", f"""<h1 style="left:0;right:0;top:64px;text-align:center;font-size:62px">Your vacuum already drew your home.</h1><p style="left:0;right:0;top:156px;text-align:center">Vac Map brings it to life.</p>
          {tag(flat, 90, 300, 520, 'opacity:.92;transform:perspective(1400px) rotateX(24deg) rotateZ(-9deg);filter:drop-shadow(0 30px 40px #000)')}
          <svg style="position:absolute;left:640px;top:450px" width="110" height="60" viewBox="0 0 110 60" fill="none" stroke="#d8ad48" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 30H100M80 12l22 18-22 18"/></svg>{tag(night, 770, 215, 770)}""")
    if "b" in WANT:  # the house at night, nothing else
        up = house("dark&width=440", 1)
        page("b", f"""{tag(up, 800, 40, 640)}{tag(night, 610, 330, 640, 'filter:drop-shadow(0 40px 60px #000)')}<img src="data:image/png;base64,{LOGO}" style="left:80px;top:250px;width:430px">
          <h1 style="left:92px;top:420px;font-size:44px;width:520px">Your home, live in 3D.</h1><p style="left:94px;top:494px;width:450px;line-height:1.5;font-size:22px">Made from your robot vacuum's map.</p>""")
    if "c" in WANT:  # one house, a whole day
        day = [("Morning", house("dark&width=440", sky={"el": 9, "az": 95}, off=True), "#4a3520,#17110c"), ("Noon", house("width=440", sky={"el": 50, "az": 205}, off=True), "#f4f6fb,#cfd6e4"), ("Night", night, "#1d2140,#07070c")]
        page("c", "".join(f"""<div style="position:absolute;left:{i * 533.4}px;top:170px;width:534px;height:630px;background:radial-gradient(430px 380px at 50% 46%,{bg})"></div>{tag(im, i * 533.4 + 7, 270, 520)}
          <p style="left:{i * 533.4}px;width:533px;text-align:center;top:716px;font-size:20px;letter-spacing:4px;text-transform:uppercase;color:{'#4d5260' if n == 'Noon' else '#d8bd7a'}">{n}</p>""" for i, (n, im, bg) in enumerate(day))
             + """<div style="position:absolute;left:0;right:0;top:0;height:170px;background:#08080a;border-bottom:1px solid #d8ad4866"></div><h1 style="left:0;right:0;top:48px;text-align:center;font-size:58px">The light at home, all day long.</h1>""")
    if "d" in WANT:  # the map becomes the house
        three, flat = house("dark&width=440", crop=False, off="garage"), house("dark&width=440", flat=True, crop=False)
        x0, y0, x1, y1 = three.getbbox()
        k = 1010 / (x1 - x0)
        full = f"position:absolute;left:{295 - x0 * k:.0f}px;top:{170 - y0 * k:.0f}px;width:{2000 * k:.0f}px"
        cut = lambda im, clip: tag(im, 0, 0, 10).replace("left:0px;top:0px;width:10px;", full.replace("position:absolute;", "") + ";")  # noqa: E731
        page("d", f"""<div style="position:absolute;inset:0;clip-path:polygon(0 0,800px 0,540px 800px,0 800px)">{cut(flat, 0)}</div><div style="position:absolute;inset:0;clip-path:polygon(800px 0,1600px 0,1600px 800px,540px 800px)">{cut(three, 0)}</div>
          <svg style="position:absolute;inset:0" width="1600" height="800"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0.16" stop-color="#d8ad48" stop-opacity="0"/><stop offset="0.35" stop-color="#ffeebb"/><stop offset="0.7" stop-color="#d8ad48"/><stop offset="0.95" stop-color="#d8ad48" stop-opacity="0"/></linearGradient></defs><path d="M798.7 0L801.3 0L541.3 800L538.7 800Z" fill="url(#g)"/></svg>
          <h1 style="left:0;right:0;top:40px;text-align:center;font-size:58px">Build your floor plan from a vacuum map.</h1>""")
    if "e" in WANT:  # building it: the map, the walls, the home
        head = "Build your floor plan from a vacuum map."
        steps = [("The map", house("dark&width=440", flat=True)), ("The walls", house("dark&width=440", flat="walls", off=True)), ("Your home, live", house("dark&width=440", off="garage"))]
        spots = [(28, 248, 460), (522, 212, 490), (1040, 172, 548)]
        arrow = lambda x, y: f"""<svg style="position:absolute;left:{x}px;top:{y}px" width="64" height="36" viewBox="0 0 110 60" fill="none" stroke="#d8ad48" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 30H100M80 12l22 18-22 18"/></svg>"""  # noqa: E731
        page("e", f"""<h1 style="left:0;right:0;top:48px;text-align:center;font-size:66px">{head}</h1>""" + "".join(tag(im, x, y, w) + f"""<p style="left:{x}px;width:{w}px;text-align:center;top:592px;font-size:23px;color:#cdbb8a;letter-spacing:.5px">{n}</p>""" for (n, im), (x, y, w) in zip(steps, spots)) + arrow(468, 372) + arrow(992, 372), 680)
    b.close()
server.kill()
