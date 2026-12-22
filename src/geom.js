// Plane geometry on straight walls. Everything is in centimetres, x to the right and y down, as on the vacuum's map.

export const inPoly = (x, y, pts) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

export const areaOf = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const [a, b] = p[i], [c, d] = p[(i + 1) % p.length]; s += a * d - c * b; } return s / 2; };

export const boxOf = (pts) => {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of pts) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
  return b;
};

const uniq = (a) => [...new Set(a)].sort((p, q) => p - q);

// The outlines of the filled cells of a grid whose lines lie at xs and ys: [[outer ring, ...holes], ...].
export function trace(filled, xs, ys) {
  const w = xs.length - 1, h = ys.length - 1, at = (i, j) => i >= 0 && j >= 0 && i < w && j < h && filled(i, j);
  const out = new Map(); // corner -> the edges that leave it, with the filled side on their right
  const edge = (a, b, c, d) => { const k = a + "," + b; if (!out.has(k)) out.set(k, []); out.get(k).push([c, d, c - a, d - b]); };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (!at(i, j)) continue;
    if (!at(i, j - 1)) edge(i, j, i + 1, j);
    if (!at(i + 1, j)) edge(i + 1, j, i + 1, j + 1);
    if (!at(i, j + 1)) edge(i + 1, j + 1, i, j + 1);
    if (!at(i - 1, j)) edge(i, j + 1, i, j);
  }
  const outer = [], holes = [];
  for (const [k, list] of out) while (list.length) {
    const start = k.split(",").map(Number), ring = [start];
    let [x, y, dx, dy] = list.pop();
    while (x !== start[0] || y !== start[1]) {
      ring.push([x, y]);
      const next = out.get(x + "," + y);
      // two filled cells that touch at a corner only: turn right, so they stay two shapes
      let n = next.findIndex((e) => e[2] === -dy && e[3] === dx);
      if (n < 0) n = next.length - 1;
      [x, y, dx, dy] = next.splice(n, 1)[0];
    }
    const pts = ring.filter((p, i) => { const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length]; return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]); })
      .map(([i, j]) => [xs[i], ys[j]]);
    (areaOf(pts) > 0 ? outer : holes).push(pts);
  }
  const polys = outer.map((p) => [p]);
  for (const q of holes) {
    const [x, y] = q[0], inside = polys.filter((p) => inPoly(x + 0.01, y + 0.01, p[0]) || inPoly(x - 0.01, y - 0.01, p[0]) || inPoly(x + 0.01, y - 0.01, p[0]) || inPoly(x - 0.01, y + 0.01, p[0]));
    inside.sort((a, b) => areaOf(a[0]) - areaOf(b[0]))[0]?.push(q);
  }
  return polys;
}

// Rectangles [x0, y0, x1, y1] joined into shapes, less the ones in `cut`.
export function rectUnion(add, cut = []) {
  if (!add.length) return [];
  const xs = uniq([...add, ...cut].flatMap((r) => [r[0], r[2]])), ys = uniq([...add, ...cut].flatMap((r) => [r[1], r[3]]));
  const w = xs.length - 1, m = new Uint8Array(w * (ys.length - 1)), X = new Map(xs.map((v, i) => [v, i])), Y = new Map(ys.map((v, i) => [v, i]));
  const paint = (rs, v) => { for (const [a, b, c, d] of rs) for (let j = Y.get(b); j < Y.get(d); j++) for (let i = X.get(a); i < X.get(c); i++) m[j * w + i] = v; };
  paint(add, 1); paint(cut, 0);
  return trace((i, j) => m[j * w + i], xs, ys);
}

// Where rooms meet each other or the outside: [{ x0, y0, x1, y1, a, b }], a and b = the rooms' numbers, or -1 for outside
// (b is the room to the right or below). A later room wins where two overlap.
export function borders(rooms) {
  if (!rooms.length) return [];
  const xs = uniq(rooms.flatMap((r) => r.points.map((p) => p[0]))), ys = uniq(rooms.flatMap((r) => r.points.map((p) => p[1])));
  const w = xs.length - 1, h = ys.length - 1, lab = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? -1 : L[j * w + i]);
  const L = new Int16Array(w * h).fill(-1);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let k = rooms.length - 1; k >= 0; k--)
    if (inPoly((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2, rooms[k].points)) { L[j * w + i] = k; break; }
  const out = [];
  const run = (n, m, at) => {
    for (let i = 0; i <= n; i++) {
      let cur = null;
      for (let j = 0; j < m; j++) {
        const [a, b, x0, y0, x1, y1] = at(i, j);
        if (a === b) { cur = null; continue; }
        if (cur && cur.a === a && cur.b === b) { cur.x1 = x1; cur.y1 = y1; } else out.push((cur = { a, b, x0, y0, x1, y1 }));
      }
    }
  };
  run(w, h, (i, j) => [lab(i - 1, j), lab(i, j), xs[i], ys[j], xs[i], ys[j + 1]]);
  run(h, w, (j, i) => [lab(i, j - 1), lab(i, j), xs[i], ys[j], xs[i + 1], ys[j]]);
  return out;
}

export const T = 6; // half a wall's thickness, cm

const grown = ([x0, y0, x1, y1], along, across) => {
  const [a, b, c, d] = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
  return c - a >= d - b ? [a - along, b - across, c + along, d + across] : [a - across, b - along, c + across, d + along];
};

// A floor's walls and railings. floor: { rooms, open: [[x0, y0, x1, y1]], doors: [{ at }] }.
export function wallsOf(floor) {
  const rooms = floor.rooms || [], bs = borders(rooms), kind = (k) => (k < 0 ? "out" : rooms[k].kind || "room");
  const cuts = [...(floor.open || []), ...(floor.doors || []).map((d) => d.at)].map((s) => grown(s, 0, T + 6));
  const walls = [], rails = [];
  for (const b of bs) {
    const s = [b.x0, b.y0, b.x1, b.y1], ka = kind(b.a), kb = kind(b.b);
    if (ka === "open" && kb === "open") continue;
    // the edge of an open-to-below area is a railing, unless it is the house's outside wall
    if ((ka === "open" || kb === "open") && ka !== "out" && kb !== "out") rails.push(...cutLine(s, floor.open || []));
    else walls.push(grown(s, T, T));
  }
  return { walls: rectUnion(walls, cuts), rails, shell: rectUnion(bs.length ? shellRects(rooms) : []) };
}

// A shape as rectangles [x0, y0, x1, y1].
export function rectsOf(points) {
  const xs = uniq(points.map((p) => p[0])), ys = uniq(points.map((p) => p[1])), out = [];
  for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < xs.length; i++) if (inPoly((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2, points)) out.push([xs[i], ys[j], xs[i + 1], ys[j + 1]]);
  return out;
}

const shellRects = (rooms) => { // every room, grown by the wall round it: the house's outline
  const out = [];
  for (const { points } of rooms) {
    const xs = uniq(points.map((p) => p[0])), ys = uniq(points.map((p) => p[1]));
    for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < xs.length; i++)
      if (inPoly((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2, points)) out.push([xs[i] - T, ys[j] - T, xs[i + 1] + T, ys[j + 1] + T]);
  }
  return out;
};

// What is left of a straight line [x0, y0, x1, y1] without the stretches that lie in `gaps` on the same line.
export function cutLine([x0, y0, x1, y1], gaps) {
  const flat = y0 === y1, line = flat ? y0 : x0;
  let parts = [flat ? [Math.min(x0, x1), Math.max(x0, x1)] : [Math.min(y0, y1), Math.max(y0, y1)]];
  for (const g of gaps) {
    if (flat ? g[1] !== g[3] || g[1] !== line : g[0] !== g[2] || g[0] !== line) continue;
    const [a, b] = flat ? [Math.min(g[0], g[2]), Math.max(g[0], g[2])] : [Math.min(g[1], g[3]), Math.max(g[1], g[3])];
    parts = parts.flatMap(([p, q]) => [[p, Math.min(q, a)], [Math.max(p, b), q]].filter(([u, v]) => v - u > 0.5));
  }
  return parts.map(([a, b]) => (flat ? [a, line, b, line] : [line, a, line, b]));
}

// The best place for a room's name: the point furthest from its walls, moved to the middle of the free run across.
export function labelAt(points, inside = []) {
  const [x0, y0, x1, y1] = boxOf(points), step = Math.max(10, Math.min(x1 - x0, y1 - y0) / 24);
  let best = null;
  for (let y = y0 + step / 2; y < y1; y += step) for (let x = x0 + step / 2; x < x1; x += step) {
    if (!inPoly(x, y, points) || inside.some((q) => inPoly(x, y, q))) continue;
    let d = Infinity;
    for (let i = 0; i < points.length; i++) {
      const [ax, ay] = points[i], [bx, by] = points[(i + 1) % points.length], L2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2));
      d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
    }
    if (!best || d > best.d + 0.5) best = { x, y, d };
  }
  if (!best) return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  const run = (dx, dy) => { let k = 0; while (k < 3000 && inPoly(best.x + dx * k, best.y + dy * k, points)) k += 5; return k; };
  const l = run(-1, 0), r = run(1, 0), u = run(0, -1), d = run(0, 1);
  return { x: Math.round(best.x + (r - l) / 2), y: Math.round(best.y), w: l + r, h: u + d };
}

// A quarter-turn (0, 90, 180, 270 degrees clockwise) of every point in a floor.
export const turner = (deg) => {
  const q = (((Math.round((deg || 0) / 90) % 4) + 4) % 4);
  return ([x, y]) => (q === 0 ? [x, y] : q === 1 ? [-y, x] : q === 2 ? [-x, -y] : [y, -x]);
};
export function turnFloor(f, deg) {
  const t = turner(deg), seg = ([a, b, c, d]) => [...t([a, b]), ...t([c, d])];
  return { ...f, rooms: (f.rooms || []).map((r) => ({ ...r, points: r.points.map(t) })), open: (f.open || []).map(seg),
    doors: (f.doors || []).map((d) => ({ ...d, at: seg(d.at) })), tvs: (f.tvs || []).map((v) => ({ ...v, at: seg(v.at), side: v.side && t(v.side) })), dock: f.dock && t(f.dock) };
}

const cellsOf = (rects) => { const xs = uniq(rects.flatMap((r) => [r[0], r[2]])), ys = uniq(rects.flatMap((r) => [r[1], r[3]])); return [xs, ys]; };

// A shape with holes as one outline: a slit without width joins each hole to what is left of it.
const joined = ([outer, ...holes]) => {
  let ring = outer;
  const corner = (h) => h.reduce((a, p, i) => (p[0] < h[a][0] || (p[0] === h[a][0] && p[1] < h[a][1]) ? i : a), 0);
  for (const h of holes.map((q) => ({ q, k: corner(q) })).sort((a, b) => a.q[a.k][0] - b.q[b.k][0])) {
    const [vx, vy] = h.q[h.k];
    let at = -1, x = -Infinity;
    ring.forEach(([ax, ay], i) => { const [bx, by] = ring[(i + 1) % ring.length]; if (ax === bx && ax < vx && ax > x && Math.min(ay, by) <= vy && Math.max(ay, by) >= vy) { x = ax; at = i; } });
    if (at < 0) continue;
    ring = [...ring.slice(0, at + 1), [x, vy], ...h.q.slice(h.k), ...h.q.slice(0, h.k + 1), [x, vy], ...ring.slice(at + 1)].filter((p, i, a) => { const q = a[(i + a.length - 1) % a.length]; return p[0] !== q[0] || p[1] !== q[1]; });
  }
  return ring;
};

// Every room without the rectangle [x0, y0, x1, y1]. A room cut in two keeps its larger part, and with `split` the other
// parts become rooms too. One that is gone is left out.
export function cutRooms(rooms, rect, split = false) {
  const out = [];
  for (const r of rooms) {
    const b = boxOf(r.points);
    if (rect[0] >= b[2] || rect[2] <= b[0] || rect[1] >= b[3] || rect[3] <= b[1]) { out.push(r); continue; }
    const [xs, ys] = cellsOf([rect, ...r.points.map(([x, y]) => [x, y, x, y])]), mid = (a, i) => (a[i] + a[i + 1]) / 2;
    const left = trace((i, j) => { const x = mid(xs, i), y = mid(ys, j); return inPoly(x, y, r.points) && !(x > rect[0] && x < rect[2] && y > rect[1] && y < rect[3]); }, xs, ys)
      .map(joined).filter((p) => areaOf(p) > 2500).sort((p, q) => areaOf(q) - areaOf(p));
    if (left.length) out.push({ ...r, points: left[0] });
    if (split) for (const points of left.slice(1)) out.push({ name: "", ...(r.kind ? { kind: r.kind } : {}), ...(r.surface ? { surface: r.surface } : {}), points });
  }
  return out;
}

// The wall nearest to a point, within `reach`: the border, the point on it and how far away it is.
export function nearestWall(rooms, x, y, reach = 60, test = () => true) {
  let best = null;
  for (const b of borders(rooms)) {
    if (!test(b)) continue;
    const flatWall = b.y0 === b.y1, px = flatWall ? Math.max(b.x0, Math.min(b.x1, x)) : b.x0, py = flatWall ? b.y0 : Math.max(b.y0, Math.min(b.y1, y)), d = Math.hypot(x - px, y - py);
    if (d <= reach && (!best || d < best.d)) best = { b, x: px, y: py, d, flat: flatWall };
  }
  return best;
}

// A stretch of `width` cm on that wall, centred where it was touched, kept inside the wall's ends.
export function stretchOn({ b, x, y, flat: f }, width) {
  const [a, c, p] = f ? [b.x0, b.x1, x] : [b.y0, b.y1, y], w = Math.min(width, c - a), s = Math.round(Math.max(a, Math.min(c - w, p - w / 2)));
  return f ? [s, b.y0, Math.round(s + w), b.y0] : [b.x0, s, b.x0, Math.round(s + w)];
}

// How much of two shapes lies on the same spot, cm2.
export const overlap = (a, b) => { const R = rectsOf(b); return rectsOf(a).reduce((s, p) => s + R.reduce((t, q) => t + Math.max(0, Math.min(p[2], q[2]) - Math.max(p[0], q[0])) * Math.max(0, Math.min(p[3], q[3]) - Math.max(p[1], q[1])), 0), 0); };
