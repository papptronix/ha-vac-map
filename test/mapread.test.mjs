import test from "node:test";
import assert from "node:assert/strict";
import { FLOORS, drawMap } from "../demo/house.mjs";
import { readMap, readMarkers } from "../src/mapread.js";
import { areaOf, boxOf, borders, cutLine, inPoly, labelAt, rectUnion, turnFloor, wallsOf } from "../src/geom.js";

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
