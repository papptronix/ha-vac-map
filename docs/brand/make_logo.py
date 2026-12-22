"""The logo: icon.svg and logo.svg, and logo@2x.png for the README. Run: python docs/brand/make_logo.py (needs a Mac's Didot)"""
import math
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).parent
U, C, S, HT = 11.2, math.cos(math.radians(30)), math.sin(math.radians(30)), 2.3  # px per step, the drawing's slant, wall height


def at(x, y, z=0.0):
    return 256 + (x - y) * C * U, 256 + ((x + y - 10) * S - z + HT / 2) * U


def path(pts, close=True):
    return "M" + " L".join(f"{a:.1f},{b:.1f}" for a, b in pts) + (" Z" if close else "")


OUT = [(0, 0), (6.6, 0), (6.6, 2.4), (10, 2.4), (10, 10), (0, 10)]
ROOMS = {"lit": [(0, 0), (6.6, 0), (6.6, 5.6), (0, 5.6)], "a": [(6.6, 2.4), (10, 2.4), (10, 10), (5, 10), (5, 5.6), (6.6, 5.6)], "b": [(0, 5.6), (5, 5.6), (5, 10), (0, 10)]}
INNER = [((6.6, 2.4), (6.6, 3.0)), ((6.6, 5.0), (6.6, 5.6)), ((0, 5.6), (1.6, 5.6)), ((3.8, 5.6), (6.6, 5.6)), ((5, 5.6), (5, 6.4)), ((5, 8.6), (5, 10))]


def wall(a, b, face):
    return f'<path d="{path([at(*a), at(*b), at(*b, HT), at(*a, HT)])}" fill="{face}"/>'


def house():
    o = [f'<path d="{path([at(*p) for p in ROOMS["a"]])}" fill="#171a2b"/>', f'<path d="{path([at(*p) for p in ROOMS["b"]])}" fill="#141726"/>',
         f'<path d="{path([at(*p) for p in ROOMS["lit"]])}" fill="url(#lamp)"/>']
    o += [wall((0, 0), (6.6, 0), "url(#litwall)"), wall((6.6, 0), (6.6, 2.4), "url(#front)"), wall((6.6, 2.4), (10, 2.4), "#262a40"), wall((0, 0), (0, 5.6), "url(#litwall)"), wall((0, 5.6), (0, 10), "#20243a")]
    o += [wall(a, b, "url(#in)") for a, b in INNER]
    o += [wall((10, 2.4), (10, 10), "url(#front)"), wall((10, 10), (0, 10), "url(#front2)")]
    top = f'<path d="{path([at(*p, HT) for p in OUT])}"/>' + "".join(f'<path d="{path([at(*a, HT), at(*b, HT)], False)}"/>' for a, b in INNER)
    o.append(f'<g fill="none" stroke="#3b2805" stroke-width="9" stroke-linejoin="round" stroke-linecap="round" opacity=".55">{top}</g>')
    o.append(f'<g fill="none" stroke="url(#metal2)" stroke-width="6.5" stroke-linejoin="round" stroke-linecap="round">{top}</g>')
    return "\n  ".join(o)


def star(x, y, r):
    k = r * 0.22
    return f"M{x},{y - r} Q{x + k},{y - k} {x + r},{y} Q{x + k},{y + k} {x},{y + r} Q{x - k},{y + k} {x - r},{y} Q{x - k},{y - k} {x},{y - r} Z"


lx, ly = at(3.1, 2.7, 0.7)
ICON = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <radialGradient id="bg" cx="0.5" cy="0.38" r="0.75"><stop offset="0" stop-color="#23201b"/><stop offset="0.6" stop-color="#0d0c0a"/><stop offset="1" stop-color="#030303"/></radialGradient>
    <linearGradient id="metal" gradientUnits="userSpaceOnUse" x1="96" y1="84" x2="416" y2="428"><stop offset="0" stop-color="#6b4709"/><stop offset="0.14" stop-color="#c8922a"/><stop offset="0.27" stop-color="#fff4c2"/><stop offset="0.36" stop-color="#e2b54a"/><stop offset="0.5" stop-color="#7d560f"/><stop offset="0.63" stop-color="#d9a940"/><stop offset="0.74" stop-color="#fff0b0"/><stop offset="0.86" stop-color="#b9862a"/><stop offset="1" stop-color="#5e3e08"/></linearGradient>
    <linearGradient id="metal2" gradientUnits="userSpaceOnUse" x1="150" y1="180" x2="370" y2="330"><stop offset="0" stop-color="#c8922a"/><stop offset="0.3" stop-color="#f6dc8a"/><stop offset="0.5" stop-color="#fffbe6"/><stop offset="0.72" stop-color="#e6bc58"/><stop offset="1" stop-color="#a87a22"/></linearGradient>
    <linearGradient id="rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3d98a" stop-opacity=".85"/><stop offset=".5" stop-color="#7a5512" stop-opacity=".45"/><stop offset="1" stop-color="#f3d98a" stop-opacity=".75"/></linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffd877" stop-opacity=".16"/><stop offset="1" stop-color="#ffd877" stop-opacity="0"/></radialGradient>
    <radialGradient id="sky" cx="0.5" cy="0.32" r="0.7"><stop offset="0" stop-color="#1a1c2c"/><stop offset="0.7" stop-color="#0a0b12"/><stop offset="1" stop-color="#050507"/></radialGradient>
    <radialGradient id="innershade" cx="0.5" cy="0.5" r="0.5"><stop offset="0.82" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".65"/></radialGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fffbe8" stop-opacity="0"/><stop offset="0.5" stop-color="#fffbe8" stop-opacity=".75"/><stop offset="1" stop-color="#fffbe8" stop-opacity="0"/></linearGradient>
    <radialGradient id="lamp" gradientUnits="userSpaceOnUse" cx="{lx:.1f}" cy="{ly + 10:.1f}" r="66"><stop offset="0" stop-color="#ffe3a0"/><stop offset="0.45" stop-color="#e0a540"/><stop offset="1" stop-color="#7a5114"/></radialGradient>
    <linearGradient id="litwall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4709"/><stop offset="1" stop-color="#d29a37"/></linearGradient>
    <linearGradient id="front" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3410"/><stop offset="1" stop-color="#16110a"/></linearGradient>
    <linearGradient id="front2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4b16"/><stop offset="1" stop-color="#1f170b"/></linearGradient>
    <linearGradient id="in" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b410f"/><stop offset="1" stop-color="#241a0b"/></linearGradient>
    <radialGradient id="twinkle" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff3c8" stop-opacity=".75"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>
  </defs>
  <rect x="8" y="8" width="496" height="496" rx="112" fill="url(#bg)"/>
  <rect x="19" y="19" width="474" height="474" rx="101" fill="none" stroke="url(#rim)" stroke-width="2.5"/>
  <circle cx="256" cy="256" r="196" fill="url(#glow)"/>
  <circle cx="256" cy="256" r="130" fill="url(#sky)"/>
  <circle cx="256" cy="256" r="130" fill="url(#innershade)"/>
  <!-- the ring: a robot vacuum seen from above -->
  <circle cx="256" cy="256" r="150" fill="none" stroke="url(#metal)" stroke-width="42"/>
  <circle cx="256" cy="256" r="171" fill="none" stroke="#3b2805" stroke-opacity=".75" stroke-width="1.5"/>
  <circle cx="256" cy="256" r="129" fill="none" stroke="#3b2805" stroke-opacity=".7" stroke-width="2"/>
  <circle cx="256" cy="256" r="163" fill="none" stroke="#fff8dc" stroke-opacity=".35" stroke-width="2"/>
  <path d="M150 168 A 150 150 0 0 1 362 168" fill="none" stroke="url(#sheen)" stroke-width="7" stroke-linecap="round" opacity=".55"/>
  <!-- the map it made: a little house, one room lit -->
  {house()}
  <circle cx="{lx:.1f}" cy="{ly:.1f}" r="34" fill="url(#twinkle)"/>
  <path d="{star(round(lx, 1), round(ly, 1), 20)}" fill="#fffbe6"/>
  <circle cx="190" cy="176" r="2.2" fill="#f3d98a" opacity=".6"/><circle cx="322" cy="172" r="2.4" fill="#f3d98a" opacity=".7"/><circle cx="256" cy="150" r="1.8" fill="#f3d98a" opacity=".6"/><circle cx="342" cy="318" r="2" fill="#f3d98a" opacity=".5"/>
</svg>
'''
W = 812
LOGO = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} 256" width="{W}" height="256">
  <defs><linearGradient id="word" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6e3a1"/><stop offset="0.45" stop-color="#d8ad48"/><stop offset="0.55" stop-color="#b8862a"/><stop offset="1" stop-color="#8e6214"/></linearGradient></defs>
  {ICON.replace('width="512" height="512"', 'x="0" y="0" width="256" height="256"', 1)}
  <text x="306" y="168" font-family="Didot, 'Bodoni 72', serif" font-size="126" letter-spacing="4" fill="url(#word)">Vac Map</text>
</svg>
'''
(HERE / "icon.svg").write_text(ICON)
(HERE / "logo.svg").write_text(LOGO)
with sync_playwright() as p:
    b = p.chromium.launch()
    for name, svg, w, h in (("icon", ICON, 512, 512), ("logo@2x", LOGO, W, 256)):
        pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1 if name == "icon" else 1.5)
        pg.set_content(f"<style>*{{margin:0}}svg{{display:block}}</style>{svg}")
        pg.screenshot(path=str(HERE / f"{name}.png"), omit_background=True)
    b.close()
