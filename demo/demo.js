// The card on a pretend Home Assistant: a made-up house with lights, doors, TVs and two vacuums.
// ?dark ?edit ?empty ?stub ?weather=rainy ?hour=21 ?width=440
import "../dist/ha-vac-map.js";
import { FLOORS, drawMap } from "./house.mjs";

const q = new URLSearchParams(location.search), dark = q.has("dark");
document.body.classList.toggle("dark", dark);
if (q.has("hour")) { const t = Date.UTC(2026, 5, 10, +q.get("hour")) - Date.now(), now = Date.now.bind(Date); Date.now = () => now() + t; }

const png = (img) => { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; c.getContext("2d").putImageData(new ImageData(img.data, img.width, img.height), 0, 0); return c.toDataURL(); };
const states = {}, entities = {}, devices = {}, areas = {}, calls = [];
const add = (id, state, attributes = {}, area = null, more = {}) => { states[id] = { entity_id: id, state: String(state), attributes, last_updated: "x" }; entities[id] = { entity_id: id, area_id: area, ...more }; };
const LIGHT = { "Living room": [255, 190, 120], Kitchen: [255, 214, 170], Office: [120, 150, 255], Bedroom: [255, 170, 90], "Kids room": [190, 110, 255], Landing: [255, 200, 140], Bath: [120, 220, 255] };
const TEMP = { "Living room": 21.4, Kitchen: 22.1, Office: 20.2, Garage: 14.8, Bedroom: 19.2, "Kids room": 20.6, "Guest room": 18.1 };
FLOORS.forEach((f, i) => {
  for (const [, name] of f.rooms) {
    const id = name.toLowerCase().replace(/ /g, "_"); areas[id] = { area_id: id, name };
    add(`light.${id}`, LIGHT[name] ? "on" : "off", { friendly_name: `${name} Ceiling`, brightness: 210, rgb_color: LIGHT[name] || [255, 200, 140] }, id);
    add(`light.${id}_lamp`, LIGHT[name] ? "on" : "off", { friendly_name: `${name} Lamp`, brightness: 120, rgb_color: LIGHT[name] || [255, 200, 140] }, id);
    if (TEMP[name]) add(`sensor.${id}_temperature`, TEMP[name], { friendly_name: `${name} Temperature`, device_class: "temperature", unit_of_measurement: "°C" }, id);
    add(`binary_sensor.${id}_motion`, "off", { friendly_name: `${name} Motion`, device_class: "motion" }, id);
  }
  const map = `image.robot_${i}_map`, dev = `robot${i}`; devices[dev] = { id: dev };
  add(map, "2026-06-10T10:00:00", { friendly_name: `${f.name} vacuum ${f.name}`, entity_picture: png(drawMap(f, { robot: i ? null : [860, 560] })) }, null, { platform: "roborock", device_id: dev });
  add(`vacuum.robot_${i}`, i ? "docked" : "cleaning", { friendly_name: `${f.name} vacuum` }, null, { platform: "roborock", device_id: dev });
});
add("media_player.living_tv", "playing", { friendly_name: "Living room TV" }, "living_room"); add("lock.front", "locked", { friendly_name: "Front door" }); add("binary_sensor.front", "off", { friendly_name: "Front door", device_class: "door" });
add("cover.garage", "closed", { friendly_name: "Garage door" }); add("binary_sensor.garage_side", "off", { friendly_name: "Garage side door", device_class: "door" });
add("weather.home", q.get("weather") || "partlycloudy", { friendly_name: "Home", cloud_coverage: 20, wind_speed: 14, wind_bearing: 240, wind_speed_unit: "mph" });

const listeners = [];
const hass = { states, entities, devices, areas, config: { latitude: 51.48, longitude: 0 }, themes: { darkMode: dark }, hassUrl: (u) => (u.startsWith("data:") ? u.split("?state=")[0] : u),
  formatEntityState: (s) => `${s.state}${s.attributes.unit_of_measurement ? " " + s.attributes.unit_of_measurement : ""}`,
  callService: async (domain, service, data, target, _n, answer) => {
    calls.push([domain, service, data, target]);
    if (service === "get_maps") { const i = +target.entity_id.slice(-1); return answer ? { response: { [target.entity_id]: { maps: [{ flag: 0, name: FLOORS[i].name, rooms: Object.fromEntries(FLOORS[i].rooms.map((r) => [r[0], r[1]])) }] } } } : null; }
    for (const id of [].concat(data.entity_id || [])) set(id, service === "turn_on" ? "on" : "off");
    return null;
  } };
function set(id, state, attributes) { hassNow = { ...hassNow, states: { ...hassNow.states, [id]: { ...hassNow.states[id], state, attributes: { ...hassNow.states[id].attributes, ...attributes }, last_updated: String(Math.random()) } } }; for (const el of listeners) el.hass = hassNow; }
let hassNow = hass;

const AREA = { Hall: "hall", Landing: "landing" };
const floor = (i, more) => ({ name: FLOORS[i].name, map: `image.robot_${i}_map`, vacuum: `vacuum.robot_${i}`, size: null, dock: FLOORS[i].dock,
  rooms: FLOORS[i].rooms.map(([, name, x, y, w, h]) => ({ name, area: AREA[name] || name.toLowerCase().replace(/ /g, "_"), points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], ...(more.rooms?.[name] || {}) })), open: FLOORS[i].open.filter((s) => Math.hypot(s[2] - s[0], s[3] - s[1]) > 60), ...more, ...(more.rooms ? { rooms: undefined } : {}) });
const down = floor(0, { surface: "wood", boards: "x", doors: [{ name: "Front door", at: [780, 860, 880, 860], lock: "lock.front", contact: "binary_sensor.front" }, { name: "Garage door", at: [1000, 1030, 1300, 1030], contact: "cover.garage" }, { name: "Garage side door", at: [1360, 560, 1360, 650], contact: "binary_sensor.garage_side" }],
  tvs: [{ entity: "media_player.living_tv", at: [100, 260, 100, 420], side: [1, 0] }] });
down.rooms = FLOORS[0].rooms.map(([, name, x, y, w, h]) => ({ name, area: name.toLowerCase().replace(/ /g, "_"), points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], ...({ Kitchen: { surface: "tile" }, Bathroom: { surface: "tile" }, Garage: { kind: "garage" } }[name] || {}) }));
const up = floor(1, { surface: "carpet" });
up.rooms = FLOORS[1].rooms.map(([, name, x, y, w, h]) => ({ name, area: name.toLowerCase().replace(/ /g, "_"), points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], ...({ Bath: { surface: "tile" } }[name] || {}) }));
delete down.size; delete up.size;

const Card = customElements.get("vac-map-card");
const config = q.has("empty") ? { type: "custom:vac-map-card", floors: [] } : q.has("stub") ? { type: "custom:vac-map-card", ...Card.getStubConfig(hass) } : { type: "custom:vac-map-card", north: 0, weather: "weather.home", floors: [down, up] };
const el = document.createElement(q.has("edit") ? "vac-map-card-editor" : "vac-map-card"), at = document.getElementById("at");
if (q.has("width")) { at.style.width = q.get("width") + "px"; at.style.margin = "0 auto"; }
el.setConfig(config); at.appendChild(el); el.hass = hass; listeners.push(el);
el.addEventListener("config-changed", (e) => { window.demo.config = e.detail.config; el.setConfig(e.detail.config); });
el.addEventListener("hass-more-info", (e) => { window.demo.more = e.detail.entityId; });
// tests: change anything about the pretend Home Assistant, or its maps
const change = (more) => { hassNow = { ...hassNow, ...more }; for (const x of listeners) x.hass = hassNow; };
const map = (i, floor, opt) => set(`image.robot_${i}_map`, new Date().toISOString(), { entity_picture: png(drawMap(floor, opt)) });
window.demo = { el, set, calls, config, states: () => hassNow.states, hass: () => hassNow, change, map, FLOORS };
