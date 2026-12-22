// Floors: wood, carpet, tile, stone or concrete, drawn here (no picture files). The patterns are grey, tinted by the
// theme's colour below, and run on from room to room. aoMap: soft shade where floors and walls meet.
import * as THREE from "three";
import { mulberry } from "./util.js";

export const SURFACES = {
  light: { wood: 0xd8b389, carpet: 0xe6e0d6, tile: 0xe2e9ec, stone: 0xd9d2c6, concrete: 0xcfd4d9 },
  dark: { wood: 0x5b4331, carpet: 0x413f43, tile: 0x43505a, stone: 0x4d4842, concrete: 0x434952 },
};
export const surfaces = {};
{
  const P = surfaces;
  const SIZE = { wood: [432, 640], carpet: [320, 320], tile: [360, 360], stone: [480, 480], concrete: [900, 900] }; // cm one pattern covers
  const MEAN = { wood: 0.72, carpet: 0.74, tile: 0.8, stone: 0.74, concrete: 0.74 }; // each pattern's average brightness (linear)
  const drawn = {}; // kept for the page: a theme change builds the scene again
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const grey = (v) => { const n = Math.round(255 * Math.max(0, Math.min(1, v))); return `rgb(${n},${n},${n})`; };

  // Soft random blotches that repeat without a seam: n cells across, from lo to hi, drawn over what is there.
  const blotches = (g, w, h, n, alpha, rnd) => {
    const s = canvas(n + 2, n + 2), q = s.getContext("2d"), v = [];
    for (let i = 0; i < n * n; i++) v.push(rnd());
    for (let j = 0; j < n + 2; j++) for (let i = 0; i < n + 2; i++) { q.fillStyle = grey(v[((j + n - 1) % n) * n + ((i + n - 1) % n)]); q.fillRect(i, j, 1, 1); }
    g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = "soft-light"; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(s, -w / n, -h / n, (w * (n + 2)) / n, (h * (n + 2)) / n); g.restore();
  };

  const DRAW = {
    // boards 18 cm wide and 1.1-2 m long, each its own shade, joints staggered
    wood(g, w, h, rnd) {
      const rows = 24, bw = w / rows, k = h / SIZE.wood[1];
      for (let r = 0; r < rows; r++) {
        const cuts = [];
        for (let y = rnd() * 160; y < SIZE.wood[1] - 60; y += 110 + rnd() * 90) cuts.push(y);
        cuts.forEach((y0, i) => {
          const y1 = i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + SIZE.wood[1], x = r * bw, v = 0.78 + rnd() * 0.2, warm = rnd() * 10 - 5;
          for (const off of [0, -SIZE.wood[1]]) { // a board over the bottom edge comes back at the top
            g.save(); g.beginPath(); g.rect(x, (y0 + off) * k, bw, (y1 - y0) * k); g.clip();
            g.fillStyle = `rgb(${255 * v + warm},${255 * v},${255 * v - warm})`; g.fillRect(x, (y0 + off) * k, bw, (y1 - y0) * k);
            g.restore();
          }
          for (let s = 0; s < 5; s++) { // grain
            const gx = x + rnd() * bw; g.strokeStyle = `rgba(40,20,0,${0.05 + rnd() * 0.09})`; g.lineWidth = 0.6 + rnd() * 1.4;
            for (const off of [0, -SIZE.wood[1]]) { g.beginPath(); g.moveTo(gx, (y0 + off + 4) * k); g.lineTo(gx, (y1 + off - 4) * k); g.stroke(); }
          }
          g.fillStyle = "rgba(20,10,0,.42)";
          g.fillRect(x, y0 * k, bw, 1.6);
        });
        g.fillStyle = "rgba(20,10,0,.36)"; g.fillRect(r * bw, 0, 1.6, h);
      }
    },
    // short pile: fine speckle over soft patches where it lies the other way
    carpet(g, w, h, rnd) {
      g.fillStyle = grey(0.88); g.fillRect(0, 0, w, h);
      const d = g.getImageData(0, 0, w, h);
      for (let i = 0; i < d.data.length; i += 4) { const v = (rnd() - 0.5) * 62; d.data[i] += v; d.data[i + 1] += v; d.data[i + 2] += v; }
      g.putImageData(d, 0, 0);
      blotches(g, w, h, 30, 0.34, rnd); blotches(g, w, h, 7, 0.14, rnd);
    },
    // 45 cm tiles with a pale joint
    tile(g, w, h, rnd) {
      const n = 8, s = w / n;
      g.fillStyle = grey(0.58); g.fillRect(0, 0, w, h);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { g.fillStyle = grey(0.87 + rnd() * 0.1); g.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3); }
      blotches(g, w, h, 20, 0.25, rnd);
    },
    // 60 x 30 cm slabs, every other row half a slab along
    stone(g, w, h, rnd) {
      const rows = 16, cols = 8, s = w / cols, t = h / rows;
      g.fillStyle = grey(0.6); g.fillRect(0, 0, w, h);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const x = (i + (j % 2) / 2) * s, v = grey(0.78 + rnd() * 0.17); for (const o of [0, -w]) { g.fillStyle = v; g.fillRect(x + o + 1, j * t + 1, s - 2, t - 2); } }
      blotches(g, w, h, 24, 0.35, rnd);
    },
    concrete(g, w, h, rnd) {
      g.fillStyle = grey(0.88); g.fillRect(0, 0, w, h);
      blotches(g, w, h, 5, 0.2, rnd); blotches(g, w, h, 17, 0.2, rnd); blotches(g, w, h, 60, 0.2, rnd);
      const d = g.getImageData(0, 0, w, h);
      for (let i = 0; i < d.data.length; i += 4) { const v = (rnd() - 0.5) * 20; d.data[i] += v; d.data[i + 1] += v; d.data[i + 2] += v; }
      g.putImageData(d, 0, 0);
    },
  };

  // The material of a floor. boards: the way wood runs on the screen, "x" (side to side) or "y".
  P._surface = function (k, boards) {
    if (!DRAW[k]) k = "wood";
    const turn = k === "wood" && boards === "x", id = "surface-" + k + (turn ? "-x" : "");
    if (this._mats[id]) return this._mats[id];
    const [w, h] = SIZE[k];
    if (!drawn[k]) { const c = (drawn[k] = canvas(k === "wood" ? 768 : 512, k === "wood" ? 1024 : 512)); DRAW[k](c.getContext("2d", { willReadFrequently: true }), c.width, c.height, mulberry(7)); }
    const t = new THREE.CanvasTexture(drawn[k]);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / w, 1 / h); if (turn) t.rotation = Math.PI / 2; // a floor's texture coordinates are cm
    t.anisotropy = Math.min(8, this._r.capabilities.getMaxAnisotropy());
    (this._surfTex ||= []).push(t);
    const m = this._M(id, { color: SURFACES[this._dark ? "dark" : "light"][k], map: t, roughness: k === "tile" ? 0.7 : 0.92 });
    m.userData.surface = MEAN[k]; // light.js: lamplight keeps some of its colour and pattern
    return m;
  };

  // A step is a box: give its faces texture coordinates in cm too, from where it stands.
  P._cmUV = function (m) {
    const { position: p, normal: n, uv } = m.geometry.attributes, o = m.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + o.x, y = p.getY(i) + o.y, z = p.getZ(i) + o.z;
      if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, x, -z); else uv.setXY(i, Math.abs(n.getX(i)) > 0.5 ? z : x, y);
    }
  };

  // How much wall is around each point (0-1), softly: 3 px per light-map cell, over the same area.
  P._aoMap = function (fl, G, cell) {
    const S = 3, W = G.w * S, H2 = G.h * S, c = canvas(W, H2), g = c.getContext("2d", { willReadFrequently: true }), rects = fl.walls;
    g.setTransform(S / cell, 0, 0, S / cell, (-G.x0 * S) / cell, (-G.y0 * S) / cell);
    g.fillStyle = "#fff";
    for (const rings of rects) {
      g.beginPath();
      for (const r of rings) { r.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }
      g.fill("evenodd");
    }
    const px = g.getImageData(0, 0, W, H2).data;
    let a = new Float32Array(W * H2), b = new Float32Array(W * H2);
    for (let i = 0; i < a.length; i++) a[i] = px[i * 4 + 3] / 255;
    const R = 4, blur = (n, m, at) => { for (let j = 0; j < m; j++) { let s = 0; for (let i = -R; i < n; i++) { if (i + R < n) s += a[at(i + R, j)]; if (i - R - 1 >= 0) s -= a[at(i - R - 1, j)]; if (i >= 0) b[at(i, j)] = s / (2 * R + 1); } } [a, b] = [b, a]; };
    for (let k = 0; k < 2; k++) { blur(W, H2, (i, j) => j * W + i); blur(H2, W, (i, j) => i * W + j); }
    const t = new THREE.DataTexture(Uint8Array.from(a, (v) => 255 * Math.max(0, Math.min(1, v))), W, H2, THREE.RedFormat);
    t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
    return t;
  };
}
