// Weather round the house, from a weather entity: clouds soften the sun; rain, snow or fog are drawn outside, never in
// the rooms. Rain and snow lean with the wind. They move only while the card is on screen.
import * as THREE from "three";
import { inPoly } from "./geom.js";
import { mulberry } from "./util.js";

export const weather = {};
{
  const P = weather;
  const CLOUD = { sunny: 0, "clear-night": 0, windy: 0.1, partlycloudy: 0.35, "windy-variant": 0.45, cloudy: 0.85, fog: 0.8, rainy: 0.9, pouring: 1,
                  lightning: 0.9, "lightning-rainy": 1, hail: 1, snowy: 0.8, "snowy-rainy": 0.9, exceptional: 0.3 };
  const RAIN = { rainy: 0.55, pouring: 1, "lightning-rainy": 0.9, "snowy-rainy": 0.3, hail: 0.6 };
  const SNOW = { snowy: 1, "snowy-rainy": 0.5 };
  const TOP = 260, LOW = -166;

  P._wxNow = function () {
    const c = this._config, s = c.weather ? this._st(c.weather) : null;
    if (!s || CLOUD[s.state] === undefined) return { cloud: 0, rain: 0, snow: 0, fog: 0, key: "" };
    const a = s.attributes || {}, cover = parseFloat(a.cloud_coverage);
    const cloud = ["partlycloudy", "windy-variant"].includes(s.state) && !isNaN(cover) ? cover / 100 : CLOUD[s.state];
    const mph = (parseFloat(a.wind_speed) || 0) * ({ "km/h": 0.621, "m/s": 2.237, kn: 1.151 }[a.wind_speed_unit] || 1);
    const lean = Math.min(0.4, mph / 60), to = ((parseFloat(a.wind_bearing) || 0) + 180 - (c.north || 0)) * Math.PI / 180; // it blows FROM its bearing
    const w = { cloud, rain: RAIN[s.state] || 0, snow: SNOW[s.state] || 0, fog: s.state === "fog" ? 1 : 0, dx: Math.sin(to) * lean, dz: -Math.cos(to) * lean };
    w.key = w.rain || w.snow || w.fog ? [w.rain, w.snow, w.fog, w.dx.toFixed(1), w.dz.toFixed(1)].join() : "";
    return w;
  };

  const VS = `attribute vec4 seed; uniform float t; uniform float fall; uniform vec2 lean; uniform float len; uniform float snow; varying float a;
    void main() { float H = ${(TOP - LOW).toFixed(1)}; float y = H - mod(seed.x * H + t * fall * (0.8 + 0.4 * seed.y), H); vec3 p = position;
      p.y = ${LOW.toFixed(1)} + y + seed.z * len; p.xz += lean * (H - y - seed.z * len);
      p.x += snow * 14.0 * sin(t * 0.9 + seed.x * 40.0);
      a = seed.w * smoothstep(0.0, 40.0, y) * smoothstep(0.0, 90.0, H - y);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); gl_PointSize = snow * (2.2 + 2.4 * seed.y) * ${Math.min(2, window.devicePixelRatio || 1).toFixed(1)}; }`;
  const FS = `uniform vec3 c; uniform float o; uniform float snow; varying float a; void main() { float k = 1.0;
      if (snow > 0.5) k = 1.0 - smoothstep(0.25, 0.5, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(c, o * a * k);
      #include <colorspace_fragment>
    }`;

  P._wxUpdate = function () {
    const w = this._wxNow();
    if (w.key === (this._wxKey || "")) return;
    this._wxKey = w.key;
    for (const o of this._wxObjs || []) { o.parent?.remove(o); if (!o.isSprite) o.geometry.dispose(); o.material.dispose(); }
    this._wxObjs = [];
    if (this._wxTick) this._anim.delete(this._wxTick);
    if (!w.key) return;
    const rnd = mulberry(11), mats = [], puffs = [], dark = this._dark, M = 330;
    for (const fl of this._floors) {
      const [x0, y0, x1, y1] = fl.box, polys = fl.outline;
      const out = (x, y) => !polys.some((p) => inPoly(x, y, p)) && !this._floors.some((o) => o !== fl && x + fl.dx > o.box[0] + o.dx - 90 && x + fl.dx < o.box[2] + o.dx + 90); // nor in the floor beside it
      // a spot outdoors, and how solid it is (fading towards the edge of the drawn weather)
      const spot = () => { for (let i = 0; i < 40; i++) {
        const x = x0 - M + rnd() * (x1 - x0 + 2 * M), y = y0 - M + rnd() * (y1 - y0 + 2 * M);
        if (!out(x, y)) continue;
        const e = Math.min(x - x0 + M, x1 + M - x, y - y0 + M, y1 + M - y);
        return [x, y, Math.min(1, e / 160)]; } return null; };
      const drops = (n, snow) => {
        const pos = [], seed = [];
        for (let i = 0; i < n; i++) {
          const s = spot(); if (!s) continue;
          const a = rnd(), b = rnd();
          for (const end of snow ? [0] : [0, 1]) { pos.push(s[0], 0, s[1]); seed.push(a, b, end, s[2]); }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("seed", new THREE.Float32BufferAttribute(seed, 4));
        const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, uniforms: {
          t: { value: 0 }, fall: { value: snow ? 55 : 620 }, lean: { value: new THREE.Vector2(w.dx, w.dz) }, len: { value: snow ? 0 : 34 }, snow: { value: snow ? 1 : 0 },
          c: { value: new THREE.Color(snow ? (dark ? 0xffffff : 0x8fa6c4) : dark ? 0x9fc3ea : 0x5f86b5) }, o: { value: snow ? 0.9 : dark ? 0.5 : 0.55 } } });
        const o = snow ? new THREE.Points(g, m) : new THREE.LineSegments(g, m);
        o.frustumCulled = false; o.renderOrder = 7; fl.g.add(o); this._wxObjs.push(o); mats.push(m);
      };
      if (w.rain) drops(Math.round(260 + 520 * w.rain), false);
      if (w.snow) drops(Math.round(420 * w.snow), true);
      if (w.fog) for (let i = 0; i < 26; i++) {
        const s = spot(); if (!s) continue;
        const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._halo, color: dark ? 0x8b97a8 : 0xaab4c2, transparent: true, opacity: 0.2 * s[2] + 0.05, depthWrite: false }));
        o.scale.set(620, 300, 1); o.position.set(s[0], -70, s[1]); o.renderOrder = 7; fl.g.add(o); this._wxObjs.push(o); puffs.push({ o, x: s[0], p: rnd() * 6 });
      }
    }
    this._wxTick = { tick: (t) => { for (const m of mats) m.uniforms.t.value = (t / 1000) % 3600; for (const f of puffs) f.o.position.x = f.x + 70 * Math.sin(t / 9000 + f.p); } };
    this._wxTick.tick(1234);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) this._anim.add(this._wxTick);
  };
}
