// What Home Assistant knows about a room: its area's lights, sensors, motion and media players.

const first = (list) => list.length ? list[0] : null;
const cache = new WeakMap(); // hass.entities -> { devices, map: { area id: [entity ids] } }

const byArea = (hass) => {
  const reg = hass.entities || {};
  const had = cache.get(reg);
  if (had && had.devices === hass.devices) return had.map; // a device that moves to another area changes only hass.devices
  const out = {};
  for (const [id, e] of Object.entries(reg)) {
    if (e.hidden || e.entity_category) continue;
    const area = e.area_id || hass.devices?.[e.device_id]?.area_id;
    if (area) (out[area] ||= []).push(id);
  }
  cache.set(reg, { devices: hass.devices, map: out });
  return out;
};

const list = (v) => (v == null ? null : Array.isArray(v) ? v : [v]);

// A room's entities. What the room names itself (lights, temperature, humidity, motion, media) wins over its area.
export function entitiesOf(hass, room) {
  const ids = (room.area && byArea(hass)[room.area]) || [], st = hass.states, skip = new Set(list(room.exclude) || []);
  const pick = (domain, classes) => ids.filter((e) => e.startsWith(domain + ".") && st[e] && !skip.has(e) && (!classes || classes.includes(st[e].attributes.device_class)));
  let lights = list(room.lights) || pick("light");
  // a group whose lights are all here anyway (or a Hue room, beside real lights) would count them twice
  if (!room.lights) {
    const alone = lights.filter((e) => !Array.isArray(st[e].attributes.entity_id) && !st[e].attributes.is_hue_group);
    lights = lights.filter((e) => { const m = st[e].attributes.entity_id; return Array.isArray(m) ? !m.length || !m.every((x) => lights.includes(x)) : !st[e].attributes.is_hue_group || !alone.length; });
  }
  const temps = pick("sensor", ["temperature"]).filter((e) => !isNaN(parseFloat(st[e].state)));
  return {
    lights,
    temperature: room.temperature || first(temps) || first(pick("climate").filter((e) => st[e].attributes.current_temperature != null)),
    humidity: room.humidity || first(pick("sensor", ["humidity"])),
    motion: list(room.motion) || pick("binary_sensor", ["motion", "occupancy", "presence"]),
    media: list(room.media) || pick("media_player"),
  };
}

const colourOf = (a) => {
  if (Array.isArray(a.rgb_color)) return a.rgb_color;
  const t = (a.color_temp_kelvin || 2700) / 100;
  return [t <= 66 ? 255 : 329.7 * Math.pow(t - 60, -0.1332), t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * Math.pow(t - 60, -0.0755),
    t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04].map((v) => Math.max(0, Math.min(255, Math.round(v))));
};
// Warm white reads as warm light, not as orange paint; real colours stay as they are.
const warm = (c) => {
  const [r, g, b] = c, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (mx !== r || mx - mn < 40) return c;
  const hue = (60 * (g - b)) / (mx - mn);
  return hue < 18 || hue > 55 ? c : c.map((v, i) => Math.round(v + ([255, 226, 180][i] - v) * 0.4));
};
const linear = (c) => c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });

// How a room is lit: { on, n, glow: { a, c0, c1 } }: strength, main colour and a second one that comes in across the room.
export function lightOf(states, ids, dark) {
  let sum = 0, on = 0, n = 0;
  const groups = [];
  for (const e of ids) {
    const s = states(e);
    if (!s || s.state === "unavailable") continue;
    n++;
    if (s.state !== "on") continue;
    on++;
    const w = (s.attributes.brightness ?? 255) + 1, rgb = colourOf(s.attributes);
    sum += w;
    const g = groups.find((x) => Math.hypot(...x.rgb.map((v, i) => v - rgb[i])) < 100);
    if (g) { g.rgb = g.rgb.map((v, i) => (v * g.w + rgb[i] * w) / (g.w + w)); g.w += w; } else groups.push({ rgb: [...rgb], w });
  }
  if (!on) return { on, n, glow: null };
  groups.sort((a, b) => b.w - a.w);
  const [g0, g1] = groups, k = g1 ? (2 * g1.w) / (g0.w + g1.w) : 0, c0 = warm(g0.rgb), c1 = warm((g1 || g0).rgb).map((v, i) => c0[i] + (v - c0[i]) * Math.min(1, k));
  const level = Math.min(1, sum / (256 * Math.max(1, n * 0.6)));
  return { on, n, glow: { a: (0.3 + 0.6 * Math.sqrt(level)) * (dark ? 0.75 : 0.85), c0: linear(c0), c1: linear(c1) } };
}

export const tempOf = (s) => {
  if (!s) return null;
  const c = s.entity_id?.startsWith("climate."), v = parseFloat(c ? s.attributes.current_temperature : s.state);
  if (isNaN(v)) return null;
  const f = (s.attributes.unit_of_measurement || "").includes("F") || (c && v > 45);
  return { v, c: f ? (v - 32) / 1.8 : v };
};
const STOPS = [[15, [96, 150, 235]], [18, [150, 190, 245]], [20.5, [203, 216, 226]], [22.5, [226, 216, 204]], [25, [250, 178, 120]], [29, [232, 90, 70]]]; // Celsius
export const tempColour = (c) => {
  let i = 1; while (i < STOPS.length - 1 && c > STOPS[i][0]) i++;
  const [a, p] = STOPS[i - 1], [b, q] = STOPS[i], k = Math.max(0, Math.min(1, (c - a) / (b - a)));
  const rgb = p.map((v, j) => Math.round(v + (q[j] - v) * k));
  return { bg: `rgb(${rgb.join()})`, ink: 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2] > 140 ? "#1b1b1b" : "#fff" };
};

export const doorState = (st, d) => {
  const c = d.contact && st(d.contact), l = d.lock && st(d.lock), bad = (s) => !s || ["unavailable", "unknown"].includes(s.state);
  const open = c ? (d.contact.startsWith("cover.") ? ["open", "opening", "closing"].includes(c.state) : c.state === "on") : false;
  const unlocked = !!l && !bad(l) && (d.lock.startsWith("lock.") ? !["locked", "locking"].includes(l.state) : l.state === "on");
  const lockKnown = !!d.lock && !bad(l), known = !!(d.contact || d.lock) && (!d.contact || !bad(c)) && (!d.lock || lockKnown); // everything it has answers
  return { open, unlocked, known, lockKnown, sensed: !!(d.contact || d.lock) };
};

export const isTvOn = (s) => !!s && !["off", "standby", "unavailable", "unknown"].includes(s.state);
export const VACUUM_OUT = ["cleaning", "returning", "paused", "error"];
