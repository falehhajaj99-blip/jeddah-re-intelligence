import { hash } from './geo.js';
import { streetAr } from './names.js';

const RANK = { motorway: 5, trunk: 5, primary: 4, secondary: 3, tertiary: 2 };
const same = (a, b) => a === b || a.startsWith(b + ' ') || b.startsWith(a + ' ');
/** Names of the real streets (OpenStreetMap): which one the falcon is over, and a few written on the main and commercial roads in view.
    trade(lng, lat) tells whether a spot lies on a commercial axis of the city's building rules. */
export function createWays({ tags, ar, phone, roofAt, toLngLat }) {
  const tiles = new Map(), v = [0, 0, 0]; let trade = null, over = null, shown = [];
  /** the named lines of one map tile */
  function add(k, layer, x0, z0, s) {
    const L = []; for (let i = 0; i < layer.length; i++) {
      const f = layer.feature(i), q = f.properties, raw = q['name:ar'] || q.name, a = streetAr(raw), e = q['name:en'] || q['name:latin'] || raw; if (f.type !== 2 || !a || /^[A-Z0-9]{1,3}([-\s]?[A-Z0-9]{1,3})?$/.test(a) || q.class === 'path' || q.class === 'rail') continue; // bare codes of streets not named yet
      for (const g of f.loadGeometry()) { const p = g.map((c) => [x0 + c.x / layer.extent * s, z0 + c.y / layer.extent * s]); if (p.length > 1) L.push({ ar: a, en: e, rank: RANK[q.class] ?? 1, p, trade: null, at: null }); }
    }
    tiles.set(k, L);
  }
  /** points every 90 m along a line, with its direction there */
  const points = (l) => { if (l.at) return l.at; l.at = []; let left = 20; for (let i = 1; i < l.p.length; i++) { const a = l.p[i - 1], b = l.p[i], n = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!n) continue; const dx = (b[0] - a[0]) / n, dz = (b[1] - a[1]) / n; for (; left < n; left += 90) l.at.push([a[0] + dx * left, a[1] + dz * left, dx, dz]); left -= n; } return l.at; };
  const sells = (l) => { if (l.trade == null && trade) { const P = points(l), m = P[P.length >> 1] ?? l.p[0]; l.trade = trade(...toLngLat(m[0], m[1])); } return !!l.trade; };
  const away = (l, x, z) => { let m = 1e9; for (let i = 1; i < l.p.length; i++) { const a = l.p[i - 1], b = l.p[i], dx = b[0] - a[0], dz = b[1] - a[1], n = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / n)), d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); if (d < m) m = d; } return m; };
  const big = (l) => l.rank >= 3 || sells(l);
  /** the street below. In flight side streets pass too quickly to read, so only the larger ones are told; standing still, any */
  function under(x, z, still) {
    let on = null, near = null; for (const L of tiles.values()) for (const l of L) { const d = away(l, x, z), w = d - (over && over === l.ar ? 14 : 0) - l.rank * 3; if ((still || l.rank > 1 || sells(l)) && d < (l.rank > 3 ? 48 : 34) && (!on || w < on.w)) on = { l, d, w }; if (big(l) && d < 900 && (!near || d - l.rank * 25 < near.w)) near = { l, d, w: d - l.rank * 25 }; }
    over = on?.l.ar ?? null; const out = (o) => o && { name: ar ? o.l.ar : o.l.en, m: Math.round(o.d / 10) * 10, trade: sells(o.l), main: o.l.rank >= 3 }; if (near && on && same(near.l.ar, on.l.ar)) near = null;
    return { on: out(on), near: on && big(on.l) ? null : out(near) };
  }
  // the written names: each stays with one spot on its road until that spot leaves the view
  const slots = Array.from({ length: phone ? 3 : 5 }, () => { const el = document.createElement('span'); el.className = 'fway'; tags.appendChild(el); return { el, w: null, on: false, off: 0 }; });
  /** is the road itself seen there, or do houses stand in between? */
  const clear = (c, x, z) => { for (let i = 1; i < 9; i++) { const t = i / 10; if (roofAt(c.x + (x - c.x) * t, c.z + (z - c.z) * t) > c.y * (1 - t) + 1) return false; } return true; };
  /** the part of the picture where a name may stand: not at the edges, not on the falcon */
  const free = (p) => Math.abs(p[0]) < 0.84 && p[1] < 0.42 && p[1] > -0.44 && !(Math.abs(p[0]) < (phone ? 0.84 : 0.46) && p[1] < 0.02 && p[1] > -0.42);
  function scan(pos, project, cam, stay) {
    const best = new Map(), far = phone ? 800 : 1000;
    for (const L of tiles.values()) for (const l of L) {
      if (!big(l) && l.rank < 2) continue; const reach = l.rank > 3 ? far : far * 0.62, few = big(l) ? 0 : -400; // a middling street only where no larger one is in view
      for (const q of points(l)) {
        const dx = q[0] - pos.x, dz = q[1] - pos.z, d = Math.hypot(dx, dz); if (d < 110 || d > reach || !project(q[0], 1, q[1], v) || !free(v)) continue;
        const old = shown.some((w) => w.q === q), c = few + l.rank * 90 + (sells(l) ? 120 : 0) - Math.abs(d - 380) * 0.5 - Math.abs(v[0]) * 60 + (old ? 260 : 0) + hash(q[0], q[1]) * 20; if (!best.has(l.ar)) best.set(l.ar, []); best.get(l.ar).push({ c, q, l });
      }
    }
    if (stay) { shown = []; return; } const out = [], names = [...best.values()]; for (const n of names) n.sort((a, b) => b.c - a.c); names.sort((a, b) => b[0].c - a[0].c);
    for (const n of names) { if (out.length >= slots.length + 2) break; if (out.some((o) => same(o.l.ar, n[0].l.ar)) || (!big(n[0].l) && out.length > 1)) continue; const b = n.slice(0, 7).find((o) => clear(cam, o.q[0], o.q[1])); if (b) out.push(b); } shown = out;
  }
  /** put the names on the picture; used holds what is already written there */
  function draw(project, W, H, used, now) {
    const want = []; for (const w of shown) {
      if (want.length >= slots.length) break; if (!project(w.q[0], 1, w.q[1], v) || !free(v)) continue; const x = (v[0] * 0.5 + 0.5) * W, y = (0.5 - v[1] * 0.5) * H, t = ar ? w.l.ar : w.l.en, wide = t.length * 3.6 + 14;
      if (x < wide || x > W - wide || used.some((u) => Math.abs(u[0] - x) < wide + 62 && Math.abs(u[1] - y) < 34)) continue;
      // along the road where that can still be read, level where the road runs away from the eye
      let a = 0; if (project(w.q[0] + w.q[2] * 24, 1, w.q[1] + w.q[3] * 24, v)) { const dx = (v[0] * 0.5 + 0.5) * W - x, dy = (0.5 - v[1] * 0.5) * H - y; a = Math.atan2(dy, dx); if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI; const k = Math.min(1, Math.max(0, (0.85 - Math.abs(a)) / 0.45)); a *= k * k * (3 - 2 * k); }
      used.push([x, y]); want.push({ w, x, y, a, t });
    }
    for (const s of slots) { const i = want.findIndex((q) => q.w.l.ar === s.w); if (i >= 0) { put(s, want[i]); want.splice(i, 1); } else if (s.on) { s.on = false; s.off = now; s.el.classList.remove('on'); } }
    for (const q of want) { const s = slots.find((o) => !o.on && now - o.off > 0.35); if (!s) break; s.w = q.w.l.ar; s.el.textContent = q.t; s.el.classList.toggle('big', q.w.l.rank > 3); s.el.classList.toggle('trade', sells(q.w.l)); put(s, q); }
  }
  const put = (s, q) => { s.on = true; s.el.classList.add('on'); s.el.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-50%) rotate(${q.a.toFixed(3)}rad)`; };
  return { add, drop: (k) => tiles.delete(k), under, scan, draw, setTrade(f) { trade = f; }, get shown() { return shown; }, tiles, clear };
}
