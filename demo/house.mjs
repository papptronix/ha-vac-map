// A made-up house, drawn the way Home Assistant draws a Roborock map (4 pixels per 5 cm). Used by the tests, the demo
// page and the pictures in the README. rooms: [number in the app, name, x, y, width, height] in cm.
import { PALETTE } from "../src/mapread.js";

export const FLOORS = [
  { name: "Downstairs", dock: [660, 150], rooms: [
      [16, "Living room", 100, 100, 620, 480], [17, "Kitchen", 720, 100, 460, 330], [18, "Hall", 720, 430, 220, 430],
      [19, "Office", 100, 580, 380, 330], [20, "Bathroom", 480, 580, 240, 280], [21, "Garage", 940, 430, 420, 600]],
    open: [[720, 180, 720, 400], [720, 450, 720, 560], [480, 660, 480, 660], [170, 580, 330, 580], [720, 650, 720, 730], [780, 430, 880, 430], [940, 700, 940, 790]],
    furniture: [[300, 300, 160, 60], [820, 200, 120, 80], [150, 740, 70, 130], [1100, 700, 40, 40]] },
  { name: "Upstairs", dock: [640, 620], rooms: [
      [16, "Bedroom", 100, 100, 480, 420], [17, "Kids room", 740, 100, 400, 400], [18, "Landing", 580, 100, 160, 640],
      [19, "Guest room", 740, 500, 400, 380], [20, "Bath", 100, 520, 300, 260], [21, "Dressing room", 400, 520, 180, 260]],
    open: [[580, 200, 580, 290], [740, 300, 740, 390], [740, 560, 740, 650], [580, 600, 580, 690], [400, 620, 400, 700]],
    furniture: [[180, 180, 180, 200], [900, 160, 180, 90], [950, 700, 90, 100]] },
];

const rng = (a) => () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };

// -> { data, width, height }: like an ImageData. robot: [x, y] in cm; path: draw one.
export function drawMap(floor, { robot = null, path = true, zone = true, seed = 3, wobble = 1 } = {}) {
  const rnd = rng(seed), x1 = Math.max(...floor.rooms.map((r) => r[2] + r[4])) + 100, y1 = Math.max(...floor.rooms.map((r) => r[3] + r[5])) + 100;
  const w = Math.ceil(x1 / 5), h = Math.ceil(y1 / 5), W = w * 4, H = h * 4, grid = new Int8Array(w * h);
  const put = (x, y, v) => { if (x >= 0 && y >= 0 && x < w && y < h) grid[y * w + x] = v; };
  for (const [id, , x, y, rw, rh] of floor.rooms) for (let j = y / 5; j < (y + rh) / 5; j++) for (let i = x / 5; i < (x + rw) / 5; i++) put(i, j, id);
  const gap = (x, y) => floor.open.some(([a, b, c, d]) => x >= a - 6 && x <= c + 6 && y >= b - 6 && y <= d + 6);
  // walls: every room's edge, one or two cells thick, a cell to either side now and then as a real scan has
  for (const [, , x, y, rw, rh] of floor.rooms) for (const [ax, ay, bx, by] of [[x, y, x + rw, y], [x + rw, y, x + rw, y + rh], [x, y + rh, x + rw, y + rh], [x, y, x, y + rh]]) {
    const n = Math.round(Math.hypot(bx - ax, by - ay) / 5);
    let off = 0;
    for (let k = 0; k <= n; k++) {
      if (rnd() < 0.08) off = Math.round((rnd() * 2 - 1) * wobble);
      const px = ax + ((bx - ax) * k) / n, py = ay + ((by - ay) * k) / n;
      if (gap(px, py)) continue;
      for (const t of rnd() < 0.5 ? [0] : [0, -1]) put(Math.round(px / 5) + (ax === bx ? off + t : 0), Math.round(py / 5) + (ay === by ? off + t : 0), -1);
    }
  }
  for (const [x, y, fw, fh] of floor.furniture) for (let j = y / 5; j < (y + fh) / 5; j++) for (let i = x / 5; i < (x + fw) / 5; i++) put(i, j, i % 7 && j % 9 ? 0 : -1);
  // a few stray cells outside, seen through a window
  for (let k = 0; k < 40; k++) put(Math.round(4 + rnd() * 14), Math.round(30 + rnd() * 30), 16);
  const data = new Uint8ClampedArray(W * H * 4);
  const dot = (x, y, [r, g, b, a = 255]) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (Math.round(y) * W + Math.round(x)) * 4; data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = a; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = grid[(y >> 2) * w + (x >> 2)]; if (v) dot(x, y, v < 0 ? [93, 109, 126] : PALETTE[v]); }
  const px = (cm) => (cm / 5) * 4;
  if (zone) for (let y = px(200); y < px(330); y++) for (let x = px(500); x < px(600); x++) { // a no-go zone: half see-through red
    const o = (Math.round(y) * W + Math.round(x)) * 4; if (data[o + 3]) for (const [k, c] of [[0, 255], [1, 33], [2, 55]]) data[o + k] = Math.round(data[o + k] + (c - data[o + k]) * (127 / 255));
  }
  if (path) for (const [, , x, y, rw, rh] of floor.rooms) for (let yy = y + 30; yy < y + rh - 20; yy += 60) for (let q = px(x + 25); q < px(x + rw - 25); q++) for (const t of [0, 1]) { const o = ((Math.round(px(yy)) + t) * W + Math.round(q)) * 4; if (data[o + 3]) dot(q, px(yy) + t, [147, 194, 238]); }
  const disc = (cx, cy, r0, r1, c) => { for (let y = -r1; y <= r1; y++) for (let x = -r1; x <= r1; x++) { const d = Math.hypot(x, y); if (d >= r0 && d <= r1) dot(px(cx) + x, px(cy) + y, c); } };
  if (floor.dock) { // half see-through, as the real one: over a room the two colours are mixed
    const [cx, cy] = floor.dock.map(px);
    for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) if (Math.hypot(x, y) <= 12) {
      const o = (Math.round(cy + y) * W + Math.round(cx + x)) * 4;
      if (data[o + 3] < 255) data.set([102, 254, 218, 127], o); else for (const [k, c] of [[0, 102], [1, 254], [2, 218]]) data[o + k] = Math.round(data[o + k] + ((c - data[o + k]) * 127) / 255);
    }
  }
  if (robot) { disc(...robot, 0, 22, [255, 255, 255]); disc(...robot, 22, 24, [0, 0, 0]); }
  return { data, width: W, height: H };
}
