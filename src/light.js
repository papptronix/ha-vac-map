// Light. Each lit room's colour spreads over a coarse map of its floor: walls and shut doors stop it, openings let it
// through. Floors, walls, steps and doors read that map in their material, so a wall takes the colour of the room it
// faces. It is worked out only when a light changes (a few ms) and fades over. Motion is a violet glow that spreads the
// same way. The sun stands where it really is.
import * as THREE from "three";
import { inPoly } from "./geom.js";
import { H } from "./util.js";

export const light = {};
{
  const P = light;
  const CELL = 16;      // cm per map cell
  const REACH = 5;      // how far light carries past an opening, in cells (about 80 cm to fall to a third)
  const SWEEPS = 40, FADE = 650;
  const TV = [0.12, 0.4, 1]; // a screen's bluish light
  const OFF = 27;       // a wall reads the map this far in front of itself, cm (clear of the edge cells _lmWrite fills in)
  // How the light sits on a surface: k = cover, lo / hi = brightness of the colour on dark / bright surfaces.
  const LOOK = { light: { k: 1.0, lo: 0.3, hi: 0.66 }, dark: { k: 1.15, lo: 0.62, hi: 2.4 } };

  // The floor as cells: which are indoors, and between which neighbours light can pass.
  P._lmGrid = function (fl) {
    const [bx0, by0, bx1, by1] = fl.box, x0 = bx0 - 2 * CELL, y0 = by0 - 2 * CELL;
    const w = Math.ceil((bx1 - x0) / CELL) + 2, h = Math.ceil((by1 - y0) / CELL) + 2, S = 4; // S: drawing px per cell (4 cm)
    const draw = (polys) => {
      const c = document.createElement("canvas"); c.width = w * S; c.height = h * S;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.setTransform(S / CELL, 0, 0, S / CELL, (-x0 * S) / CELL, (-y0 * S) / CELL);
      for (const [rings, fill] of polys) {
        g.beginPath();
        for (const r of rings) { r.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }
        g.fillStyle = fill; g.fill("evenodd");
      }
      return g.getImageData(0, 0, c.width, c.height).data;
    };
    const W = w * S;
    // a shut door stops light too (one with an open/closed sensor lets it through while open)
    const shut = this._doors.filter((o) => o.fl === fl && o.blocks !== false).map(({ d: { a, b } }) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (-(b[1] - a[1]) / L) * 8, ny = ((b[0] - a[0]) / L) * 8;
      return [[[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]];
    });
    const wall = draw([...fl.walls, ...shut].map((r) => [r, "#fff"]));
    const isWall = (px, py) => wall[(py * W + px) * 4 + 3] > 110;
    const N = w * h, room = new Int16Array(N).fill(-1), open = new Uint8Array(N), right = new Uint8Array(N), down = new Uint8Array(N);
    const rooms = this._rooms.filter((r) => r.fl === fl);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = x0 + (i + 0.5) * CELL, y = y0 + (j + 0.5) * CELL, n = j * w + i;
      let k = rooms.findIndex((r) => r.r.kind === "stairs" && inPoly(x, y, r.r.points));
      if (k < 0) k = rooms.findLastIndex((r) => inPoly(x, y, r.r.points));
      room[n] = k;
      open[n] = k >= 0 ? 1 : 0;
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const n = j * w + i, cx = i * S + S / 2, cy = j * S + S / 2;
      if (!open[n]) continue;
      if (i + 1 < w && open[n + 1]) { let ok = 1; for (let s = 0; s <= S && ok; s++) if (isWall(cx + s, cy)) ok = 0; right[n] = ok; }
      if (j + 1 < h && open[n + w]) { let ok = 1; for (let s = 0; s <= S && ok; s++) if (isWall(cx, cy + s)) ok = 0; down[n] = ok; }
    }
    return { w, h, x0, y0, room, open, right, down, rooms };
  };

  // Every solid thing on the floor gets a copy of its material that also reads the floor's light map.
  P._lmBuild = function () {
    const look = LOOK[this._dark ? "dark" : "light"];
    for (const fl of this._floors) {
      const G = this._lmGrid(fl), N = G.w * G.h;
      const data = new Uint8Array(N * 4), tex = new THREE.DataTexture(data, G.w, G.h, THREE.RGBAFormat);
      tex.colorSpace = THREE.SRGBColorSpace; // colours are stored for the eye; the graphics chip turns them back to light
      tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
      // which cells are indoors, softly: a wall's outside face must not pick up the edge cells _lmWrite fills in
      const mask = new THREE.DataTexture(new Uint8Array(N).map((_, i) => 255 * G.open[i]), G.w, G.h, THREE.RedFormat);
      mask.minFilter = mask.magFilter = THREE.LinearFilter; mask.unpackAlignment = 1; mask.needsUpdate = true;
      // motion: how much violet each cell gets (one channel)
      const vdata = new Uint8Array(N), vtex = new THREE.DataTexture(vdata, G.w, G.h, THREE.RedFormat);
      vtex.minFilter = vtex.magFilter = THREE.LinearFilter; vtex.unpackAlignment = 1; vtex.needsUpdate = true;
      const ao = this._aoMap(fl, G, CELL); // surface.js
      const U = { lmA: { value: ao }, lmV: { value: vtex }, lmW: { value: 1 }, lmM: { value: mask }, lmT: { value: tex }, lmB: { value: new THREE.Vector4(G.x0 + fl.dx, G.y0, G.w * CELL, G.h * CELL) }, lmK: { value: new THREE.Vector3(look.k, look.lo, look.hi) } };
      fl.lm = { ao, vdata, vtex, V: new Float32Array(N), vnow: new Float32Array(N), vsig: null, ...G, N, data, tex, mask, U, now: new Float32Array(N * 4), from: null, to: null, sig: null, L: new Float32Array(N * 4) };
      const made = new Map();
      const lit = (m) => {
        if (!m.isMeshStandardMaterial || m.transparent || m.emissive.getHex() || m.color.getHex() === this._pal.cap) return m;
        if (!made.has(m)) made.set(m, this._lmMat(m, U));
        return made.get(m);
      };
      const own = new Set(this._bots.map((o) => o.g)); // these have their own look
      const walk = (o, f) => { if (own.has(o)) return; f(o); o.children.forEach((c) => walk(c, f)); };
      for (const t of this._tvs) if (t.body) own.add(t.body);
      walk(fl.g, (o) => { if (o.isMesh && o.material) o.material = Array.isArray(o.material) ? o.material.map(lit) : lit(o.material); });
    }
  };

  P._lmMat = function (m, U) {
    const c = m.clone();
    c.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 lmP; varying vec3 lmN;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          lmP = (modelMatrix * vec4(position, 1.0)).xyz; lmN = normalize(mat3(modelMatrix) * normal);`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
          varying vec3 lmP; varying vec3 lmN; uniform sampler2D lmT; uniform sampler2D lmM; uniform sampler2D lmV; uniform sampler2D lmA; uniform float lmW; uniform vec4 lmB; uniform vec3 lmK;`)
        .replace("#include <opaque_fragment>", `#include <opaque_fragment>
          { vec3 n = normalize(lmN); float side = 1.0 - abs(n.y);
            vec2 uv = (lmP.xz + n.xz * ${OFF.toFixed(1)} - lmB.xy) / lmB.zw;
            vec4 l = texture2D(lmT, uv);
            l.a *= mix(1.0, texture2D(lmM, uv).r, side);
            // walls: strongest near the floor, softer towards the top
            float a = min(1.0, l.a * lmK.x) * mix(1.0, 0.92 - 0.42 * clamp(lmP.y / ${H.ext.toFixed(1)}, 0.0, 1.0), side);
            float b = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
            vec3 tint = vec3(1.0);${m.userData.surface ? `
            // a real floor keeps some of its own colour under the lamps
            tint = mix(tint, diffuseColor.rgb / max(0.02, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), 0.45);
            // and its boards, tiles or pile show in the light
            tint *= mix(1.0, dot(diffuseColor.rgb, vec3(0.3333)) / max(0.001, dot(diffuse, vec3(0.3333))) / ${m.userData.surface.toFixed(2)}, ${this._dark ? "0.95" : "0.35"});` : ""}
            gl_FragColor.rgb = mix(gl_FragColor.rgb, l.rgb * tint * (lmK.y + lmK.z * b), a);
            // depth: soft shade where a floor meets a wall, at the foot of the walls and in their corners
            float foot = lmP.y < 0.0 ? lmP.y + ${H.drop.toFixed(1)} : lmP.y;
            float shade = side > 0.5
              ? texture2D(lmM, uv).r * min(1.0, 0.7 * exp(-max(0.0, foot) / 20.0) + 0.6 * smoothstep(0.42, 0.8, texture2D(lmA, (lmP.xz + n.xz * 9.0 - lmB.xy) / lmB.zw).r))
              : smoothstep(0.02, 0.62, texture2D(lmA, uv).r);
            gl_FragColor.rgb *= 1.0 - ${this._dark ? "0.6" : "0.34"} * shade;
            // motion: violet, on the floor and the foot of the walls
            float v = texture2D(lmV, uv).r * mix(1.0, texture2D(lmM, uv).r * (0.95 - 0.8 * clamp(lmP.y / ${H.ext.toFixed(1)}, 0.0, 1.0)), side);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.39, 0.09, 0.93) * (${this._dark ? "0.55 + 1.1 * b" : "0.5 + 0.62 * b"}), min(0.85, v * lmW)); }`);
    };
    c.customProgramCacheKey = () => "fp3-lm" + (this._dark ? "d" : "l") + (m.userData.surface ? "s" : "");
    return c;
  };

  // After _update: a floor whose lights changed gets a new map, faded in (at once on the first draw).
  P._lmUpdate = function () {
    for (const fl of this._floors) {
      const lm = fl.lm;
      if (!lm) continue;
      const src = lm.rooms.map((room) => { // room.glow (set by the card's update): { a, c0, c1 }, colours as light
        const g = room.glow, L = room.label;
        return g && g.a > 0.01 ? { ...g, x: L.x, y: L.y, R: Math.max(120, Math.hypot(L.w, L.h) * 0.55) } : null;
      });
      const doors = this._doors.map((d) => (d.fl === fl ? String(d.blocks) : "")).join();
      if (lm.doors !== doors) { if (lm.doors !== undefined || doors.includes("false")) { const g = this._lmGrid(fl); lm.right = g.right; lm.down = g.down; } lm.doors = doors; lm.sig = lm.sig && ""; lm.vsig = lm.vsig && ""; }
      const tvs = this._tvs.filter((t) => t.fl === fl).map((t) => { // a TV that is on lights the floor in front
        const [ax, ay, bx, by] = t.t.at;
        return t.on ? { x: (ax + bx) / 2, y: (ay + by) / 2, n: t.t.side, w: Math.hypot(bx - ax, by - ay) } : null;
      }).filter(Boolean);
      const sig = JSON.stringify([src, tvs], (k, v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v));
      if (sig === lm.sig) continue;
      const first = lm.sig === null;
      lm.sig = sig;
      const to = this._lmSolve(lm, src, tvs);
      const still = first || !this._shown(fl.fi) || matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (still) { lm.now.set(to); if (lm.fade) { this._anim.delete(lm.fade); lm.fade = null; } this._lmWrite(lm); continue; }
      if (lm.fade) this._anim.delete(lm.fade);
      const from = lm.now.slice();
      let t0 = 0;
      lm.fade = { tick: (t) => {
        t0 ||= t;
        const k = Math.min(1, (t - t0) / FADE), e = k * k * (3 - 2 * k);
        for (let i = 0; i < to.length; i++) lm.now[i] = from[i] + (to[i] - from[i]) * e;
        this._lmWrite(lm);
        if (k >= 1) { this._anim.delete(lm.fade); lm.fade = null; }
      } };
      this._anim.add(lm.fade);
    }
  };

  // Light settling over the cells: every cell moves towards its own source and its open neighbours (the steady state of
  // a slow spread). It starts from the last answer, so a small change settles fast.
  P._lmSpread = function (lm, S, L, ch, reach, sweeps) {
    const { w, N, open, right, down } = lm, k = reach * reach, om = 1.75; // over-relaxation: settles in far fewer sweeps
    for (let it = 0; it < sweeps; it++) for (let n = 0; n < N; n++) { // always the same way: alternating settles about half as fast
      if (!open[n]) continue;
      const r = right[n], d = down[n], l = n > 0 ? right[n - 1] : 0, u = n >= w ? down[n - w] : 0, div = 1 + k * (r + d + l + u);
      for (let c = 0; c < ch; c++) {
        const o = n * ch + c;
        const sum = (r ? L[o + ch] : 0) + (l ? L[o - ch] : 0) + (d ? L[o + ch * w] : 0) + (u ? L[o - ch * w] : 0);
        L[o] = Math.max(0, L[o] + om * ((S[o] + k * sum) / div - L[o]));
      }
    }
    return L.slice();
  };

  // Is this cell in the TV's own room? (a TV hangs on a wall: the light must not start behind it)
  P._sameSide = (lm, n, t) => { t.k ??= lm.rooms.findIndex((r) => inPoly(t.x + t.n[0] * 30, t.y + t.n[1] * 30, r.r.points)); return lm.room[n] === t.k; };

  P._lmSolve = function (lm, src, tvs = []) {
    const { w, h, N, room, L } = lm;
    if (!src.some(Boolean) && !tvs.length) return L.fill(0).slice(); // all off: dark, whatever was lit before
    const S = new Float32Array(N * 4);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const n = j * w + i, s = room[n] >= 0 ? src[room[n]] : null;
      if (!s) continue;
      const dx = lm.x0 + (i + 0.5) * CELL - s.x, dy = lm.y0 + (j + 0.5) * CELL - s.y;
      const d = Math.min(1, Math.hypot(dx, dy) / s.R), a = s.a * (0.5 + 0.95 * (1 - d * d * (3 - 2 * d)));
      const t = Math.max(0, Math.min(1, (dx / s.R) * 0.5 + 0.5)); // a second colour comes in across the room
      for (let c = 0; c < 3; c++) S[n * 4 + c] = a * (s.c0[c] + (s.c1[c] - s.c0[c]) * t);
      S[n * 4 + 3] = a;
    }
    for (const t of tvs) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const n = j * w + i, dx = lm.x0 + (i + 0.5) * CELL - t.x, dy = lm.y0 + (j + 0.5) * CELL - t.y, f = dx * t.n[0] + dy * t.n[1];
      if (!lm.open[n] || f < -CELL || !this._sameSide(lm, n, t)) continue;
      const side = Math.abs(dx * t.n[1] - dy * t.n[0]), r = Math.hypot(Math.max(0, f), side * 0.8) / (t.w * 1.5);
      if (r >= 1) continue;
      const a = 3.2 * (1 - r) * (1 - r) * Math.min(1, 0.35 + f / (side + 1));
      for (let c = 0; c < 3; c++) S[n * 4 + c] += a * TV[c];
      S[n * 4 + 3] += a;
    }
    return this._lmSpread(lm, S, L, 4, REACH, SWEEPS);
  };

  const enc = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  // Cells outside or in a wall borrow a neighbour's value, so an edge isn't drawn darker than its room; in a wall
  // between two rooms the dimmer one's, or the bright room would show as a thin line in the dark one.
  const edges = (lm, data, ch) => {
    const { w, N, open } = lm;
    for (let n = w + 1; n < N - w - 1; n++) {
      if (open[n]) continue;
      let best = -1;
      for (const m of [n - 1, n + 1, n - w, n + w]) if (open[m] && (best < 0 || data[m * ch + ch - 1] < data[best * ch + ch - 1])) best = m;
      if (best >= 0) data.copyWithin(n * ch, best * ch, best * ch + ch);
      else data[n * ch + ch - 1] = 0;
    }
  };

  // ---- Motion ----
  // A room with motion glows violet from its middle, spreading through openings like light does.
  P._mvUpdate = function () {
    let live = false;
    for (const fl of this._floors) {
      const lm = fl.lm;
      if (!lm) continue;
      const src = lm.rooms.map((room) => (room.moving ? 1 : 0));
      if (this._shown(fl.fi) && src.includes(1)) live = true;
      const sig = src.join();
      if (sig === lm.vsig) continue;
      const first = lm.vsig === null;
      lm.vsig = sig;
      const { w, h, N, room, x0, y0 } = lm, S = new Float32Array(N);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const n = j * w + i, k = room[n];
        if (k < 0) continue;
        const x = x0 + (i + 0.5) * CELL, y = y0 + (j + 0.5) * CELL, l = lm.rooms[k].label;
        if (src[k]) { const d = Math.min(1, Math.hypot(x - l.x, y - l.y) / Math.max(120, Math.hypot(l.w, l.h) * 0.5)); S[n] = 0.1 + 1.5 * (1 - d) * (1 - d); }
      }
      const to = S.some((v) => v) ? this._lmSpread(lm, S, lm.V, 1, 4, 34) : lm.V.fill(0).slice();
      const write = () => { for (let n = 0; n < N; n++) if (lm.open[n]) lm.vdata[n] = 255 * Math.min(1, lm.vnow[n]); edges(lm, lm.vdata, 1); lm.vtex.needsUpdate = true; };
      if (lm.vfade) { this._anim.delete(lm.vfade); lm.vfade = null; }
      if (first || !this._shown(fl.fi) || matchMedia("(prefers-reduced-motion: reduce)").matches) { lm.vnow.set(to); write(); continue; }
      const from = lm.vnow.slice();
      let t0 = 0;
      lm.vfade = { tick: (t) => {
        t0 ||= t;
        const k = Math.min(1, (t - t0) / 900), e = k * k * (3 - 2 * k);
        for (let i = 0; i < N; i++) lm.vnow[i] = from[i] + (to[i] - from[i]) * e;
        write();
        if (k >= 1) { this._anim.delete(lm.vfade); lm.vfade = null; }
      } };
      this._anim.add(lm.vfade);
    }
    // it breathes slowly while something moves
    this._mvPulse ||= { tick: (t) => { const v = 0.82 + 0.18 * Math.sin(t / 700); for (const fl of this._floors) if (fl.lm) fl.lm.U.lmW.value = v; } };
    if (live && !matchMedia("(prefers-reduced-motion: reduce)").matches) this._anim.add(this._mvPulse); else this._anim.delete(this._mvPulse);
  };

  P._lmWrite = function (lm) {
    const { N, data, now, open } = lm;
    for (let n = 0; n < N; n++) {
      if (!open[n]) continue;
      const o = n * 4, a = now[o + 3];
      if (a < 0.002) { data[o + 3] = 0; continue; }
      for (let c = 0; c < 3; c++) data[o + c] = 255 * enc(Math.min(1, now[o + c] / a));
      data[o + 3] = 255 * Math.min(1, a);
    }
    edges(lm, data, 4);
    lm.tex.needsUpdate = true;
  };

  // ---- The sun ----
  // Where the sun really is now, from the home's place and the time turned to the plan by
  // config.north: the compass bearing of the plan's "up". Without north it only gets brighter, warmer or darker.
  P._sunAt = function (ms) {
    const { latitude: la, longitude: lo } = this._hass.config || {};
    if (la == null) return null;
    const rad = Math.PI / 180, d = ms / 864e5 - 10957.5; // days since 2000-01-01 12:00 UTC
    const g = (357.529 + 0.98560028 * d) * rad, q = 280.459 + 0.98564736 * d;
    const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, e = (23.439 - 3.6e-7 * d) * rad;
    const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
    const ha = (280.46062 + 360.98564737 * d + lo) * rad - ra, p = la * rad;
    const el = Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(ha));
    const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(p) - Math.sin(p) * Math.cos(ha));
    return { el: el / rad, az: (az / rad + 360) % 360 };
  };

  P._skyUpdate = function () {
    const s = this._sunAt(Date.now()), L = this._lights;
    if (!s) return;
    const ramp = (a, b) => { const k = Math.max(0, Math.min(1, (s.el - a) / (b - a))); return k * k * (3 - 2 * k); };
    const day = ramp(-6, 10), up = ramp(-1, 5), high = ramp(2, 26); // twilight to day; the sun itself; its height
    const night = this._dark ? 0.62 : 0.9;
    L.hemiI = L.base.hemiI * (night + (1 - night) * day);
    L.sunI = L.base.sunI * Math.max(0.22, up * (this._dark ? 2.6 : 1.1));
    const W = this._wxNow(), sunny = 1 - 0.85 * W.cloud * up; // weather.js: clouds soften the sun and its shadows
    L.sunI *= sunny; L.hemiI *= 1 + (this._dark ? 0.25 : 0.06) * W.cloud * day;
    // white by day, gold when low, a cool faint light at night
    const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
    const c = mix([0.62, 0.74, 1], mix(mix([1, 0.62, 0.32], [1, 0.97, 0.92], high), [0.9, 0.94, 1], W.cloud), up);
    L.sun.intensity = L.sunI; L.hemi.intensity = L.hemiI;
    this._sun.color.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
    { const h = mix(this._dark ? [0.72, 0.8, 1] : [0.88, 0.91, 1], [1, 1, 1], day); L.hemi.color.setRGB(h[0], h[1], h[2], THREE.SRGBColorSpace); }
    if (this._ground) this._ground.material.opacity = this._pal.shadow * (0.45 + 0.55 * high) * (1 - 0.75 * W.cloud * up);
    let dir = null;
    if (this._config.north != null && up > 0) {
      const a = ((s.az - this._config.north) * Math.PI) / 180, el = (Math.max(30, s.el) * Math.PI) / 180; // never lower than 30 deg: long shadows would cover the plan
      dir = [Math.sin(a) * Math.cos(el) * 1.3, Math.sin(el) * 1.3, -Math.cos(a) * Math.cos(el) * 1.3];
    }
    const was = this._sky?.dir, moved = !!was !== !!dir || (dir && Math.hypot(...dir.map((v, i) => v - was[i])) > 0.008);
    this._sky = { ...s, dir: moved ? dir : was };
    if (moved && this._base) {
      const b = this._base, to = dir || [-0.5, 1.1, -0.35];
      const t = this._sun.target.position;
      this._sun.position.set(t.x + b.span * to[0], b.span * to[1], t.z + b.span * to[2]);
      this._r.shadowMap.needsUpdate = true;
    }
  };
}
