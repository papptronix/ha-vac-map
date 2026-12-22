import test from "node:test";
import assert from "node:assert/strict";
import { FLOORS, drawMap } from "../demo/house.mjs";
import { readMap, readMarkers } from "../src/mapread.js";
import { areaOf, boxOf, borders, cutLine, cutRooms, inPoly, labelAt, rectUnion, turnFloor, wallsOf } from "../src/geom.js";

const mid = (s) => [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2];

for (const floor of FLOORS) for (const seed of [1, 2, 3, 4]) test(`${floor.name}, scan ${seed}: every room is found in its place, with straight walls`, () => {
  const m = readMap(drawMap(floor, { seed, robot: [300, 420] }));
  assert.equal(m.rooms.length, floor.rooms.length);
  for (const [id, name, x, y, w, h] of floor.rooms) {
    const r = m.rooms.find((q) => q.ids.includes(id));
    assert.ok(r, name);
    const b = boxOf(r.points);
    for (const [got, want] of [[b[0], x], [b[1], y], [b[2], x + w], [b[3], y + h]]) assert.ok(Math.abs(got - want) <= 15, `${name}: edge at ${got}, not ${want}`);
    assert.equal(r.points.length, 4, `${name} is a rectangle`);
    assert.ok(Math.abs(areaOf(r.points) / 1e4 - (w * h) / 1e4) < 1.2, `${name} has the right size`);
  }
  // openings: each real one (50 cm and up) is found, and no others
  const real = floor.open.filter((s) => Math.hypot(s[2] - s[0], s[3] - s[1]) >= 80);
  assert.equal(m.open.length, real.length);
  for (const s of real) assert.ok(m.open.some((o) => Math.hypot(mid(o)[0] - mid(s)[0], mid(o)[1] - mid(s)[1]) < 30), `opening at ${mid(s)}`);
  assert.ok(Math.hypot(m.dock[0] - floor.dock[0], m.dock[1] - floor.dock[1]) < 5);
});

test("the robot is found where it is drawn, and not on a map without one", () => {
  assert.deepEqual(readMarkers(drawMap(FLOORS[0], { robot: [830, 640] })).robot.map(Math.round), [830, 640]);
  assert.equal(readMarkers(drawMap(FLOORS[0])).robot, null);
});

test("an empty or strange picture gives no rooms and no error", () => {
  assert.deepEqual(readMap({ data: new Uint8ClampedArray(400 * 400 * 4), width: 400, height: 400 }).rooms, []);
  assert.deepEqual(readMap({ data: new Uint8ClampedArray(400 * 400 * 4).fill(200), width: 400, height: 400 }).rooms, []);
  assert.deepEqual(readMap({ data: new Uint8ClampedArray(4), width: 1, height: 1 }).rooms, []);
});

test("a map without rooms is one room", () => {
  const f = { ...FLOORS[0], rooms: [[0, "All", 100, 100, 450, 350]], open: [], furniture: [], dock: null };
  const img = drawMap(f); // number 0 is not drawn by the demo: paint it
  for (let y = 100; y < 380; y++) for (let x = 100; x < 460; x++) { const o = (y * img.width + x) * 4; img.data.set([32, 115, 185, 255], o); }
  assert.equal(readMap(img).rooms.length, 1);
});

test("shapes: rectangles join, holes stay, corners that touch stay apart", () => {
  const ring = rectUnion([[0, 0, 100, 10], [0, 90, 100, 100], [0, 0, 10, 100], [90, 0, 100, 100]]);
  assert.equal(ring.length, 1); assert.equal(ring[0].length, 2);
  assert.equal(rectUnion([[0, 0, 10, 10], [10, 10, 20, 20]]).length, 2);
  assert.equal(rectUnion([[0, 0, 100, 10]], [[40, 0, 60, 10]]).length, 2);
  assert.deepEqual(rectUnion([]), []);
});

test("walls: doors and openings cut them, an open-to-below area gets a railing", () => {
  const A = { points: [[0, 0], [400, 0], [400, 300], [0, 300]] }, B = { points: [[400, 0], [800, 0], [800, 300], [400, 300]] };
  assert.equal(borders([A, B]).filter((b) => b.a >= 0 && b.b >= 0).length, 1);
  const inWall = (f, x, y) => wallsOf(f).walls.some((p) => inPoly(x, y, p[0]) && !p.slice(1).some((h) => inPoly(x, y, h)));
  assert.ok(inWall({ rooms: [A, B] }, 400, 150));
  assert.ok(!inWall({ rooms: [A, B], open: [[400, 100, 400, 200]] }, 400, 150));
  assert.ok(!inWall({ rooms: [A, B], doors: [{ at: [100, 0, 190, 0] }] }, 150, 0));
  assert.ok(inWall({ rooms: [A, B], doors: [{ at: [100, 0, 190, 0] }] }, 250, 0));
  const f = wallsOf({ rooms: [A, { ...B, kind: "open" }] });
  assert.deepEqual(f.rails, [[400, 0, 400, 300]]);
  assert.deepEqual(cutLine([0, 0, 0, 100], [[0, 20, 0, 40]]), [[0, 0, 0, 20], [0, 40, 0, 100]]);
});

test("a quarter-turn four times is where it started; names stay inside their rooms", () => {
  const f = { rooms: [{ points: [[0, 0], [400, 0], [400, 300], [200, 300], [200, 100], [0, 100]] }], open: [[1, 2, 3, 4]], doors: [{ at: [0, 0, 90, 0] }], tvs: [], dock: [5, 6] };
  let t = f; for (let i = 0; i < 4; i++) t = turnFloor(t, 90);
  assert.deepEqual(t.rooms, f.rooms.map((r) => ({ ...r, points: r.points.map(([x, y]) => [x + 0, y + 0]) }))); assert.deepEqual(t.dock, f.dock);
  const l = labelAt(f.rooms[0].points); assert.ok(inPoly(l.x, l.y, f.rooms[0].points));
});

// ---- what once went wrong ----
const turned = (m, deg) => { // the same map at an angle, in whole cells as the vacuum has it
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), w = m.width / 4, h = m.height / 4, W = Math.ceil(w * Math.abs(c) + h * Math.abs(s)) + 8, H = Math.ceil(w * Math.abs(s) + h * Math.abs(c)) + 8;
  const o = { data: new Uint8ClampedArray(W * H * 64), width: W * 4, height: H * 4 };
  for (let y = 0; y < H * 4; y++) for (let x = 0; x < W * 4; x++) {
    const i = (x >> 2) - W / 2, j = (y >> 2) - H / 2, u = Math.round(i * c + j * s + w / 2), v = Math.round(-i * s + j * c + h / 2);
    if (u >= 0 && v >= 0 && u < w && v < h) o.data.set(m.data.subarray(((v * 4 + 1) * m.width + u * 4 + 1) * 4, ((v * 4 + 1) * m.width + u * 4 + 1) * 4 + 4), (y * o.width + x) * 4);
  }
  return o;
};
const total = (rooms) => rooms.reduce((s, r) => s + areaOf(r.points) / 1e4, 0);
const plan = (rooms, more = {}) => ({ name: "Test", dock: null, open: [], furniture: [], ...more, rooms: rooms.map(([id, ...r]) => [id, `Room ${id}`, ...r]) });
const paint = (img, [x0, y0, x1, y1], c) => { for (let y = Math.round(y0 * 0.8); y < y1 * 0.8; y++) for (let x = Math.round(x0 * 0.8); x < x1 * 0.8; x++) img.data.set(c, (y * img.width + x) * 4); return img; };

for (const deg of [5, 10, 15, 30, 45, 80]) test(`a home at ${deg} degrees to the picture keeps its rooms and size`, () => {
  const m = readMap(turned(drawMap(FLOORS[0], { path: false, zone: false }), deg)), real = FLOORS[0].rooms.reduce((s, r) => s + (r[4] * r[5]) / 1e4, 0);
  assert.equal(m.rooms.length, FLOORS[0].rooms.length);
  assert.ok(Math.abs(total(m.rooms) - real) < real * 0.1, `${total(m.rooms)} m2 of ${real}`);
});

test("the dock is found as a browser hands it back: mixed into the floor, or a little off over nothing", () => {
  const mixed = [165, 105, 189].map((v, k) => Math.round(v + (([102, 254, 218][k] - v) * 127) / 255));
  const base = () => drawMap({ ...FLOORS[0], dock: null }, { path: false, zone: false });
  for (const [box, c] of [[[300, 200, 330, 230], [...mixed, 255]], [[20, 20, 50, 50], [102, 255, 219, 127]]]) {
    const d = readMarkers(paint(base(), box, c)).dock;
    assert.ok(d && Math.abs(d[0] - (box[0] + 15)) < 3 && Math.abs(d[1] - (box[1] + 15)) < 3);
  }
});

test("a drawn background or floor of no room does not flood into rooms", () => {
  const f = plan([[16, 100, 100, 500, 400]], { open: [[600, 200, 600, 320]] }), img = drawMap(f, { path: false, zone: false });
  for (let o = 0; o < img.data.length; o += 4) if (!img.data[o + 3]) img.data.set([19, 87, 148, 255], o);
  assert.ok(Math.abs(total(readMap(img).rooms) - 20) < 1.5);
});

test("thin walls with small gaps stay walls, also under a no-go zone", () => {
  const f = plan([[16, 100, 100, 400, 400], [17, 500, 100, 400, 400]]), img = drawMap(f, { path: false, zone: false, wobble: 0 });
  for (let y = 120; y < 480; y += 40) for (let yy = y; yy < y + 5; yy += 5) paint(img, [485, yy, 510, yy + 5], [165, 105, 189, 255]); // a hole of one cell every 40 cm
  assert.equal(readMap(img).open.length, 0);
  assert.equal(readMap(paint(drawMap(f, { path: false, zone: false }), [470, 200, 530, 320], [174, 71, 91, 255])).open.length, 0);
});

test("a room inside a room comes after it", () => {
  const f = plan([[17, 100, 100, 800, 700], [16, 400, 300, 200, 200]]), m = readMap(drawMap(f, { path: false, zone: false }));
  assert.deepEqual(m.rooms.map((r) => r.ids[0]), [1, 16]);
  assert.ok(borders(m.rooms).some((b) => b.a === 0 && b.b === 1));
});

test("erasing the middle of a room leaves a hole; drawing across one splits it", () => {
  const A = { name: "A", area: "a", points: [[0, 0], [600, 0], [600, 600], [0, 600]] };
  const [hole] = cutRooms([A], [200, 200, 400, 400]);
  assert.equal(areaOf(hole.points) / 1e4, 32);
  assert.ok(!inPoly(300, 300, hole.points) && inPoly(100, 300, hole.points) && inPoly(500, 300, hole.points));
  const [more] = cutRooms([hole], [450, 250, 550, 350]);
  assert.equal(areaOf(more.points) / 1e4, 31);
  assert.ok(!inPoly(500, 300, more.points) && !inPoly(300, 300, more.points) && inPoly(425, 300, more.points));
  assert.equal(cutRooms([A], [200, 0, 300, 600]).length, 1);
  const parts = cutRooms([A], [200, 0, 300, 600], true);
  assert.deepEqual(parts.map((r) => [r.name, r.area, areaOf(r.points) / 1e4]), [["A", "a", 18], ["", undefined, 12]]);
});

test("a big home is read in good time", () => {
  const f = plan(Array.from({ length: 12 }, (_, i) => [1 + i, 100 + (i % 4) * 700, 100 + Math.floor(i / 4) * 700, 700, 700])), t = performance.now();
  assert.equal(readMap(drawMap(f)).rooms.length > 6, true);
  assert.ok(performance.now() - t < 6000);
});
