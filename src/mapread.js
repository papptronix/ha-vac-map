// From the picture of a vacuum's map to rooms, openings and the dock. Runs in the browser, on the pixels only.
//
// Home Assistant's Roborock integration draws each map at 4 pixels per 5 cm, with one exact colour per room, walls in
// grey, and the path, zones, dock and robot on top. The rooms are tidied (furniture filled in, wobbly walls made
// straight, neighbours sharing one wall line). Where two rooms meet and the map shows no wall, there is an opening.
import { trace } from "./geom.js";

const PX = 4;            // pixels per map cell
export const CELL = 5;   // cm per map cell
export const CM = CELL / PX;

// Room colours by the room's number (vacuum-map-parser-base, used by Home Assistant); 0 = a map without rooms.
export const PALETTE = [[32, 115, 185], [240, 178, 122], [133, 193, 233], [217, 136, 128], [52, 152, 219], [205, 97, 85], [243, 156, 18], [88, 214, 141],
  [245, 176, 65], [252, 212, 81], [72, 201, 176], [84, 153, 199], [133, 193, 233], [245, 176, 65], [82, 190, 128], [72, 201, 176],
  [165, 105, 189], [240, 178, 122], [133, 193, 233], [217, 136, 128], [52, 152, 219], [205, 97, 85], [243, 156, 18], [88, 214, 141],
  [245, 176, 65], [252, 212, 81], [72, 201, 176], [84, 153, 199], [133, 193, 233], [245, 176, 65], [82, 190, 128], [72, 201, 176], [165, 105, 189]];
const WALLS = [[93, 109, 126], [100, 196, 254]];
const OVERLAYS = [[255, 33, 55, 127 / 255], [163, 130, 211, 127 / 255], [173, 216, 255, 143 / 255], [255, 255, 255, 72 / 255], [127, 127, 127, 127 / 255]]; // zones: [r, g, b, alpha]
const key = (r, g, b) => (r << 16) | (g << 8) | b;

// The colour table: what a pixel means. >= 1: palette colour n (its first number + 1), -1 wall, -2 drawn on top.
const table = (() => {
  const m = new Map(), first = new Map();
  PALETTE.forEach((c, i) => { const k = key(...c); if (!first.has(k)) { first.set(k, i + 1); m.set(k, i + 1); } });
  for (const c of WALLS) m.set(key(...c), -1);
  for (const c of [[19, 87, 148], [223, 223, 223]]) m.set(key(...c), 0); // outside, and floor that belongs to no room
  return (r, g, b) => {
    const k = key(r, g, b);
    let v = m.get(k);
    if (v !== undefined) return v;
    v = -2;
    const over = (c) => OVERLAYS.some(([zr, zg, zb, a]) => Math.abs(c[0] + (zr - c[0]) * a - r) < 3 && Math.abs(c[1] + (zg - c[1]) * a - g) < 3 && Math.abs(c[2] + (zb - c[2]) * a - b) < 3);
    for (const [n, i] of first) if (over([n >> 16, (n >> 8) & 255, n & 255])) { v = i; break; } // a see-through zone over a room is still that room
    if (v === -2 && WALLS.some(over)) v = -1;
    m.set(k, v);
    return v;
  };
})();

// The dock is drawn see-through: over a room the picture holds the two colours mixed, over nothing its own (which a
// browser hands back a little off).
const DOCK = [102, 254, 218], UNDER_DOCK = new Set([...PALETTE, ...WALLS].flatMap((c) => {
  const m = c.map((v, k) => v + ((DOCK[k] - v) * 127) / 255);
  return [0, 1, 2, 3, 4, 5, 6, 7].map((q) => key(...m.map((v, k) => ((q >> k) & 1 ? Math.ceil(v) : Math.floor(v)))));
}));
const isDock = (r, g, b, a) => (a === 255 ? UNDER_DOCK.has(key(r, g, b)) : a > 100 && a < 150 && Math.abs(r - DOCK[0]) < 4 && Math.abs(g - DOCK[1]) < 4 && Math.abs(b - DOCK[2]) < 4);

// Where the dock and the robot are drawn on a map: { dock: [x, y], robot: [x, y] } in cm, or null.
export function readMarkers({ data, width, height }) {
  const px = new Uint32Array(data.buffer, data.byteOffset, width * height), known = new Map(), found = [null, null].map(() => ({ n: 0, x: 0, y: 0, x0: 1e9, y0: 1e9, x1: -1, y1: -1 }));
  for (let y = 0, i = 0, last = -1, f = null; y < height; y++) for (let x = 0; x < width; x++, i++) {
    if (px[i] !== last) { // long runs of one colour: look a colour up once
      last = px[i];
      if (!known.has(last)) { const o = i * 4, c = [data[o], data[o + 1], data[o + 2], data[o + 3]]; known.set(last, isDock(...c) ? found[0] : c[3] === 255 && !(c[0] | c[1] | c[2]) ? found[1] : null); }
      f = known.get(last);
    }
    if (f) { f.n++; f.x += x; f.y += y; if (x < f.x0) f.x0 = x; if (x > f.x1) f.x1 = x; if (y < f.y0) f.y0 = y; if (y > f.y1) f.y1 = y; }
  }
  const at = (f, most) => (f.n >= 20 && Math.max(f.x1 - f.x0, f.y1 - f.y0) < most ? [(f.x / f.n) * CM, (f.y / f.n) * CM] : null);
  return { dock: at(found[0], 80), robot: at(found[1], 90) };
}

// ---- grid helpers: masks are Uint8Array(w * h) ----
const grow = (m, w, h, r, v = 1) => { // cells of value v spread r cells every way (a square)
  let a = m;
  for (const [n, k, at] of [[w, h, (i, j) => j * w + i], [h, w, (i, j) => i * w + j]]) {
    const b = new Uint8Array(a.length).fill(1 - v);
    for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) if (a[at(i, j)] === v) for (let q = Math.max(0, i - r); q <= Math.min(n - 1, i + r); q++) b[at(q, j)] = v;
    a = b;
  }
  return a;
};
const close = (m, w, h, r) => grow(grow(m, w, h, r, 1), w, h, r, 0);
const open = (m, w, h, r) => grow(grow(m, w, h, r, 0), w, h, r, 1);

const pieces = (test, w, h) => { // connected groups of cells: [[cell, ...], ...]
  const seen = new Uint8Array(w * h), out = [];
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || !test(s)) continue;
    const list = [s]; seen[s] = 1;
    for (let q = 0; q < list.length; q++) {
      const n = list[q], x = n % w;
      for (const [m, ok] of [[n - 1, x > 0], [n + 1, x < w - 1], [n - w, n >= w], [n + w, n < w * (h - 1)]]) if (ok && !seen[m] && test(m)) { seen[m] = 1; list.push(m); }
    }
    out.push(list);
  }
  return out;
};

// Arms under 65 cm wide that lead nowhere are the laser looking out through a window or a gap: they go. An arm between
// two wider parts is a passage and stays. A room that is narrow all over is left as it is.
const prune = (m, w, h) => {
  const core = open(m, w, h, 6), n0 = m.reduce((a, b) => a + b, 0);
  if (core.reduce((a, b) => a + b, 0) < 0.5 * n0) return m;
  const part = new Int32Array(w * h);
  pieces((n) => core[n], w, h).forEach((p, k) => { for (const n of p) part[n] = p.length > 200 ? k + 1 : 0; });
  const out = Uint8Array.from(core, (v, n) => (v && part[n] ? 1 : 0));
  for (const p of pieces((n) => m[n] && !out[n], w, h)) {
    const touch = new Set();
    let edge = [];
    for (const n of p) for (const q of [n - 1, n + 1, n - w, n + w]) if (part[q]) { touch.add(part[q]); edge.push(n); }
    // how far it sticks out: a corner or a niche (up to half a metre) stays too
    const left = new Set(p);
    let far = 0;
    for (; edge.length && far <= 10; far++) { for (const n of edge) left.delete(n); edge = edge.flatMap((n) => [n - 1, n + 1, n - w, n + w].filter((q) => left.delete(q))); }
    if (touch.size > 1 || (far && far <= 10)) for (const n of p) out[n] = 1;
  }
  return out;
};

const spread = (lab, w, h, into, steps = Infinity) => { // empty cells that `into` allows take their nearest room
  let edge = [];
  for (let n = 0; n < w * h; n++) if (lab[n] > 0) edge.push(n);
  for (let k = 0; k < steps && edge.length; k++) {
    const next = [];
    for (const n of edge) {
      const x = n % w;
      for (const [m, ok] of [[n - 1, x > 0], [n + 1, x < w - 1], [n - w, n >= w], [n + w, n < w * (h - 1)]]) if (ok && lab[m] <= 0 && into(m)) { lab[m] = lab[n]; next.push(m); }
    }
    edge = next;
  }
};

// Straight lines for the walls: the places where most of the borders lie; borders within `tol` of a line move onto it.
const lines = (weight, tol, least) => {
  const kept = [];
  for (const i of [...weight.keys()].filter((i) => weight[i] >= least).sort((a, b) => weight[b] - weight[a])) if (!kept.some((k) => Math.abs(k - i) < tol)) kept.push(i);
  return kept.sort((a, b) => a - b);
};

// How much of the borders lies on those lines, and steps of 20 cm for a home at an angle to the picture, which has no lines.
const onLines = (weight, kept) => weight.reduce((a, b, i) => a + (kept.some((k) => Math.abs(k - i) < 2) ? b : 0), 0);
const steps = (weight) => { const used = [...weight.keys()].filter((i) => weight[i]), out = []; for (let i = used[0]; i < used.at(-1); i += 4) out.push(i); return [...out, used.at(-1)]; };

/**
 * Read a map picture (an ImageData).
 * Returns { rooms: [{ ids, points }], open: [[x0, y0, x1, y1]], dock, size: [width, height] }, all in cm on the picture.
 * ids: the numbers this room can have in the vacuum's app (some colours are used twice).
 */
export function readMap(img, { wobble = 20, smallest = 1 } = {}) {
  const w = Math.floor(img.width / PX), h = Math.floor(img.height / PX), N = w * h, { data } = img;
  const cls = new Int16Array(N), votes = new Map(), px = new Uint32Array(data.buffer, data.byteOffset, img.width * img.height), W = img.width;
  const mean = (o) => (data[o + 3] < 200 ? (data[o + 3] < 20 ? 0 : -2) : table(data[o], data[o + 1], data[o + 2]));
  let last = -1, lastIs = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const o0 = j * PX * W + i * PX, c0 = px[o0];
    let plain = true;
    for (let y = 0; y < PX && plain; y++) for (let x = 0; x < PX; x++) if (px[o0 + y * W + x] !== c0) { plain = false; break; }
    if (plain) { if (c0 !== last) { last = c0; lastIs = mean(o0 * 4); } cls[j * w + i] = lastIs; continue; } // most cells are one colour
    votes.clear();
    for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
      const o = ((j * PX + y) * img.width + i * PX + x) * 4;
      const v = mean(o);
      votes.set(v, (votes.get(v) || 0) + (v === -2 ? 0.2 : 1)); // what is under the path counts more than the path
    }
    cls[j * w + i] = [...votes].sort((a, b) => b[1] - a[1])[0][0];
  }
  const wall = Uint8Array.from(cls, (v) => (v === -1 ? 1 : 0));

  // each room on its own: path and zones filled from the nearest room, furniture filled in, specks and spikes dropped
  const raw = Int16Array.from(cls, (v) => (v > 0 ? v : 0));
  spread(raw, w, h, (n) => cls[n] === -2);
  const lab = new Int16Array(N), found = [], cells = (m2) => (m2 * 1e4) / (CELL * CELL);
  const spans = new Map(); // each colour's box
  for (let j = 0, n = 0; j < h; j++) for (let i = 0; i < w; i++, n++) if (raw[n] > 0) {
    const b = spans.get(raw[n]); if (!b) spans.set(raw[n], [i, j, i, j]); else { if (i < b[0]) b[0] = i; if (i > b[2]) b[2] = i; b[3] = j; }
  }
  for (const [colour, b] of spans) { // worked out on its own piece of the picture, with some room round it
    const x0 = b[0] - 14, y0 = b[1] - 14, cw = b[2] - x0 + 15, ch = b[3] - y0 + 15, at = (n) => { const x = (n % cw) + x0, y = Math.floor(n / cw) + y0; return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x; };
    const mine = new Int16Array(cw * ch); for (let n = 0; n < mine.length; n++) { const q = at(n); mine[n] = q < 0 ? -9 : raw[q]; }
    const free = (n) => mine[n] === colour || mine[n] === 0;
    let m = close(open(Uint8Array.from(mine, (v) => (v === colour ? 1 : 0)), cw, ch, 1), cw, ch, 4);
    for (const hole of pieces((n) => !m[n], cw, ch)) if (!hole.some((n) => n < cw || n >= cw * (ch - 1) || n % cw === 0 || n % cw === cw - 1)) for (const n of hole) if (free(n)) m[n] = 1;
    m = prune(m, cw, ch);
    for (const p of pieces((n) => m[n] && free(n), cw, ch)) if (p.length >= cells(smallest)) {
      found.push({ colour });
      for (const n of p) if (!lab[at(n)]) lab[at(n)] = found.length;
    }
  }
  if (!found.length) return { rooms: [], open: [], dock: null, size: [img.width, img.height] };
  // the thickness of the walls between rooms goes to the nearer room, so neighbours share one line
  const all = Uint8Array.from(lab, (v) => (v ? 1 : 0)), joined = close(all, w, h, 5);
  for (const hole of pieces((n) => !joined[n], w, h)) if (hole.length < cells(1.5)) for (const n of hole) joined[n] = 1;
  spread(lab, w, h, (n) => joined[n]);

  // straight walls: lines where the borders are, then each rectangle between lines goes to the room that fills it most
  const vx = new Float64Array(w + 1), vy = new Float64Array(h + 1), L = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? 0 : lab[j * w + i]);
  for (let j = 0; j < h; j++) for (let i = 0; i <= w; i++) if (L(i - 1, j) !== L(i, j)) vx[i]++;
  for (let j = 0; j <= h; j++) for (let i = 0; i < w; i++) if (L(i, j - 1) !== L(i, j)) vy[j]++;
  let xs = lines(vx, wobble / CELL, 30 / CELL), ys = lines(vy, wobble / CELL, 30 / CELL);
  const sum = (v) => v.reduce((a, b) => a + b, 0);
  if (onLines(vx, xs) + onLines(vy, ys) < 0.5 * (sum(vx) + sum(vy))) { xs = steps(vx); ys = steps(vy); }
  const gw = xs.length - 1, gh = ys.length - 1;
  const cell = new Int16Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const count = new Map();
    for (let y = ys[j]; y < ys[j + 1]; y++) for (let x = xs[i]; x < xs[i + 1]; x++) { const v = lab[y * w + x]; count.set(v, (count.get(v) || 0) + 1); }
    cell[j * gw + i] = [...count].sort((a, b) => b[1] - a[1])[0][0];
  }
  // a notch or a bump under 45 cm between two stretches of the same room is not a wall
  const thin = 45 / CELL;
  for (let k = 0; k < 3; k++) {
    for (let j = 0; j < gh; j++) for (let i = 1; i < gw - 1;) { let e = i; while (e < gw - 1 && cell[j * gw + e] === cell[j * gw + i]) e++; const a = cell[j * gw + i - 1]; if (a === cell[j * gw + e] && xs[e] - xs[i] < thin) for (let q = i; q < e; q++) cell[j * gw + q] = a; i = Math.max(e, i + 1); }
    for (let i = 0; i < gw; i++) for (let j = 1; j < gh - 1;) { let e = j; while (e < gh - 1 && cell[e * gw + i] === cell[j * gw + i]) e++; const a = cell[(j - 1) * gw + i]; if (a === cell[e * gw + i] && ys[e] - ys[j] < thin) for (let q = j; q < e; q++) cell[q * gw + i] = a; j = Math.max(e, j + 1); }
  }
  const rooms = [], size = (n) => (xs[(n % gw) + 1] - xs[n % gw]) * (ys[Math.floor(n / gw) + 1] - ys[Math.floor(n / gw)]);
  found.forEach((f, k) => {
    const ps = pieces((n) => cell[n] === k + 1, gw, gh).map((p) => ({ p, a: p.reduce((s, n) => s + size(n), 0) })).sort((a, b) => b.a - a.a);
    for (const { p } of ps.slice(1)) for (const n of p) cell[n] = 0;
    if (!ps.length || ps[0].a < cells(smallest)) { for (const { p } of ps) for (const n of p) cell[n] = 0; return; }
    const keep = new Set(ps[0].p), poly = trace((i, j) => keep.has(j * gw + i), xs, ys).sort((a, b) => b[0].length - a[0].length)[0];
    rooms.push({ ids: PALETTE.map((c, i) => i).filter((i) => key(...PALETTE[i]) === key(...PALETTE[f.colour - 1])), points: poly[0].map(([x, y]) => [x * CELL, y * CELL]), area: ps[0].a * CELL * CELL / 1e4 });
  });

  // a room inside another comes after it: the later one wins where two overlap
  rooms.sort((a, b) => b.area - a.area);

  // openings: along a line two rooms share, the stretches with no wall drawn near it
  const openings = [], near = Math.round(20 / CELL);
  const scan = (n, m, at, seg) => {
    for (let i = 1; i < n; i++) for (let j = 0, run = null; j <= m; j++) {
      const pair = j < m ? at(i, j) : null, on = pair && pair[0] && pair[1] && pair[0] !== pair[1] ? pair.join() : null;
      if (run && run.on !== on) { seg(i, run.from, j); run = null; }
      if (on && !run) run = { on, from: j };
    }
  };
  const stretch = (len, isWall, put) => {
    const v = Array.from({ length: len }, (_, k) => (isWall(k) ? 1 : 0));
    const flip = (val, shorter, ends) => { for (let a = 0; a < len;) { let b = a; while (b < len && v[b] === v[a]) b++; if (v[a] === val && b - a < shorter && (ends || (a > 0 && b < len))) v.fill(1 - val, a, b); a = b; } };
    flip(0, 20 / CELL, false); flip(1, 40 / CELL, false); flip(0, 50 / CELL, true); // a cupboard is not a wall; a gap under 50 cm is not an opening
    for (let a = 0; a < len;) { let b = a; while (b < len && v[b] === v[a]) b++; if (!v[a]) put(a, b); a = b; }
  };
  const isWall = (x, y) => x >= 0 && y >= 0 && x < w && y < h && wall[y * w + x];
  const wallNear = (flat, line, k) => { for (let d = -near; d < near; d++) if (flat ? isWall(k, line + d) : isWall(line + d, k)) return true; return false; };
  scan(gw, gh, (i, j) => [cell[j * gw + i - 1], cell[j * gw + i]], (i, a, b) => stretch(ys[b] - ys[a], (k) => wallNear(false, xs[i], ys[a] + k),
    (p, q) => openings.push([xs[i], ys[a] + p, xs[i], ys[a] + q].map((v) => v * CELL))));
  scan(gh, gw, (j, i) => [cell[(j - 1) * gw + i], cell[j * gw + i]], (j, a, b) => stretch(xs[b] - xs[a], (k) => wallNear(true, ys[j], xs[a] + k),
    (p, q) => openings.push([xs[a] + p, ys[j], xs[a] + q, ys[j]].map((v) => v * CELL))));
  return { rooms, open: openings, dock: readMarkers(img).dock?.map(Math.round) || null, size: [img.width, img.height] };
}
