// The ground, and the change between floors. The lowest floor stands on a soft lawn that fades out round the house, with
// a drive in front of a garage door and a paved step at the other outside doors. Upper floors keep only their shadow.
import * as THREE from "three";
import { inPoly } from "./geom.js";
import { flat, mulberry, H } from "./util.js";

export const ground = {};
{
  const P = ground;
  const LOOK = { light: { lawn: [220, 234, 204], pave: [228, 227, 224], rough: 0.9 }, dark: { lawn: [56, 84, 56], pave: [88, 92, 100], rough: 1.7 } };
  const M = 230, PX = 4; // cm round the house, cm per pixel

  const boxBlur = (a, W, H2, R, times) => {
    let b = new Float32Array(a.length);
    const pass = (n, m, at) => { for (let j = 0; j < m; j++) { let s = 0; for (let i = -R; i < n; i++) { if (i + R < n) s += a[at(i + R, j)]; if (i - R - 1 >= 0) s -= a[at(i - R - 1, j)]; if (i >= 0) b[at(i, j)] = s / (2 * R + 1); } } [a, b] = [b, a]; };
    for (let k = 0; k < times; k++) { pass(W, H2, (i, j) => j * W + i); pass(H2, W, (i, j) => i * W + j); }
    return a;
  };

  P._groundBuild = function () {
    const shade = this._ground.material, edge = "linear-gradient(90deg,transparent,#000 14px,#000 calc(100% - 14px),transparent)";
    this._r.domElement.style.maskImage = this._r.domElement.style.webkitMaskImage = edge; // the lawn never ends in a hard line at the card's edge
    this._ground.geometry.dispose(); this._ground.removeFromParent();
    this._floors.forEach((fl, i) => {
      // the shadow on the ground: each floor its own plane, meeting halfway between floors drawn side by side
      const a = i ? fl.box[0] - 130 : -9000, b = i < this._floors.length - 1 ? fl.box[2] + 130 : 9000, y = fl.level ? -H.drop - H.slab - 1 : -H.slab - 1;
      const m = this._add(fl, flat(new THREE.PlaneGeometry(b - a, 18000)), shade);
      m.position.set((a + b) / 2, y, (fl.box[1] + fl.box[3]) / 2); m.renderOrder = -1;
      if (!fl.level && this._config.ground !== false) this._lawn(fl, y - 0.5);
      if (!i) this._ground = m;
    });
  };

  P._lawn = function (fl, y) {
    const look = LOOK[this._dark ? "dark" : "light"], [bx0, by0, bx1, by1] = fl.box, x0 = bx0 - M, y0 = by0 - M;
    const W = Math.ceil((bx1 - bx0 + 2 * M) / PX), H2 = Math.ceil((by1 - by0 + 2 * M) / PX);
    const c = document.createElement("canvas"); c.width = W; c.height = H2;
    const g = c.getContext("2d", { willReadFrequently: true });
    const at = () => g.setTransform(1 / PX, 0, 0, 1 / PX, -x0 / PX, -y0 / PX);
    const house = () => { g.beginPath(); for (const r of fl.outline) { r.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); } };
    const read = () => { const d = g.getImageData(0, 0, W, H2).data, a = new Float32Array(W * H2); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255; return a; };
    at(); house(); g.lineJoin = "round"; g.lineWidth = 2 * 90; g.fill(); g.stroke();
    // a drive or a step in front of each outside door
    const paved = fl.doors.length ? (() => {
      const lawn = read();
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H2); at();
      for (const { a, b, n, wide } of fl.doors.map((o) => o.d)) {
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        if (fl.outline.some((p) => inPoly(mx + n[0] * 60, my + n[1] * 60, p))) continue; // a door between rooms
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, h = L / 2 + (wide ? 30 : 28), d = wide ? M : 105;
        g.beginPath();
        [[-h, 0], [h, 0], [h, d], [-h, d]].forEach(([s, t], i) => g[i ? "lineTo" : "moveTo"](mx + ux * s + n[0] * t, my + uy * s + n[1] * t));
        g.closePath(); g.fill();
      }
      return { lawn, pave: read() };
    })() : { lawn: read(), pave: null };
    const alpha = boxBlur(paved.lawn, W, H2, 9, 3), rnd = mulberry(5), N = W * H2;
    let soft = new Float32Array(N), fine = new Float32Array(N);
    for (let i = 0; i < N; i++) { soft[i] = rnd() - 0.5; fine[i] = rnd() - 0.5; }
    soft = boxBlur(soft, W, H2, 5, 2);
    const px = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) {
      const p = paved.pave ? paved.pave[i] : 0, v = 1 + (1 - p) * (soft[i] * look.rough + fine[i] * 0.1) + p * fine[i] * 0.05;
      for (let k = 0; k < 3; k++) px[i * 4 + k] = Math.max(0, Math.min(255, (look.lawn[k] + (look.pave[k] - look.lawn[k]) * p) * v));
      const e = Math.max(0, Math.min(1, alpha[i] * 1.05 - 0.02));
      px[i * 4 + 3] = 255 * e * e * (3 - 2 * e);
    }
    const t = new THREE.DataTexture(px, W, H2, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    (this._surfTex ||= []).push(t);
    const geo = new THREE.PlaneGeometry(W * PX, H2 * PX), uv = geo.attributes.uv; // the picture's first row is the plan's top
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    const m = this._add(fl, flat(geo), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 1 }), { recv: false }); // the plane above it holds the shadow
    m.position.set(x0 + (W * PX) / 2, y, y0 + (H2 * PX) / 2); m.renderOrder = -2;
  };

  // The floor you leave slides away (down when you go up) while the other one comes in after it.
  P._slide = function (fi, show) {
    const from = this._floor, cv = this._r?.domElement;
    if (this._wide || fi === from || !cv?.width || !cv.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return show();
    this._stage.querySelector(".ghost")?.remove();
    const g = document.createElement("canvas"); g.className = "ghost"; g.width = cv.width; g.height = cv.height;
    g.style.cssText = `position:absolute;left:0;top:0;width:${cv.clientWidth}px;height:${cv.clientHeight}px;pointer-events:none`;
    this._r.render(this._scene, this._camera); g.getContext("2d").drawImage(cv, 0, 0); // a picture of the floor being left
    show();
    cv.after(g);
    const d = (fi > from ? 1 : -1) * 80, o = { duration: 420, easing: "cubic-bezier(.3,.7,.2,1)", fill: "both" };
    const end = g.animate([{ transform: "none", opacity: 1 }, { transform: `translateY(${d}px) scale(${d > 0 ? 0.96 : 1.04})`, opacity: 0 }], { ...o, duration: 320 });
    end.onfinish = end.oncancel = () => g.remove();
    cv.animate([{ transform: `translateY(${-d}px) scale(${d > 0 ? 1.04 : 0.96})`, opacity: 0 }, { transform: "none", opacity: 1 }], { ...o, fill: "backwards" });
    for (const ov of this._stage.querySelectorAll(".ov")) ov.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }], { duration: 480, fill: "backwards" });
  };
}
