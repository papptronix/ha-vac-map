// The card's config, checked and with every coordinate a real number. The original is never changed (HA freezes it).
const num = (v, what) => { const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN; if (!Number.isFinite(n)) throw new Error(`${what} must be a number`); return Math.round(n * 10) / 10 + 0; };
const line = (v, what) => { if (!Array.isArray(v) || v.length !== 4) throw new Error(`${what} needs "at" with four numbers: x0, y0, x1, y1`); return v.map((n) => num(n, what)); };
const list = (v, what) => { if (v == null) return []; if (!Array.isArray(v)) throw new Error(`${what} must be a list`); return v; };

export function readConfig(config) {
  const c = JSON.parse(JSON.stringify(config || {}));
  if (c.north != null) c.north = num(c.north, "north");
  c.floors = list(c.floors, "floors").map((f, i) => {
    const where = f?.name || `Floor ${i + 1}`;
    if (!f || typeof f !== "object") throw new Error(`${where} is not a floor`);
    if (f.rotate != null) f.rotate = num(f.rotate, "rotate");
    if (f.rooms != null) f.rooms = list(f.rooms, "rooms").map((r) => {
      if (!Array.isArray(r?.points) || r.points.length < 4) throw new Error(`The room "${r?.name || "?"}" has no shape (points)`);
      return { ...r, points: r.points.map((p) => { if (!Array.isArray(p) || p.length !== 2) throw new Error(`The room "${r.name || "?"}" has a point that isn't [x, y]`); return p.map((n) => num(n, "points")); }) };
    });
    for (const k of ["open", "erased"]) if (f[k] != null) f[k] = list(f[k], k).map((s) => line(s, k));
    if (f.doors != null) f.doors = list(f.doors, "doors").map((d) => ({ ...d, at: line(d?.at, `The door "${d?.name || "?"}"`) }));
    if (f.tvs != null) f.tvs = list(f.tvs, "tvs").map((t) => ({ ...t, at: line(t?.at, "A TV"), ...(t.side ? { side: t.side.map((n) => num(n, "side")) } : {}) }));
    for (const k of ["dock", "size"]) if (f[k] != null) f[k] = list(f[k], k).map((n) => num(n, k));
    return f;
  });
  return c;
}
