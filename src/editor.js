// The setup screen: choose each floor's map, then name the rooms and mark openings, doors and TVs on a drawing of it.
import { boxOf, borders, cutLine, cutRooms, inPoly, labelAt, nearestWall, overlap, rectsOf, stretchOn, turnFloor, turner, wallsOf } from "./geom.js";
import { readConfig } from "./config.js";
import { readMap } from "./mapread.js";
import { loadPixels, mapUrl } from "./mapimage.js";
import { esc } from "./util.js";

const FLOORS = { wood: "Wood", carpet: "Carpet", tile: "Tile", stone: "Stone", concrete: "Concrete" };
const KINDS = { room: "Room", garage: "Garage", stairs: "Stairs", open: "Open to the floor below" };
const MODES = [["rooms", "Rooms", "Tap a room to name it and pick its area."], ["open", "Openings", "Tap a wall between two rooms to open it there. Tap an opening to close it."],
  ["doors", "Doors", "Tap a wall to put a door there. Tap a door to change it."], ["tvs", "TVs", "Tap the wall a TV hangs on, from inside its room."],
  ["draw", "Draw", "Drag a box to add a room (stairs, a closet the vacuum never sees), or to split one."], ["erase", "Erase", "Drag a box over what isn't part of your home, like a view through a window."]];
const CSS = `
  :host { display: block; color: var(--primary-text-color); }
  * { box-sizing: border-box; }
  .e { display: grid; gap: 12px; }
  .tabs, .modes { display: flex; flex-wrap: wrap; gap: 6px; }
  .tabs button, .modes button, .btn { font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; border: 1px solid var(--divider-color, #8885); background: none; color: inherit; border-radius: 999px; padding: 7px 14px; }
  .tabs button.on, .modes button.on, .btn.main { background: var(--primary-color); color: var(--text-primary-color, #fff); border-color: transparent; }
  .btn.bad { color: var(--error-color, #db4437); }
  label { display: grid; gap: 4px; font-size: 12px; color: var(--secondary-text-color); }
  input, select { font: inherit; font-size: 14px; width: 100%; padding: 9px 10px; border-radius: 8px; border: 1px solid var(--divider-color, #8885); background: var(--secondary-background-color, transparent); color: var(--primary-text-color); }
  .g { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; align-items: end; }
  .hint { font-size: 13px; color: var(--secondary-text-color); margin: 0; }
  .err { font-size: 13px; color: var(--error-color, #db4437); margin: 0; }
  .box { border: 1px solid var(--divider-color, #8885); border-radius: 12px; padding: 12px; display: grid; gap: 10px; }
  svg { width: 100%; max-height: 420px; display: block; touch-action: pan-y; user-select: none; -webkit-user-select: none; border-radius: 12px; background: color-mix(in srgb, var(--primary-text-color) 5%, transparent); }
  svg.drag { touch-action: none; }
  .rm { fill: color-mix(in srgb, var(--primary-color) 14%, var(--card-background-color, #fff)); cursor: pointer; }
  .rm.no { fill: color-mix(in srgb, var(--warning-color, #f4b400) 22%, var(--card-background-color, #fff)); }
  .rm.on { fill: color-mix(in srgb, var(--primary-color) 45%, var(--card-background-color, #fff)); }
  .wl { fill: var(--primary-text-color); fill-rule: evenodd; pointer-events: none; }
  .op { stroke: var(--primary-color); stroke-width: 10; stroke-dasharray: 14 12; pointer-events: none; }
  .dr { stroke: #a9683c; stroke-width: 20; pointer-events: none; } .tv { stroke: #4aa8ff; stroke-width: 16; pointer-events: none; }
  .dr.on, .tv.on { stroke: var(--error-color, #db4437); }
  .sel { fill: color-mix(in srgb, var(--primary-color) 30%, transparent); stroke: var(--primary-color); stroke-width: 6; }
  text { fill: var(--primary-text-color); text-anchor: middle; dominant-baseline: middle; pointer-events: none; font-weight: 600; }
  details summary { cursor: pointer; font-size: 14px; font-weight: 500; }
  details[open] summary { margin-bottom: 10px; }
`;
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "");

class VacMapEditor extends HTMLElement {
  setConfig(config) {
    if (this._sent && JSON.stringify(config) === this._sent) return; // our own change coming back
    this._sent = null;
    this._c = readConfig(config);
    this._f = Math.min(this._f || 0, Math.max(0, this._c.floors.length - 1));
    this._draw();
  }
  set hass(h) { const first = !this._hass; this._hass = h; if (first) this._draw(); }

  get floor() { return this._c.floors[this._f]; }
  _save(draw = true) {
    this._sent = JSON.stringify(this._c);
    this.dispatchEvent(new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config: JSON.parse(this._sent) } }));
    if (draw) this._draw();
  }

  // ---- reading a map ----
  _maps() {
    const all = Object.keys(this._hass.states).filter((e) => e.startsWith("image.")), rob = all.filter((e) => this._hass.entities?.[e]?.platform === "roborock");
    return rob.length ? rob : all;
  }
  _robMaps() { return Object.keys(this._hass.states).filter((e) => e.startsWith("image.") && this._hass.entities?.[e]?.platform === "roborock"); }
  async _read(again) {
    const f = this.floor, map = f.map, run = (this._run = (this._run || 0) + 1);
    const stale = () => run !== this._run || !this._c.floors.includes(f) || f.map !== map; // another map was picked, or the floor is gone
    this._busy = true; this._err = ""; this._draw();
    await new Promise((r) => setTimeout(r, 40)); // let "Reading the map" show first
    if (stale()) return;
    try {
      const url = mapUrl(this._hass, map);
      if (!url) throw new Error("This map has no picture right now. Is the vacuum online?");
      const m = readMap(await loadPixels(url));
      if (!m.rooms.length) throw new Error("No rooms were found on this picture. Vac Map reads the maps of Home Assistant's Roborock integration.");
      const dev = this._hass.entities?.[map]?.device_id, vac = dev && Object.keys(this._hass.entities).find((e) => e.startsWith("vacuum.") && this._hass.entities[e].device_id === dev);
      const names = vac ? await this._names(vac, map) : {};
      if (stale()) return;
      const areas = Object.values(this._hass.areas || {}), appName = (r) => { const n = r.ids.filter((i) => names[i]); return n.length === 1 ? names[n[0]] : ""; }; // two rooms can share a colour: then nobody knows which is which
      const areaOf = (name) => areas.find((a) => [a.name, ...(a.aliases || [])].some((n) => norm(n) && norm(n) === norm(name)))?.area_id;
      const fresh = (r) => { const name = appName(r), area = areaOf(name); return { name, ...(area ? { area } : {}), ...(name ? { app: name } : {}), points: r.points }; };
      if (!again) f.rooms = m.rooms.map(fresh);
      else {
        // the picture is cut to the map, which can grow: the dock shows how far everything moved
        const grew = f.size && (f.size[0] !== m.size[0] || f.size[1] !== m.size[1]), d = grew && f.dock && m.dock ? [m.dock[0] - f.dock[0], m.dock[1] - f.dock[1]].map((v) => Math.round(v / 5) * 5) : [0, 0];
        const pt = ([x, y]) => [x + d[0], y + d[1]], seg = ([a, b, c, e]) => [a + d[0], b + d[1], c + d[0], e + d[1]];
        const old = (f.rooms || []).map((r) => ({ ...r, points: r.points.map(pt) })), used = new Set();
        // set up before 0.1.3, which didn't note what was drawn: a room that none on the map covers best was drawn by hand
        if (f.rooms?.length && !old.some((o) => o.app || o.drawn)) {
          const most = m.rooms.map((r) => old.map((o) => ({ o, on: overlap(r.points, o.points) })).sort((a, b) => b.on - a.on)[0]).filter((x) => x?.on > 0).map((x) => x.o);
          for (const o of old) if (!most.includes(o)) o.drawn = true;
        }
        const drawn = old.filter((o) => o.drawn);
        // what was erased or drawn by hand stays so
        f.erased = (f.erased || []).map(seg);
        let rooms = m.rooms.map(fresh);
        for (const r of f.erased) rooms = cutRooms(rooms, r);
        for (const o of drawn) for (const r of rectsOf(o.points)) rooms = cutRooms(rooms, r, true);
        // each room takes over the setup of the one it was: the same name in the app first, then the one it covers most
        const best = rooms.flatMap((r, i) => old.filter((o) => !o.drawn).map((o) => ({ i, o, same: !!r.app && r.app === o.app, on: overlap(r.points, o.points) })))
          .filter((p) => p.same || (p.on > 0 && (!p.o.app || !rooms[p.i].app))).sort((p, q) => q.same - p.same || q.on - p.on), took = new Map();
        for (const p of best) if (!took.has(p.i) && !used.has(p.o)) { took.set(p.i, p.o); used.add(p.o); }
        const news = rooms.filter((r, i) => !took.has(i));
        rooms = rooms.map((r, i) => (took.has(i) ? { ...took.get(i), ...(r.app ? { app: r.app } : {}), points: r.points } : r)); rooms.push(...drawn);
        // openings as they were set, and the map's own ones only beside a room that is new
        const kept = (f.open || []).map(seg);
        f.open = [...kept, ...m.open.filter((s) => news.some((r) => borders([r]).some((b) => !cutLine(s, [[b.x0, b.y0, b.x1, b.y1]]).length)) && !kept.some((k) => cutLine(s, [k]).length !== 1 || !same(cutLine(s, [k])[0], s)))];
        f.doors = (f.doors || []).map((x) => ({ ...x, at: seg(x.at) })); f.tvs = (f.tvs || []).map((x) => ({ ...x, at: seg(x.at) }));
        f.rooms = rooms; this._onWalls(f); this._tidy(f);
      }
      if (!again) f.open = m.open;
      f.size = m.size; if (m.dock) f.dock = m.dock; else delete f.dock;
      if (vac) f.vacuum = vac;
      if (!again) { f.doors = []; f.tvs = []; delete f.erased; }
      this._mode = "rooms"; this._pick = null;
    } catch (e) { if (stale()) return; this._err = e.message || String(e); }
    this._busy = false; this._save();
  }
  // The rooms' names from the Roborock app: the integration's get_maps action. Without them the rooms are simply unnamed.
  async _names(vac, map) {
    try {
      const late = new Promise((_, no) => setTimeout(no, 8000)), r = await Promise.race([this._hass.callService("roborock", "get_maps", {}, { entity_id: vac }, false, true), late]), maps = r?.response?.[vac]?.maps || [];
      const pic = norm(this._hass.states[map]?.attributes.friendly_name), hit = maps.find((m) => norm(m.name) && pic.endsWith(norm(m.name))) || (maps.length === 1 ? maps[0] : null);
      return hit?.rooms || {};
    } catch (_) { return {}; }
  }

  // ---- drawing ----
  _draw() {
    if (!this._hass || !this._c) return;
    if (!this.shadowRoot) { this.attachShadow({ mode: "open" }); this.shadowRoot.addEventListener("change", (e) => this._change(e)); this.shadowRoot.addEventListener("click", (e) => this._click(e)); }
    const c = this._c, f = this.floor, opt = (list, v, none) => (none != null ? `<option value="">${esc(none)}</option>` : "") + list.map(([k, n]) => `<option value="${esc(k)}"${k === v ? " selected" : ""}>${esc(n)}</option>`).join("");
    const nm = (e) => this._hass.states[e]?.attributes.friendly_name || e, ents = (doms, cls) => Object.keys(this._hass.states).filter((e) => doms.includes(e.split(".")[0]) && (!cls || e.split(".")[0] !== "binary_sensor" || cls.includes(this._hass.states[e].attributes.device_class))).map((e) => [e, `${nm(e)}`]).sort((a, b) => a[1].localeCompare(b[1]));
    const maps = this._maps().map((e) => [e, nm(e)]); this._opt = opt; this._ents = ents;
    const details = this.shadowRoot.querySelector("details")?.open;
    let h = `<style>${CSS}</style><div class="e"><div class="tabs">${c.floors.map((x, i) => `<button data-floor="${i}" class="${i === this._f ? "on" : ""}">${esc(x.name || `Floor ${i + 1}`)}</button>`).join("")}<button data-act="add">+ Add a floor</button></div>`;
    if (!f) h += `<p class="hint">Add a floor to start: the lowest one first.</p>`;
    else {
      h += `<div class="g"><label>Name<input data-f="name" value="${esc(f.name || "")}" placeholder="Downstairs"></label>
        <label>Map<select data-f="map">${opt(maps, f.map, "None (draw the rooms)")}</select></label><label>Floor<select data-f="surface">${opt(Object.entries(FLOORS), f.surface || "wood")}</select></label>
        <label>Turn this floor<select data-f="rotate">${opt([["0", "As on the map"], ["90", "A quarter right"], ["180", "Half way round"], ["270", "A quarter left"]], String(f.rotate ?? c.rotate ?? 0))}</select></label></div>`;
      if (!maps.length) h += `<p class="hint">No map pictures found. Vac Map uses the map of Home Assistant's Roborock integration (an <b>image</b> entity). You can also draw the rooms yourself.</p>`;
      if (f.map) h += `<div><button class="btn ${f.rooms?.length ? "" : "main"}" data-act="${f.rooms?.length ? "again" : "read"}"${this._busy ? " disabled" : ""}>${this._busy ? "Reading the map…" : f.rooms?.length ? "Read the map again" : "Read the map"}</button></div>`;
      if (this._err) h += `<p class="err" role="alert">${esc(this._err)}</p>`;
      const mode = (this._mode ||= "rooms");
      if (f.rooms?.length || !f.map) h += `<div class="modes">${MODES.map(([k, n]) => `<button data-mode="${k}" class="${k === mode ? "on" : ""}">${n}</button>`).join("")}</div><p class="hint">${MODES.find((m) => m[0] === mode)[2]}</p>${this._svg(f)}${this._form(f)}`;
      h += `<div><button class="btn bad" data-act="${this._sure ? "gone" : "sure"}">${this._sure ? "Yes, delete this floor" : "Delete this floor"}</button></div>`;
    }
    h += `<details class="box"${details ? " open" : ""}><summary>Direction and weather</summary><div class="g"><label>The top of the plan faces<select data-c="north">${opt([["0", "North"], ["45", "North-east"], ["90", "East"], ["135", "South-east"], ["180", "South"], ["225", "South-west"], ["270", "West"], ["315", "North-west"], ...(c.north != null && c.north % 45 ? [[String(c.north), `${c.north}°`]] : [])], c.north == null ? "" : String(c.north), "I don't know")}</select></label>
      <label>Weather<select data-c="weather">${opt(ents(["weather"]), c.weather, "None")}</select></label><label>Ground around the house<select data-c="ground">${opt([["on", "Lawn"], ["off", "None"]], c.ground === false ? "off" : "on")}</select></label></div></details></div>`;
    this.shadowRoot.innerHTML = h;
    const svg = this.shadowRoot.querySelector("svg"); if (svg) this._touch(svg);
    if (f?.map && !f.rooms && !this._busy && !this._err && mapUrl(this._hass, f.map)) this._read(false); // a new card: read its map straight away
  }

  // The drawing and the tabs only: the fields stay, so what is being typed or pressed is never taken away.
  _refresh() {
    const old = this.shadowRoot.querySelector("svg"), f = this.floor;
    if (old && f) { const t = document.createElement("template"); t.innerHTML = this._svg(f); const n = t.content.firstChild; old.setAttribute("viewBox", n.getAttribute("viewBox")); old.replaceChildren(...n.childNodes); }
    this.shadowRoot.querySelectorAll(".tabs [data-floor]").forEach((b, i) => { b.textContent = this._c.floors[i]?.name || `Floor ${i + 1}`; });
  }

  _svg(f) {
    const t = turnFloor({ ...f, rooms: f.rooms || [] }, f.rotate ?? this._c.rotate), mode = this._mode, d = (rs) => rs.map((r) => "M" + r.map((p) => p.join()).join("L") + "Z").join("");
    const b = t.rooms.length ? boxOf(t.rooms.flatMap((r) => r.points)) : [0, 0, 1000, 800], m = 120, sz = Math.max(b[2] - b[0], b[3] - b[1]) / 26, line = (s, cls) => `<line x1="${s[0]}" y1="${s[1]}" x2="${s[2]}" y2="${s[3]}" class="${cls}"/>`;
    const w = wallsOf(t), p = this._pick;
    return `<svg class="${["draw", "erase"].includes(mode) ? "drag" : ""}" viewBox="${b[0] - m} ${b[1] - m} ${b[2] - b[0] + 2 * m} ${b[3] - b[1] + 2 * m}" role="img" aria-label="The plan of this floor">` +
      t.rooms.map((r, i) => `<path d="${d([r.points])}" data-room="${esc(r.name || i)}" class="rm${mode === "rooms" && p === i ? " on" : ""}${r.area || r.kind === "stairs" || r.kind === "open" ? "" : " no"}"/>`).join("") +
      `<path class="wl" d="${w.walls.map(d).join("")}"/>` + (t.open || []).map((s) => line(s, "op")).join("") + (t.doors || []).map((x, i) => line(x.at, "dr" + (mode === "doors" && p === i ? " on" : ""))).join("") +
      (t.tvs || []).map((x, i) => line(x.at.map((v, k) => v + (x.side?.[k % 2] || 0) * 14), "tv" + (mode === "tvs" && p === i ? " on" : ""))).join("") +
      t.rooms.map((r) => { const l = labelAt(r.points), n = r.name || (r.kind === "stairs" ? "Stairs" : r.kind === "open" ? "Open" : "?"); return `<text x="${l.x}" y="${l.y}" font-size="${Math.min(sz, Math.max(sz * 0.5, (l.w * 1.6) / n.length))}">${esc(n)}</text>`; }).join("") + `<rect class="sel" visibility="hidden"/></svg>`;
  }

  _form(f) {
    const p = this._pick, o = this._opt, del = `<div><button class="btn bad" data-act="delete">Remove</button></div>`;
    if (p == null) return "";
    if (this._mode === "rooms" && f.rooms?.[p]) {
      const r = f.rooms[p], areas = Object.values(this._hass.areas || {}).map((a) => [a.area_id, a.name]).sort((a, b) => a[1].localeCompare(b[1])), k = r.kind || "room";
      return `<div class="box"><div class="g"><label>Name<input data-i="name" value="${esc(r.name || "")}"></label><label>Area in Home Assistant<select data-i="area">${o(areas, r.area, "None")}</select></label>
        <label>Kind<select data-i="kind">${o(Object.entries(KINDS), k)}</select></label>${k === "stairs" ? `<label>Climbs towards<select data-i="up">${o([["left", "Left"], ["right", "Right"], ["top", "Top"], ["bottom", "Bottom"]], r.up, "Automatic")}</select></label>` : ""}
        ${k === "open" ? "" : `<label>Floor<select data-i="surface">${o(Object.entries(FLOORS), r.surface, "Same as the floor")}</select></label>`}</div><p class="hint">Its lights, temperature, motion and music come from the area.</p>${del}</div>`;
    }
    if (this._mode === "doors" && f.doors?.[p]) {
      const d = f.doors[p], w = Math.round(Math.hypot(d.at[2] - d.at[0], d.at[3] - d.at[1]));
      return `<div class="box"><div class="g"><label>Name<input data-i="name" value="${esc(d.name || "")}" placeholder="Front door"></label><label>Width (cm)<input data-i="width" type="number" min="50" max="800" step="5" value="${w}"></label>
        <label>Open/closed sensor<select data-i="contact">${o(this._ents(["binary_sensor", "cover"], ["door", "garage_door", "window", "opening"]), d.contact, "None")}</select></label><label>Lock<select data-i="lock">${o(this._ents(["lock"]), d.lock, "None")}</select></label></div>
        <p class="hint">Wider than 190 cm becomes a garage door.</p>${del}</div>`;
    }
    if (this._mode === "tvs" && f.tvs?.[p]) {
      const t = f.tvs[p], w = Math.round(Math.hypot(t.at[2] - t.at[0], t.at[3] - t.at[1]));
      return `<div class="box"><div class="g"><label>TV<select data-i="entity">${o(this._ents(["media_player"]), t.entity, "Pick a media player")}</select></label><label>Width (cm)<input data-i="width" type="number" min="40" max="400" step="5" value="${w}"></label></div>${del}</div>`;
    }
    return "";
  }

  // ---- changes ----
  _change(e) {
    const d = e.target.dataset, v = e.target.value, f = this.floor, set = (o, k) => { if (v === "" || (k === "kind" && v === "room")) delete o[k]; else o[k] = v; };
    if (d.f === "map") { const was = f.map; set(f, "map"); if (f.map !== was) { this._run = (this._run || 0) + 1; this._busy = false; for (const k of ["rooms", "open", "doors", "tvs", "dock", "size", "vacuum"]) delete f[k]; this._pick = null; this._err = ""; if (f.map) return this._read(false); f.rooms = []; } return this._save(); }
    if (d.f === "rotate") { if (+v || this._c.rotate) f.rotate = +v; else delete f.rotate; return this._change2(); }
    if (d.f) { set(f, d.f); return this._change2(); }
    if (d.c === "north") { if (v === "") delete this._c.north; else this._c.north = +v; }
    else if (d.c === "ground") { if (v === "off") this._c.ground = false; else delete this._c.ground; } else if (d.c) set(this._c, d.c);
    else if (d.i) {
      const it = (this._mode === "rooms" ? f.rooms : this._mode === "doors" ? f.doors : f.tvs)[this._pick];
      if (d.i === "width") {
        const [a, b, c2, d2] = it.at, flat = b === d2, w = Math.max(40, Math.min(800, +v || 90)), x = (a + c2) / 2, y = (b + d2) / 2, on = nearestWall(f.rooms, x, y, 5, (b) => (b.y0 === b.y1) === flat);
        it.at = on ? stretchOn({ ...on, x, y }, w) : flat ? [x - w / 2, b, x + w / 2, b] : [a, y - w / 2, a, y + w / 2];
      } else set(it, d.i);
      if (d.i === "area" && v && !it.name) { it.name = this._hass.areas[v]?.name || ""; const n = this.shadowRoot.querySelector("[data-i=name]"); if (n) n.value = it.name; }
      if (d.i === "kind") return this._save(); // other fields belong to it
    }
    this._change2();
  }
  _change2() { this._save(false); this._refresh(); }

  _click(e) {
    const b = e.target.closest("button"); if (!b) return;
    const d = b.dataset, f = this.floor, was = this._sure; this._sure = false;
    if (this._busy && !d.floor) return;
    if (d.floor) { this._f = +d.floor; this._pick = null; this._err = ""; return this._draw(); }
    if (d.mode) { this._mode = d.mode; this._pick = null; return this._draw(); }
    if (d.act === "add") {
      const used = this._c.floors.map((x) => x.map), map = this._robMaps().find((m) => !used.includes(m));
      this._c.floors.push({ name: ["Downstairs", "Upstairs", "Top floor"][this._c.floors.length] || `Floor ${this._c.floors.length + 1}`, ...(map ? { map } : { rooms: [] }) });
      this._f = this._c.floors.length - 1; this._pick = null; this._err = "";
      return map ? this._read(false) : this._save();
    }
    if (d.act === "read" || d.act === "again") return this._read(d.act === "again");
    if (d.act === "sure") { this._sure = true; return this._draw(); }
    if (d.act === "gone" && was) { this._c.floors.splice(this._f, 1); this._f = Math.max(0, this._f - 1); this._pick = null; return this._save(); }
    if (d.act === "delete") { (this._mode === "rooms" ? f.rooms : this._mode === "doors" ? f.doors : f.tvs).splice(this._pick, 1); this._pick = null; this._tidy(f); return this._save(); }
  }
  // After a room's shape changed: openings, doors and TVs that are no longer on a wall go.
  _tidy(f) {
    const bs = borders(f.rooms || []), on = (s, inner) => bs.some((b) => (!inner || (b.a >= 0 && b.b >= 0)) && !cutLine(s, [[b.x0, b.y0, b.x1, b.y1]]).some((q) => Math.hypot(q[2] - q[0], q[3] - q[1]) > Math.hypot(s[2] - s[0], s[3] - s[1]) * 0.7));
    f.open = (f.open || []).filter((s) => on(s, true)); f.doors = (f.doors || []).filter((d) => on(d.at)); f.tvs = (f.tvs || []).filter((t) => on(t.at));
  }

  // After the map was read again a wall may lie a few cm further: doors, TVs and openings go along.
  _onWalls(f) {
    const put = (s, inner) => { const w = nearestWall(f.rooms, (s[0] + s[2]) / 2, (s[1] + s[3]) / 2, 30, (b) => (b.x0 === b.x1) === (s[0] === s[2]) && (!inner || (b.a >= 0 && b.b >= 0))); return w ? stretchOn(w, Math.abs(s[2] - s[0]) + Math.abs(s[3] - s[1])) : s; };
    f.open = f.open.map((s) => put(s, true)); f.doors = f.doors.map((d) => ({ ...d, at: put(d.at) })); f.tvs = f.tvs.map((t) => ({ ...t, at: put(t.at) }));
  }

  _touch(svg) {
    const back = (p) => turner(360 - (this.floor.rotate ?? this._c.rotate ?? 0))(p), at = (e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; }, sel = svg.querySelector(".sel");
    let from = null, start = null;
    const box = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
    svg.addEventListener("pointerdown", (e) => { if (this._busy) return; from = at(e); start = [e.clientX, e.clientY]; if (["draw", "erase"].includes(this._mode)) { svg.setPointerCapture(e.pointerId); e.preventDefault(); } });
    svg.addEventListener("pointermove", (e) => {
      if (!from || !["draw", "erase"].includes(this._mode)) return;
      const [x0, y0, x1, y1] = box(from, at(e)); for (const [k, v] of [["x", x0], ["y", y0], ["width", x1 - x0], ["height", y1 - y0], ["visibility", "visible"]]) sel.setAttribute(k, v);
    });
    svg.addEventListener("pointercancel", () => { from = null; sel.setAttribute("visibility", "hidden"); });
    svg.addEventListener("pointerup", (e) => {
      if (!from) return;
      const a = from, b = at(e); from = null;
      if (["draw", "erase"].includes(this._mode)) return this._box(box(back(a), back(b)));
      if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 10) this._tap(...back(b)); // else a swipe
    });
  }
  _box(r) {
    const f = this.floor, snap = this._snap(f.rooms || []); r = [snap(r[0], 0), snap(r[1], 1), snap(r[2], 0), snap(r[3], 1)];
    if (r[2] - r[0] < 40 || r[3] - r[1] < 40) return this._draw();
    f.rooms = cutRooms(f.rooms || [], r, this._mode === "draw");
    if (this._mode === "erase" && f.map) (f.erased ||= []).push(r);
    if (this._mode === "draw") { f.rooms.push({ name: "", drawn: true, points: [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]] }); this._mode = "rooms"; this._pick = f.rooms.length - 1; }
    this._tidy(f); this._save();
  }
  // A drawn box takes the lines of the walls it comes close to, else whole 5 cm.
  _snap(rooms) { const l = [0, 1].map((k) => rooms.flatMap((r) => r.points.map((p) => p[k]))); return (v, k) => { const n = l[k].reduce((b, x) => (Math.abs(x - v) < Math.abs(b - v) ? x : b), Infinity); return Math.abs(n - v) <= 25 ? n : Math.round(v / 5) * 5; }; }

  _tap(x, y) {
    const f = this.floor, rooms = f.rooms || [], near = (list) => list.findIndex((s) => { const w = Math.hypot(s[2] - s[0], s[3] - s[1]) / 2; return Math.abs(x - (s[0] + s[2]) / 2) <= (s[0] === s[2] ? 35 : w) && Math.abs(y - (s[1] + s[3]) / 2) <= (s[1] === s[3] ? 35 : w); });
    if (this._mode === "rooms") { let k = -1; rooms.forEach((r, i) => { if (inPoly(x, y, r.points)) k = i; }); this._pick = k < 0 ? null : k; return this._draw(); }
    if (this._mode === "open") {
      const k = near(f.open || []);
      if (k >= 0) { f.open.splice(k, 1); return this._save(); }
      const w = nearestWall(rooms, x, y, 60, (b) => b.a >= 0 && b.b >= 0);
      if (w) { const L = Math.abs(w.b.x1 - w.b.x0) + Math.abs(w.b.y1 - w.b.y0), s = stretchOn(w, L <= 160 ? L : 90); if (!(f.open || []).some((o) => same(o, s))) (f.open ||= []).push(s); return this._save(); }
      return;
    }
    const list = this._mode === "doors" ? (f.doors ||= []) : (f.tvs ||= []), k = near(list.map((d) => d.at));
    if (k >= 0) { this._pick = k; return this._draw(); }
    const w = nearestWall(rooms, x, y, 70);
    if (!w) { this._pick = null; return this._draw(); }
    if (this._mode === "doors") list.push({ name: "", at: stretchOn(w, 95) });
    else { // the side of the wall it was touched from, or the only side with a room
      const n = w.flat ? [0, y >= w.y ? 1 : -1] : [x >= w.x ? 1 : -1, 0], inside = rooms.some((r) => inPoly(w.x + n[0] * 20, w.y + n[1] * 20, r.points));
      list.push({ at: stretchOn(w, 130), side: inside ? n : [-n[0], -n[1]] });
    }
    this._pick = list.length - 1; this._save();
  }
}
if (!customElements.get("vac-map-card-editor")) customElements.define("vac-map-card-editor", VacMapEditor);
