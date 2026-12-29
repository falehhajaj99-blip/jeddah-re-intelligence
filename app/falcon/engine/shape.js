import * as THREE from 'three';
import { clamp, mix } from './geo.js';

/** The kinds of surface the landmark shader can draw, and a small builder for the shapes that carry them. */
export const K = { GLASS: 0, STONE: 1, LED: 2, SLOT: 3, METAL: 4, SQUARES: 5, RIBS: 6, RAW: 7, LOBBY: 8, ROOF: 9, DARK: 10, PALE: 11, FORM: 12, GARDEN: 13, PEARL: 14,
  SCREEN: 16, VAULT: 17, DIAMOND: 18, PIXEL: 19, RELIEF: 20, LATTICE: 21, SHELL: 22, LAMP: 23, FLOOR: 24, GLOBE: 25, /** a line of coloured light, water in a basin, clipped green, pale paving with dark stones in it, grey setts */ NEON: 28, POOL: 29, HEDGE: 30, PROM: 31, SETTS: 32,
  /** plain panels, ribbed metal, arcades and big-paned glass, each in any colour of the list in the shader */
  PANEL: (c) => 100 + c, RIB: (c) => 200 + c, ARCADE: (c) => 300 + c, PANE: (c) => 400 + c, /** a wall pierced with small triangles, lit from behind at night: 0 pale stone, 1 gold */ PERF: (c) => 26 + c, /** windows of homes: black frames, curtains behind some, a lamp on in some at night */ HOME: 500, /** a panel or ribbed wall washed with light from above */ WASH: (k) => 500 + k };

/** collects faces; points are [east, up, north] in metres around the landmark, winding seen from outside is anticlockwise */
export function shape() {
  const P = [], N = [], A = [], I = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const o = {
    tops: [], signs: [],
    /** a roof that shows the satellite picture of the real one */
    top(poly, h) { o.tops.push([poly, h]); },
    /** a curved sheet: f(s, t) for s, t from 0 to 1; its picture is laid out in metres, w wide and from height v0 to v1 */
    sheet(f, nu, nv, kind, w, v0, v1, flip = false, u0 = 0) {
      const k = P.length / 3, G = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv); G.push(p); P.push(p[0], p[1], -p[2]); A.push(u0 + (i / nu) * w, mix(v0, v1, j / nv), kind); }
      const at = (i, j) => G[clamp(j, 0, nv) * (nu + 1) + clamp(i, 0, nu)];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const x0 = at(i - 1, j), x1 = at(i + 1, j), y0 = at(i, j - 1), y1 = at(i, j + 1); a.set(x1[0] - x0[0], x1[1] - x0[1], x0[2] - x1[2]); b.set(y1[0] - y0[0], y1[1] - y0[1], y0[2] - y1[2]); c.crossVectors(a, b).normalize(); if (flip) c.negate(); N.push(c.x, c.y, c.z); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = k + j * (nu + 1) + i, t = [q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1]; if (flip) t.reverse(); I.push(...t); }
    },
    /** four corners: bottom left, bottom right, top right, top left */
    quad(p, q, r, s, kind, w = Math.hypot(q[0] - p[0], q[2] - p[2]), v0 = p[1], v1 = s[1], u0 = 0) { o.sheet((x, y) => [0, 1, 2].map((i) => mix(mix(p[i], q[i], x), mix(s[i], r[i], x), y)), 1, 1, kind, w, v0, v1, false, u0); },
    /** walls and roof on an outline given anticlockwise */
    block(poly, h0, h1, wall, roof = K.ROOF) {
      poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; o.quad([p[0], h0, p[1]], [q[0], h0, q[1]], [q[0], h1, q[1]], [p[0], h1, p[1]], wall); }); if (roof !== null) o.flat(poly, h1, roof);
    },
    flat(poly, h, kind) {
      const k = P.length / 3; for (const p of poly) { P.push(p[0], h, -p[1]); N.push(0, 1, 0); A.push(p[0], p[1], kind); }
      for (const t of THREE.ShapeUtils.triangulateShape(poly.map((p) => new THREE.Vector2(p[0], p[1])), [])) { const [x, y, z] = t.map((i) => poly[i]), up = (y[0] - x[0]) * (z[1] - x[1]) - (z[0] - x[0]) * (y[1] - x[1]) > 0; I.push(...(up ? t : [t[0], t[2], t[1]]).map((i) => i + k)); }
    },
    /** a round thing turned about an upright axis: rings of [radius, height] */
    turn(e, n, rings, kind, m = 28, w = 0) { for (let j = 0; j < rings.length - 1; j++) { const [r0, h0] = rings[j], [r1, h1] = rings[j + 1]; o.sheet((s, t) => { const g = s * Math.PI * 2, r = mix(r0, r1, t); return [e + Math.cos(g) * r, mix(h0, h1, t), n + Math.sin(g) * r]; }, m, 1, kind, w || Math.max(r0, r1) * 6.283, h0, h1); } },
    bar(p, q, r, kind) { a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize(); b.set(a.y > 0.9 || a.y < -0.9 ? 1 : 0, a.y > 0.9 || a.y < -0.9 ? 0 : 1, 0).cross(a).normalize(); c.crossVectors(a, b); const B = b.toArray(), C = c.toArray(); o.sheet((s, t) => { const g = -s * Math.PI * 2; return [0, 1, 2].map((i) => mix(p[i], q[i], t) + (B[i] * Math.cos(g) + C[i] * Math.sin(g)) * r); }, 6, 1, kind, r * 6, 0, 1, true); },
    geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(A, 3)); g.setIndex(I); g.computeBoundingSphere(); return g; },
  };
  return o;
}
export const rect = (e0, n0, e1, n1) => [[e0, n0], [e1, n0], [e1, n1], [e0, n1]];

