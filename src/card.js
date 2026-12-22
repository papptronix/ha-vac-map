// Vac Map: a live 3D plan of your home, made from your robot vacuum's map. MIT License.
import * as THREE from "three";
import { boxOf, inPoly, labelAt, turnFloor, turner, wallsOf } from "./geom.js";
import { readMap, readMarkers } from "./mapread.js";
import { loadPixels, mapUrl } from "./mapimage.js";
import { doorState, entitiesOf, isTvOn, lightOf, tempColour, tempOf, VACUUM_OUT } from "./house.js";
import { H, ICON, VIOLET, esc, flat, haloTexture, moreInfo, prism, svgIcon } from "./util.js";
import { readConfig } from "./config.js";
import { CSS } from "./styles.js";
import { light } from "./light.js";
import { surfaces } from "./surface.js";
import { ground } from "./ground.js";
import { weather } from "./weather.js";
import "./editor.js";

const PAL = {
  light: { side: 0xfbfaf7, cap: 0x4b4e5c, slab: 0xcbc4ba, rail: 0x6b6f7c, glass: 0x9ec9e8, hemi: 0xbfb6a8, hemiI: 2.1, sunI: 1.6, shadow: 0.13 },
  dark: { side: 0x3b404b, cap: 0xa5abb8, slab: 0x1c1f26, rail: 0xa5abb8, glass: 0x7fb2d9, hemi: 0x30343c, hemiI: 1.4, sunI: 1.1, shadow: 0.35 },
};
const START = () => ({ az: 0, zoom: 1, pan: new THREE.Vector3() });
const FLOOR_KEY = "vac-map-floor";

export class VacMapCard extends HTMLElement {
  static getConfigElement() { return document.createElement("vac-map-card-editor"); }
  static getStubConfig(hass) {
    const maps = Object.keys(hass.states).filter((e) => e.startsWith("image.") && hass.entities?.[e]?.platform === "roborock");
    return { floors: maps.slice(0, 1).map((map) => ({ name: "Home", map })) };
  }

  setConfig(config) {
    this._config = config = readConfig(config);
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    const saved = +(localStorage.getItem(FLOOR_KEY) || 0) || 0;
    this._floor = Math.max(0, Math.min(this._floor ?? saved, (config.floors.length || 1) - 1));
    if (this._hass) this._start();
  }

  set hass(hass) {
    const old = this._hass, dark = !!hass.themes?.darkMode;
    this._hass = hass;
    if (!old || (this._built && dark !== this._dark)) return this._start();
    if (this._waiting?.some((e) => hass.states[e] !== old.states[e])) this._start(false); // a map picture that was missing
    if (!this._built) return;
    if (hass.entities !== old.entities || hass.devices !== old.devices || [...this._deps].some((e) => hass.states[e] !== old.states[e])) this._update();
  }

  connectedCallback() { clearTimeout(this._gone); if (this._built) { this._frame(); this._update(); } else if (this._hass && this._config) this._start(); this._clock ||= setInterval(() => this._built && this._update(), 60000); }
  disconnectedCallback() { clearInterval(this._clock); this._clock = null; clearTimeout(this._timer); clearTimeout(this._gone); this._gone = setTimeout(() => { if (!this.isConnected) this._drop(); }, 3000); } // taken away for good: give the graphics memory back
  getCardSize() { return 9; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }

  _st(e) { if (!e) return undefined; this._deps?.add(e); return this._hass.states[e]; }

  // A floor with a map but no rooms yet is read here and now, so the card shows a house as soon as it is added.
  async _start(force = true) {
    const run = (this._run = (this._run || 0) + 1), floors = [];
    const waiting = [];
    for (const [level, f] of this._config.floors.entries()) {
      if (f.rooms || !f.map) { floors.push({ ...f, level }); continue; }
      this._auto ||= {};
      const url = mapUrl(this._hass, f.map);
      let got = this._auto[f.map];
      if (!got && url) try { got = readMap(await loadPixels(url)); } catch (_) { /* it may load next time */ }
      if (run !== this._run) return;
      if (got?.rooms.length) this._auto[f.map] = got; else waiting.push(f.map);
      floors.push({ ...f, ...got, level });
    }
    this._waiting = waiting.length ? waiting : null;
    const usable = floors.filter((f) => f.rooms?.length);
    if (!force && this._built && usable.length === this._floors.length) return; // still missing: leave what is there
    if (!usable.length) {
      this._drop();
      const none = !(this._config.floors || []).length;
      this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card><div class="msg"><b>${none ? "Pick your vacuum's map" : "No rooms yet"}</b>${none ? "Edit this card and choose the map of each floor." : "The map could not be read yet. Edit this card to choose another map or to draw the rooms."}</div></ha-card>`;
      return;
    }
    this._build(usable);
  }

  _drop() {
    this._close();
    this._ro?.disconnect(); this._io?.disconnect(); clearTimeout(this._timer);
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
    this._scene?.traverse((o) => { o.geometry?.dispose(); [].concat(o.material || []).forEach((m) => m.dispose?.()); });
    for (const fl of this._floors || []) if (fl.lm) for (const t of [fl.lm.tex, fl.lm.mask, fl.lm.vtex, fl.lm.ao]) t.dispose();
    for (const t of this._surfTex || []) t.dispose();
    this._halo?.dispose(); this._doorFade?.dispose();
    this._surfTex = null; this._doorFade = null; this._scene = null;
    this._r?.dispose(); this._r?.forceContextLoss?.(); this._r = null;
    this._built = false;
  }

  _build(floors) {
    this._drop();
    this._dark = !!this._hass.themes?.darkMode;
    this._floor = Math.min(this._floor, floors.length - 1);
    const P = (this._pal = PAL[this._dark ? "dark" : "light"]);
    this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card><div class="vm${floors.length < 2 ? " one" : ""}"><div class="top"><div class="seg" role="tablist"></div><div class="sum"></div></div>
      <div class="stage"><div class="ov labels"></div><div class="ov btns"></div></div></div></ha-card>`;
    const $ = (q) => this.shadowRoot.querySelector(q);
    this._vm = $(".vm"); this._stage = $(".stage"); this._lab = $(".labels"); this._btns = $(".btns"); this._sum = $(".sum");
    let r;
    try { r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" }); } catch (_) {
      this._stage.innerHTML = `<div class="msg"><b>No 3D here</b>This browser cannot draw 3D (WebGL is off).</div>`; return;
    }
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false;
    this._stage.prepend(r.domElement);
    this._r = r;
    r.domElement.setAttribute("aria-hidden", "true"); // the rooms are buttons on top of it
    r.domElement.addEventListener("webglcontextrestored", () => { if (this._r === r) { r.shadowMap.needsUpdate = true; this._frame(); } });
    const scene = (this._scene = new THREE.Scene()), hemi = new THREE.HemisphereLight(0xffffff, P.hemi, P.hemiI), sun = (this._sun = new THREE.DirectionalLight(0xffffff, P.sunI));
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.radius = 4;
    scene.add(hemi, sun, sun.target);
    this._lights = { hemi, sun, base: { hemiI: P.hemiI, sunI: P.sunI } };
    this._halo = haloTexture();
    this._mats = {}; this._floors = []; this._rooms = []; this._doors = []; this._tvs = []; this._bots = []; this._pick = []; this._anim = new Set();
    this._deps = new Set(); this._wxKey = ""; this._wxObjs = []; this._wxTick = null; this._mvPulse = null; this._sky = null; this._detail = undefined;
    let right = null;
    floors.forEach((raw, fi) => {
      const f = turnFloor(raw, raw.rotate ?? this._config.rotate), g = new THREE.Group(), geo = wallsOf(f);
      scene.add(g);
      const box = boxOf(geo.shell.flatMap((s) => s[0])), dx = fi && right !== null ? right + 260 - box[0] : 0;
      right = dx + box[2]; g.position.x = dx;
      const b = document.createElement("button"); b.textContent = f.name || `Floor ${fi + 1}`; b.setAttribute("role", "tab"); b.addEventListener("click", () => this._show(fi)); $(".seg").appendChild(b);
      const cap = document.createElement("div"); cap.className = "cap"; cap.textContent = f.name || ""; this._lab.appendChild(cap);
      const fl = { f, raw, fi, level: raw.level, g, box, dx, button: b, cap, walls: geo.walls, rails: geo.rails, outline: geo.shell.map((s) => s[0]), doors: [], below: fi ? this._floors[fi - 1] : null };
      this._floors.push(fl);
      this._buildFloor(fl);
    });
    this._ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: P.shadow }));
    this._groundBuild();
    this._lmBuild();
    this._camera = new THREE.PerspectiveCamera(28, 1, 10, 60000);
    this._ray = new THREE.Raycaster();
    this._view = START();
    const reset = (this._resetBtn = this._button("reset hide", "Reset the view", ICON.reset, 20, () => { this._view = START(); this._applyView(); }));
    this._btns.appendChild(reset);
    this._sum.addEventListener("click", (e) => { const t = e.target.closest("[data-more]"); if (t) moreInfo(this, t.dataset.more); });
    this._gestures(r.domElement);
    this._built = true;
    this._ro = new ResizeObserver(() => this._frame()); this._ro.observe(this._stage);
    this._io = new IntersectionObserver((es) => { this._visible = es.some((x) => x.isIntersecting); if (this._visible) this._render(); }); this._io.observe(this._stage);
    this._frame(); this._update();
  }

  _button(cls, title, icon, size, click) {
    const b = document.createElement("button");
    b.className = "ob " + cls; b.title = title; b.setAttribute("aria-label", title); b.innerHTML = svgIcon(icon, size); b.addEventListener("click", click);
    return b;
  }

  _M(k, opts = {}) { return (this._mats[k] ||= new THREE.MeshStandardMaterial({ color: this._pal[k], roughness: 0.92, metalness: 0, ...opts })); }
  _add(fl, geo, mat, { cast = false, recv = true, pick = null } = {}) {
    const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; fl.g.add(m);
    if (pick) { m.userData.pick = pick; this._pick.push(m); }
    return m;
  }

  // ---- building ----
  _surfaceOf(fl, r) {
    const f = r?.kind === "open" ? fl.below?.f || fl.f : fl.f, k = (r?.kind !== "open" && r?.surface) || (r?.kind === "garage" ? "concrete" : f.surface || "wood");
    return this._surface(k, f.boards);
  }

  _buildFloor(fl) {
    const { f } = fl, hole = f.rooms.some((r) => r.kind === "open"), low = hole ? -H.drop - H.slab : -H.slab;
    const caps = new THREE.MeshStandardMaterial({ color: this._pal.cap, roughness: 0.8 });
    for (const w of fl.walls) this._add(fl, prism(w, low, H.ext), [caps, this._M("side")], { cast: true });
    for (const r of f.rooms) {
      const inner = f.rooms.filter((o, i) => i > f.rooms.indexOf(r) && o.points.every(([x, y]) => inPoly(x, y, r.points))).map((o) => o.points); // rooms inside this one
      const room = { r, fi: fl.fi, fl, label: labelAt(r.points, inner), glow: null, moving: false }, open = r.kind === "open", y = open ? -H.drop : 0;
      if (r.kind === "stairs") this._steps(fl, room);
      else this._add(fl, prism([r.points, ...inner], y - H.slab, y), [this._surfaceOf(fl, r), this._M("slab")], { pick: { room } });
      room.ripple = [0, 1].map(() => {
        const m = new THREE.Mesh(flat(new THREE.RingGeometry(0.86, 1, 48)), new THREE.MeshBasicMaterial({ color: VIOLET, transparent: true, opacity: 0, depthWrite: false }));
        m.position.set(room.label.x, y + 2, room.label.y); m.visible = false; m.renderOrder = 4; fl.g.add(m); return m;
      });
      const lbl = document.createElement("div"); lbl.className = "lbl"; lbl.innerHTML = `<button class="nm"></button><div class="row"></div>`;
      this._lab.appendChild(lbl);
      Object.assign(room, { lbl, nm: lbl.firstChild, row: lbl.lastChild, anchor: new THREE.Vector3(room.label.x, (r.kind === "stairs" ? this._stepAt(fl, r, room.label.x, room.label.y) : y) + 4, room.label.y) });
      room.nm.addEventListener("click", () => { this._open(room); this._sheet.querySelector("button")?.focus(); });
      this._rooms.push(room);
    }
    for (const s of fl.rails) this._rail(fl, s);
    for (const d of f.doors || []) this._door(fl, d);
    for (const t of f.tvs || []) this._tv(fl, t);
    if (f.vacuum) this._bot(fl);
  }

  // Stairs climb the long way, towards `up` (left, right, top or bottom of the screen).
  _climb(r) {
    const [x0, y0, x1, y1] = boxOf(r.points), up = r.up || (x1 - x0 >= y1 - y0 ? "right" : "top"), along = up === "left" || up === "right";
    return { x0, y0, x1, y1, along, sign: up === "right" || up === "bottom" ? 1 : -1, L: along ? x1 - x0 : y1 - y0 };
  }
  _stepAt(fl, r, x, y) {
    const c = this._climb(r), t = Math.max(0, Math.min(1, c.along ? (x - c.x0) / c.L : (y - c.y0) / c.L)), k = c.sign > 0 ? t : 1 - t;
    return fl.level === 0 ? k * H.steps : (k - 1) * H.steps;
  }
  _steps(fl, room) {
    const { r } = room, c = this._climb(r), n = Math.max(2, Math.round(c.L / 28)), top = this._surface(r.surface || "carpet"), side = this._M("side");
    const bottom = fl.level === 0 ? -H.slab : -H.steps - H.slab;
    for (let i = 0; i < n; i++) {
      const mid = (c.along ? c.x0 : c.y0) + (c.L * (i + 0.5)) / n, y = this._stepAt(fl, r, mid, mid), e = [c.sign < 0 ? top : side, c.sign > 0 ? top : side]; // box faces: +x -x +y -y +z -z
      const m = this._add(fl, new THREE.BoxGeometry(c.along ? c.L / n - 1 : c.x1 - c.x0, y - bottom, c.along ? c.y1 - c.y0 : c.L / n - 1), c.along ? [...e, top, side, side, side] : [side, side, top, side, ...e], { cast: true, pick: { room } });
      m.position.set(c.along ? mid : (c.x0 + c.x1) / 2, (y + bottom) / 2, c.along ? (c.y0 + c.y1) / 2 : mid);
      this._cmUV(m);
    }
  }

  _rail(fl, [x0, y0, x1, y1]) {
    const railM = (this._mats.railing ||= new THREE.MeshStandardMaterial({ color: this._pal.rail, roughness: 0.5, metalness: 0.3 }));
    const glass = (this._mats.glass ||= new THREE.MeshStandardMaterial({ color: this._pal.glass, transparent: true, opacity: 0.16, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L / 100)), a = Math.atan2(y1 - y0, x1 - x0), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const put = (geo, mat, y, cast) => { const m = this._add(fl, geo, mat, { cast }); m.position.set(mx, y, my); m.rotation.y = -a; return m; };
    for (let k = 0; k <= n; k++) this._add(fl, new THREE.BoxGeometry(4, H.rail, 4), railM, { cast: true }).position.set(x0 + ((x1 - x0) * k) / n, H.rail / 2, y0 + ((y1 - y0) * k) / n);
    put(new THREE.BoxGeometry(L, 4, 5), railM, H.rail, true);
    put(new THREE.PlaneGeometry(L, H.rail - 12), glass, H.rail / 2, false).renderOrder = 6;
    put(new THREE.BoxGeometry(L, H.drop + H.slab, 4), this._M("side"), -(H.drop + H.slab) / 2 - 0.5, false); // the side of the drop
  }

  _door(fl, d) {
    let [ax, ay, bx, by] = d.at;
    const w = Math.hypot(bx - ax, by - ay), mx = (ax + bx) / 2, my = (ay + by) / 2, nx = -(by - ay) / w, ny = (bx - ax) / w;
    const inside = (k) => fl.f.rooms.some((r) => inPoly(mx + nx * k, my + ny * k, r.points)), a = inside(20), b = inside(-20), outer = !(a && b);
    const n = a && !b ? [-nx, -ny] : [nx, ny], wide = d.wide ?? w > 190, ang = Math.atan2(by - ay, bx - ax), sensed = d.contact || d.lock;
    const door = { d: { ...d, a: [ax, ay], b: [bx, by], n, wide }, fl, outer, blocks: outer, target: d.lock || d.contact };
    fl.doors.push(door); this._doors.push(door);
    if (!outer && !sensed) { door.blocks = false; return; } // a doorway without a sensor: an opening
    const pick = sensed ? { door } : null, strip = (door.strip = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, emissive: 0x9aa0a6, emissiveIntensity: 0.9 }));
    const th = this._add(fl, new THREE.BoxGeometry(w, 3, 34), strip, { pick }); th.position.set(mx, 1.5, my); th.rotation.y = -ang;
    if (!this._doorFade) {
      const c = document.createElement("canvas"); c.width = 4; c.height = 64;
      const g = c.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 64);
      gr.addColorStop(0, "#000"); gr.addColorStop(0.3, "#fff"); gr.addColorStop(0.7, "#fff"); gr.addColorStop(1, "#000"); g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
      this._doorFade = new THREE.CanvasTexture(c);
    }
    door.pool = new THREE.MeshBasicMaterial({ color: 0x9aa0a6, alphaMap: this._doorFade, transparent: true, opacity: 0.7, depthWrite: false });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(w + 16, 120), door.pool); halo.rotation.set(-Math.PI / 2, 0, -ang); halo.position.set(mx, 1.2, my); halo.renderOrder = 3; fl.g.add(halo);
    const pivot = (door.pivot = new THREE.Group()); pivot.position.set(ax, 0, ay); pivot.rotation.y = -ang; fl.g.add(pivot); door.ang = ang;
    const wood = this._M("door", { color: 0x8a5a3a, roughness: 0.7 });
    if (wide) { // a sectional garage door that swings up overhead
      const top = (door.top = new THREE.Group()), leaf = new THREE.Group(), rows = 4, sh = (H.ext - 1.6 * (rows - 1)) / rows; top.position.y = H.ext; leaf.position.y = -H.ext; pivot.add(top); top.add(leaf);
      const cols = Math.max(2, Math.round(w / 70)), pw = (w - 10 * (cols + 1)) / cols, raised = this._M("panel", { color: 0x7a4e32, roughness: 0.8 });
      for (let i = 0; i < rows; i++) {
        const y = i * (sh + 1.6) + sh / 2, s = new THREE.Mesh(new THREE.BoxGeometry(w, sh, 5), wood); s.position.set(w / 2, y, 0); s.castShadow = true; leaf.add(s);
        for (let k = 0; k < cols; k++) { const p = new THREE.Mesh(new THREE.BoxGeometry(pw, sh - 9, 7), raised); p.position.set(10 + pw / 2 + k * (pw + 10), y, 0); leaf.add(p); }
      }
      const z = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), -ang); door.into = z.x * n[0] + z.z * n[1] > 0 ? 1 : -1;
      if (pick) leaf.traverse((m) => { if (m.isMesh) { m.userData.pick = pick; this._pick.push(m); } });
    } else {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(w, H.door, 5), wood); leaf.position.set(w / 2, H.door / 2, 0); leaf.castShadow = true; pivot.add(leaf);
      if (pick) { leaf.userData.pick = pick; this._pick.push(leaf); }
      door.swing = (bx - ax) * -n[1] - (by - ay) * -n[0] > 0 ? -1 : 1;
    }
    if (d.lock) { door.lk = this._button("lk", d.name || "Lock", ICON.lock, 15, () => moreInfo(this, d.lock)); this._btns.appendChild(door.lk); door.at = new THREE.Vector3(mx + n[0] * 70, 20, my + n[1] * 70); }
  }

  _tv(fl, t) {
    const [ax, ay, bx, by] = t.at, w = Math.hypot(bx - ax, by - ay), h = w * 0.56, y = Math.max(48, 110 - h / 2), n = t.side || [0, 1], mx = (ax + bx) / 2 + n[0] * 9, my = (ay + by) / 2 + n[1] * 9;
    const tv = { t: { ...t, side: n }, fl, on: false };
    const body = (tv.body = this._add(fl, new THREE.BoxGeometry(w, h, 5), new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.4 }), { cast: true, pick: { tv } }));
    body.position.set(mx, y, my); body.rotation.y = -Math.atan2(by - ay, bx - ax);
    tv.glow = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, h * 0.9), new THREE.MeshBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: 0 }));
    tv.glow.position.set(mx + n[0] * 3.2, y, my + n[1] * 3.2); tv.glow.rotation.y = Math.atan2(n[0], n[1]); fl.g.add(tv.glow);
    this._tvs.push(tv);
  }

  _bot(fl) {
    const g = new THREE.Group(), v = fl.f;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 9, 28), new THREE.MeshStandardMaterial({ color: 0xe9ecf1, roughness: 0.35 })); body.position.y = 5.5; body.castShadow = true;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 3, 18), new THREE.MeshStandardMaterial({ color: 0x5b606b, emissive: 0x22c55e, emissiveIntensity: 0 })); lid.position.set(0, 11, -5);
    const ring = new THREE.Mesh(flat(new THREE.RingGeometry(20, 27, 40)), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, depthWrite: false })); ring.position.y = 1.8; ring.renderOrder = 4;
    g.add(body, lid, ring); fl.g.add(g); g.visible = false;
    body.userData.pick = { bot: v.vacuum }; this._pick.push(body);
    const b = this._button("bot hide", "Vacuum", ICON.robot, 16, () => moreInfo(this, v.vacuum)); this._btns.appendChild(b);
    this._bots.push({ v, fl, g, lid, ring, b, top: new THREE.Vector3(), to: null, tick: null, drawn: null });
  }

  // ---- the view ----
  _shown(fi) { return this._wide || fi === this._floor; }
  _show(fi) {
    if (fi < 0 || fi >= this._floors.length) return;
    this._slide(fi, () => {
      this._floor = fi;
      try { localStorage.setItem(FLOOR_KEY, String(fi)); } catch (_) { /* private browsing */ }
      this._view = START(); this._close(); this._frame(); this._update();
    });
  }

  _frame() {
    const W = this._built && this._stage.clientWidth;
    if (!W) return;
    this._wide = W >= 620 && this._floors.length > 1;
    this._vm.classList.toggle("wide", this._wide);
    const shown = this._floors.filter((fl) => this._shown(fl.fi));
    for (const fl of this._floors) { fl.g.visible = shown.includes(fl); fl.button.classList.toggle("sel", fl.fi === this._floor); fl.button.setAttribute("aria-selected", fl.fi === this._floor); fl.cap.style.display = this._wide ? "" : "none"; }
    const bx = [Math.min(...shown.map((f) => f.box[0] + f.dx)) - 40, Math.min(...shown.map((f) => f.box[1])) - 40, Math.max(...shown.map((f) => f.box[2] + f.dx)) + 40, Math.max(...shown.map((f) => f.box[3])) + 40];
    const cam = this._camera, tilt = THREE.MathUtils.degToRad(this._wide ? 54 : 58), az = THREE.MathUtils.degToRad(-14), corners = [];
    for (const x of [bx[0], bx[2]]) for (const z of [bx[1], bx[3]]) for (const y of [-40, 160]) corners.push(new THREE.Vector3(x, y, z));
    const target = new THREE.Vector3((bx[0] + bx[2]) / 2, 20, (bx[1] + bx[3]) / 2), dir = new THREE.Vector3(Math.sin(az) * Math.cos(tilt), Math.sin(tilt), Math.cos(az) * Math.cos(tilt));
    const extent = (d) => {
      cam.position.copy(target).addScaledVector(dir, d); cam.lookAt(target); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      const ps = corners.map((c) => c.clone().project(cam)), xs = ps.map((p) => p.x), ys = ps.map((p) => p.y), [l, r, b, t] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      return { w: r - l, h: t - b, cx: (l + r) / 2, cy: (b + t) / 2, d };
    };
    const fit = () => { let lo = 300, hi = 80000; for (let i = 0; i < 32; i++) { const d = (lo + hi) / 2, e = extent(d); if (e.w < 1.9 && e.h < 1.88) hi = d; else lo = d; } return extent(hi); };
    let Hh = Math.round(W * (this._wide ? 0.6 : 1)), e;
    for (let k = 0; k < 3; k++) { cam.aspect = W / Hh; e = fit(); Hh = Math.max(Math.round(W * (this._wide ? 0.42 : 0.6)), Math.min(Math.round(W * (this._wide ? 0.75 : 1.35)), Math.round((Hh * (e.h / 1.88)) / (e.w / 1.9)))); }
    Hh = Math.min(Hh, Math.max(320, Math.round(window.innerHeight * 0.7)));
    cam.aspect = W / Hh;
    for (let k = 0; k < 3; k++) {
      e = fit();
      const hit = new THREE.Vector3(); this._ray.setFromCamera(new THREE.Vector2(e.cx, e.cy), cam);
      if (this._ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -20), hit)) target.copy(hit);
    }
    e = fit();
    this._stage.style.height = Hh + "px"; this._r.setSize(W, Hh, false);
    const span = Math.max(bx[2] - bx[0], bx[3] - bx[1]), sun = this._sun, to = this._sky?.dir || [-0.5, 1.1, -0.35];
    this._base = { target: target.clone(), d: e.d, tilt, az, span };
    sun.position.set(target.x + span * to[0], span * to[1], target.z + span * to[2]); sun.target.position.set(target.x, 0, target.z);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -span * 0.85; sc.right = sc.top = span * 0.85; sc.near = 10; sc.far = span * 4; sc.updateProjectionMatrix();
    this._r.shadowMap.needsUpdate = true;
    this._applyView();
  }

  _applyView() {
    const b = this._base, v = this._view, cam = this._camera;
    if (!b) return;
    const az = b.az + v.az, t = b.target.clone().add(v.pan);
    cam.position.copy(t).addScaledVector(new THREE.Vector3(Math.sin(az) * Math.cos(b.tilt), Math.sin(b.tilt), Math.cos(az) * Math.cos(b.tilt)), b.d / v.zoom); cam.lookAt(t); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const detail = v.zoom >= 1.35;
    if (detail !== this._detail) { const drawn = this._rooms.some((r) => r.sig); this._detail = detail; for (const r of this._rooms) r.sig = null; if (drawn) this._update(); }
    this._resetBtn.classList.toggle("hide", Math.abs(v.az) < 0.01 && Math.abs(v.zoom - 1) < 0.01 && v.pan.lengthSq() < 1);
    this._declutter = true;
    this._render();
  }

  // One finger taps (an upward drag scrolls the page, a sideways swipe changes floors); two fingers turn, zoom and move.
  // A mouse drags to move, drags with Shift or the right button to turn, and zooms with Ctrl + wheel.
  _gestures(cv) {
    const pts = new Map(), pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const pair = () => { const [a, b] = [...pts.values()]; return { ang: Math.atan2(b[1] - a[1], b[0] - a[0]), dist: Math.hypot(b[0] - a[0], b[1] - a[1]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; };
    const clampPan = (v) => { const m = this._base.span * 0.6; v.pan.x = Math.max(-m, Math.min(m, v.pan.x)); v.pan.z = Math.max(-m, Math.min(m, v.pan.z)); };
    const move = (v, from, dx, dy) => { // a drag on the screen as a distance along the ground
      const b = this._base, per = (2 * (b.d / v.zoom) * Math.tan((this._camera.fov * Math.PI) / 360)) / this._stage.clientHeight, az = b.az + v.az, x = dx * per, y = (dy * per) / Math.sin(b.tilt);
      v.pan.copy(from).add(new THREE.Vector3(-Math.cos(az) * x - Math.sin(az) * y, 0, Math.sin(az) * x - Math.cos(az) * y)); clampPan(v);
    };
    let one = null, two = null, tap = null;
    // acted on at the click, which comes last: at pointerup, that click would land on the sheet that has just opened
    cv.addEventListener("click", () => { const t = tap; tap = null; if (t) this._act(...t); });
    cv.addEventListener("pointerdown", (e) => {
      pts.set(e.pointerId, pos(e)); tap = null;
      const v = this._view;
      if (pts.size === 1) { const [x, y] = pos(e); one = { x, y, t: Date.now(), az: v.az, pan: v.pan.clone(), mouse: e.pointerType === "mouse", turn: e.button === 2 || e.shiftKey }; if (one.mouse) cv.setPointerCapture(e.pointerId); }
      else if (pts.size === 2) { one = null; const p = pair(); two = { ...p, az: v.az, zoom: v.zoom, pan: v.pan.clone(), last: p.ang, turned: 0 }; }
    });
    cv.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return;
      const p1 = pos(e), v = this._view; pts.set(e.pointerId, p1);
      if (one) {
        const dx = p1[0] - one.x, dy = p1[1] - one.y;
        if (Math.hypot(dx, dy) > 8) one.moved = true;
        if (one.mouse && one.moved) { if (one.turn) v.az = one.az - dx * 0.008; else move(v, one.pan, dx, dy); this._applyView(); }
      } else if (two && pts.size === 2) {
        e.preventDefault();
        const p = pair(); let step = p.ang - two.last; step -= Math.round(step / (2 * Math.PI)) * 2 * Math.PI; // no jump at half a turn
        two.turned += step; two.last = p.ang;
        v.az = two.az + 0.72 * two.turned; v.zoom = Math.max(0.8, Math.min(5, two.zoom * (p.dist / Math.max(20, two.dist))));
        move(v, two.pan, p.mid[0] - two.mid[0], p.mid[1] - two.mid[1]); this._applyView();
      }
    });
    const end = (e, cancelled) => {
      if (!pts.delete(e.pointerId)) return;
      if (one && !cancelled) {
        const [x, y] = pos(e), dx = x - one.x, dy = y - one.y;
        if (!one.moved) { if (e.button !== 2) tap = [one.x, one.y]; }
        else if (!one.mouse && !this._wide && Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy) && Date.now() - one.t < 900) this._show(this._floor + (dx < 0 ? 1 : -1));
      }
      one = null; if (pts.size < 2) two = null;
    };
    cv.addEventListener("pointerup", (e) => end(e, false)); cv.addEventListener("pointercancel", (e) => end(e, true));
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    cv.addEventListener("touchmove", (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
    cv.addEventListener("wheel", (e) => { if (!e.ctrlKey) return; e.preventDefault(); this._view.zoom = Math.max(0.8, Math.min(5, this._view.zoom * Math.exp(-e.deltaY / 200))); this._applyView(); }, { passive: false });
  }

  _pickAt(x, y) {
    this._ray.setFromCamera(new THREE.Vector2((x / this._stage.clientWidth) * 2 - 1, 1 - (y / this._stage.clientHeight) * 2), this._camera);
    const on = (m) => { let o = m; while (o && !this._floors.some((f) => f.g === o)) o = o.parent; const fl = this._floors.find((f) => f.g === o); return fl && this._shown(fl.fi); };
    const hit = this._ray.intersectObjects(this._pick.filter(on), false)[0];
    if (hit) return hit.object.userData.pick;
    const at = new THREE.Vector3(); // the top of a wall: the room under that spot
    if (!this._ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), at)) return null;
    const room = this._rooms.findLast((r) => this._shown(r.fi) && inPoly(at.x - r.fl.dx, at.z, r.r.points));
    return room ? { room } : null;
  }
  _act(x, y) {
    const p = this._pickAt(x, y);
    if (!p) return this._close();
    if (p.room) this._open(p.room);
    else if (p.door) moreInfo(this, p.door.target);
    else if (p.tv) { if (p.tv.t.entity) moreInfo(this, p.tv.t.entity); } else if (p.bot) moreInfo(this, p.bot);
  }

  // ---- live state ----
  _update() {
    if (!this._built) return;
    this._deps = new Set();
    const st = (e) => this._st(e), alerts = [], still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lit = 0, locks = 0, sensed = 0, shadows = false;
    for (const room of this._rooms) {
      const x = (room.x = entitiesOf(this._hass, room.r)), l = lightOf(st, x.lights, this._dark);
      room.glow = l.glow && room.r.kind === "open" ? { ...l.glow, a: l.glow.a * 0.7 } : l.glow; room.lit = l;
      if (room.r.kind !== "open") lit += l.on;
      room.moving = room.r.kind !== "open" && x.motion.some((e) => st(e)?.state === "on");
      const seen = room.moving && this._shown(room.fi) && !still;
      for (const m of room.ripple) m.visible = seen;
      if (seen) this._anim.add((room.wave ||= { tick: (t) => room.ripple.forEach((m, i) => { const k = (t / 1600 + i / 2) % 1; m.scale.setScalar(20 + 140 * k); m.material.opacity = 0.3 * (1 - k); }) })); else this._anim.delete(room.wave);
      this._label(room);
    }
    for (const door of this._doors) {
      const s = doorState(st, door.d), name = door.d.name || (door.d.wide ? "Garage door" : "Door");
      const was = door.blocks; door.blocks = !s.open && (door.outer || s.sensed);
      if (!door.strip) continue;
      const col = s.open || s.unlocked ? 0xdb4437 : s.known ? 0x43a047 : 0x9aa0a6;
      door.strip.color.setHex(col); door.strip.emissive.setHex(col); door.pool.color.setHex(col); door.pool.opacity = s.sensed ? 0.7 : 0;
      if (door.top) door.top.rotation.x = s.open ? (door.into * Math.PI) / 2 : 0; else door.pivot.rotation.y = -door.ang + (s.open ? door.swing * 1.22 : 0);
      if (was !== door.blocks) shadows = true;
      if (door.lk) { door.lk.classList.toggle("alert", s.unlocked); door.lk.classList.toggle("na", !s.lockKnown); door.lk.innerHTML = svgIcon(s.unlocked ? ICON.unlocked : ICON.lock, 15); }
      if (door.d.lock) locks++;
      if (s.sensed) sensed++;
      if (s.sensed && !s.known) alerts.push([`${name} not responding`, door.d.lock && !s.lockKnown ? door.d.lock : door.d.contact, "warn"]);
      if ((s.open && door.outer) || s.unlocked) alerts.push([`${name} ${s.open && s.unlocked ? "open and unlocked" : s.open ? "open" : "unlocked"}`, door.target]);
    }
    for (const tv of this._tvs) { tv.on = isTvOn(st(tv.t.entity)); tv.glow.material.opacity = tv.on ? 0.85 : 0; }
    this._robots();
    this._lmUpdate(); this._mvUpdate(); this._skyUpdate(); this._wxUpdate();
    const tag = (cls, icon, text, more) => more ? `<button class="${cls}" data-more="${esc(more)}">${svgIcon(icon, 15)}${esc(text)}</button>` : `<span class="${cls}">${svgIcon(icon, 15)}${esc(text)}</span>`;
    this._sum.innerHTML = alerts.map(([t, e, c]) => tag(c || "bad", c ? ICON.lock : ICON.unlocked, t, e)).join("") + (!alerts.length && sensed ? tag("good", ICON.lock, locks ? "All locked" : "All closed") : "") + (lit ? tag("", ICON.bulb, `${lit} light${lit === 1 ? "" : "s"} on`) : "");
    if (this._sheet) this._drawSheet();
    if (shadows) this._r.shadowMap.needsUpdate = true;
    this._render();
  }

  _label(room) {
    const { r, x } = room, t = tempOf(this._st(x.temperature)), play = x.media.find((e) => this._st(e)?.state === "playing"), art = this._detail && play && this._st(play).attributes.entity_picture;
    const name = r.kind === "open" ? "" : r.name || "", sig = [name, t && Math.round(t.v), art].join("|");
    if (sig === room.sig) return;
    room.sig = sig; room.nm.textContent = name;
    const c = t && r.kind !== "open" ? tempColour(t.c) : null;
    room.row.innerHTML = (c ? `<span class="chip" style="background:${c.bg};color:${c.ink}">${Math.round(t.v)}°</span>` : "") + (art ? `<img class="art" alt="" src="${esc(this._hass.hassUrl ? this._hass.hassUrl(art) : art)}">` : "");
    this._declutter = true;
  }

  // The robot: where the map's picture shows it while it is out (the picture is redrawn as it drives), else hidden.
  _robots() {
    // one vacuum with a map for each floor: it is on the floor whose picture is the newest
    const drawnAt = (b) => Date.parse(this._st(b.v.map)?.state) || 0, elsewhere = (b) => this._bots.some((o) => o !== b && o.v.vacuum === b.v.vacuum && drawnAt(o) > drawnAt(b));
    for (const b of this._bots) {
      const v = this._st(b.v.vacuum), map = this._st(b.v.map), out = !!v && VACUUM_OUT.includes(v.state) && !elsewhere(b);
      b.lid.material.emissiveIntensity = v?.state === "cleaning" ? 0.8 : 0;
      b.b.classList.toggle("busy", v?.state === "cleaning"); b.b.title = `${v?.attributes.friendly_name || "Vacuum"}: ${v?.state || "unavailable"}`;
      if (!out) { b.b.classList.add("hide"); b.g.visible = false; if (b.tick) this._anim.delete(b.tick); b.to = b.tick = null; b.drawn = null; continue; }
      const key = map?.state + "|" + map?.last_updated;
      if (map && key !== b.drawn) { b.drawn = key; this._find(b, this._r); }
    }
  }
  async _find(b, scene) {
    try {
      const img = await loadPixels(mapUrl(this._hass, b.v.map)), m = readMarkers(img), raw = b.fl.raw;
      if (!m.robot || this._r !== scene || !VACUUM_OUT.includes(this._hass.states[b.v.vacuum]?.state) || !b.drawn) return; // docked meanwhile
      // the picture is cut to the map, which can grow: the dock shows by how much everything moved
      let [dx, dy] = [0, 0];
      if (raw.size && (raw.size[0] !== img.width || raw.size[1] !== img.height)) { if (!raw.dock || !m.dock) return; dx = raw.dock[0] - m.dock[0]; dy = raw.dock[1] - m.dock[1]; }
      const [x, y] = turner(raw.rotate ?? this._config.rotate)([m.robot[0] + dx, m.robot[1] + dy]), to = new THREE.Vector3(x, 0, y);
      if (!b.to) b.g.position.copy(to);
      b.to = to; b.g.visible = true; b.b.classList.remove("hide");
      b.tick ||= { tick: () => { b.g.position.lerp(b.to, 0.12); if (b.g.position.distanceTo(b.to) < 0.5) { b.g.position.copy(b.to); this._anim.delete(b.tick); } this._r.shadowMap.needsUpdate = true; } };
      this._anim.add(b.tick); this._render();
    } catch (_) { b.drawn = null; }
  }

  // ---- drawing ----
  _render() {
    if (this._raf || !this._built) return;
    this._raf = requestAnimationFrame((t) => {
      this._raf = 0;
      if (!this._built) return;
      for (const a of [...this._anim]) a.tick(t);
      this._r.render(this._scene, this._camera);
      this._place();
      clearTimeout(this._timer);
      if (this._anim.size && this.isConnected && this._visible !== false && !document.hidden) this._timer = setTimeout(() => this._render(), 40);
    });
  }

  _place() {
    const W = this._stage.clientWidth, Hh = this._stage.clientHeight, v = new THREE.Vector3();
    const put = (el, p, dx, show) => {
      if (show) { v.copy(p); v.x += dx; v.project(this._camera); show = v.z <= 1 && Math.abs(v.x) <= 1.1 && Math.abs(v.y) <= 1.1; }
      el.style.display = show ? "" : "none";
      if (show) { el.style.left = ((v.x + 1) / 2) * W + "px"; el.style.top = ((1 - v.y) / 2) * Hh + "px"; }
    };
    for (const r of this._rooms) put(r.lbl, r.anchor, r.fl.dx, this._shown(r.fi));
    for (const d of this._doors) if (d.lk) put(d.lk, d.at, d.fl.dx, this._shown(d.fl.fi));
    for (const b of this._bots) put(b.b, b.top.copy(b.g.position).setY(14), b.fl.dx, this._shown(b.fl.fi) && b.g.visible);
    if (this._wide) for (const fl of this._floors) { v.set((fl.box[0] + fl.box[2]) / 2 + fl.dx, 0, fl.box[1] - 190).project(this._camera); fl.cap.style.left = ((v.x + 1) / 2) * W + "px"; fl.cap.style.top = Math.max(0, ((1 - v.y) / 2) * Hh - 10) + "px"; }
    if (this._declutter) { // names on top of each other: the smaller room's name gives way until you zoom in
      this._declutter = false;
      const seen = [];
      for (const r of this._rooms.filter((q) => this._shown(q.fi) && q.lbl.style.display !== "none").sort((a, b) => b.label.w * b.label.h - a.label.w * a.label.h)) {
        r.lbl.style.visibility = "";
        const q = r.lbl.getBoundingClientRect(), hit = q.width && seen.some((p) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom);
        if (hit) r.lbl.style.visibility = "hidden"; else seen.push(q);
      }
    }
  }

  // ---- a room's sheet: what it reads and its lights ----
  _open(room) { this._sheetRoom = room; if (!this._sheet) { this._sheet = document.createElement("div"); this._sheet.className = "sheet"; this._sheet.setAttribute("role", "dialog"); this._stage.appendChild(this._sheet); this._sheet.addEventListener("click", (e) => this._sheetClick(e)); this._sheet.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); const r = this._sheetRoom; this._close(); r?.nm.focus(); } }); } this._sheetKey = null; this._sheet.setAttribute("aria-label", room.r.name || "Room"); this._drawSheet(); }
  _close() { this._sheet?.remove(); this._sheet = this._sheetRoom = null; }
  _drawSheet() {
    const { r, x, lit } = this._sheetRoom, name = (e) => { const n = this._st(e)?.attributes.friendly_name || e, p = (r.name || "") + " "; return n.startsWith(p) && n.length > p.length ? n.slice(p.length) : n; };
    const val = (e) => { const s = this._st(e); return !s ? "" : e.startsWith("climate.") ? (s.attributes.current_temperature == null ? "Unavailable" : `${s.attributes.current_temperature}°`) : this._hass.formatEntityState ? this._hass.formatEntityState(s) : `${s.state}${s.attributes.unit_of_measurement ? " " + s.attributes.unit_of_measurement : ""}`; };
    const line = (e, right) => `<div class="r"><button class="n" data-more="${esc(e)}">${esc(name(e))}</button>${right}</div>`;
    const html = `<header><span>${esc(r.name || "Room")}</span>${lit.n > 1 ? `<button class="all" data-all="${lit.on ? "off" : "on"}">${lit.on ? "All off" : "All on"}</button>` : ""}<button class="x" data-close aria-label="Close">${svgIcon(ICON.close, 20)}</button></header>` +
      [x.temperature, x.humidity].filter(Boolean).map((e) => line(e, `<em>${esc(val(e))}</em>`)).join("") + x.media.filter((e) => this._st(e)?.state === "playing").map((e) => line(e, `<em>${esc(this._st(e).attributes.media_title || "Playing")}</em>`)).join("") +
      x.lights.map((e) => { const s = this._st(e); return s ? line(e, s.state === "unavailable" ? "<em>Unavailable</em>" : `<button class="tg" role="switch" aria-checked="${s.state === "on"}" aria-label="${esc(name(e))}" data-toggle="${esc(e)}"></button>`) : ""; }).join("") +
      (!r.area && !x.lights.length ? `<div class="r"><em>Edit the card and pick this room's area to see its lights and sensors here.</em></div>` : "");
    // the same rows as before: only their values change, so a finger or the keyboard never loses its place
    const key = html.replace(/aria-checked="\w+"/g, "").replace(/<em>[^<]*<\/em>/g, "<em></em>").replace(/data-all="\w+">[^<]*/, "");
    if (key !== this._sheetKey) { this._sheetKey = key; this._sheet.innerHTML = html; return; }
    const t = document.createElement("template"); t.innerHTML = html;
    const now = this._sheet.querySelectorAll("em, .tg, .all"), next = t.content.querySelectorAll("em, .tg, .all");
    now.forEach((o, i) => { const n = next[i]; if (o.matches(".tg")) o.setAttribute("aria-checked", n.getAttribute("aria-checked")); else if (o.textContent !== n.textContent) o.textContent = n.textContent; if (n.dataset.all) o.dataset.all = n.dataset.all; });
  }
  _sheetClick(e) {
    const t = e.target.closest("[data-close], [data-toggle], [data-all], [data-more]");
    if (!t) return;
    const call = (ids, on) => { if (ids.length) this._hass.callService(ids.every((id) => id.startsWith("light.")) ? "light" : "homeassistant", on ? "turn_on" : "turn_off", { entity_id: ids }); };
    if ("close" in t.dataset) this._close();
    else if (t.dataset.toggle) call([t.dataset.toggle], this._hass.states[t.dataset.toggle]?.state !== "on");
    else if (t.dataset.all) call(this._sheetRoom.x.lights.filter((id) => this._hass.states[id]?.state !== "unavailable"), t.dataset.all === "on");
    else moreInfo(this, t.dataset.more);
  }
}
Object.assign(VacMapCard.prototype, light, surfaces, ground, weather);

if (!customElements.get("vac-map-card")) customElements.define("vac-map-card", VacMapCard);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "vac-map-card")) window.customCards.push({ type: "vac-map-card", name: "Vac Map", description: "A live 3D plan of your home, made from your robot vacuum's map.", preview: true, documentationURL: "https://github.com/papptronix/ha-vac-map" });
