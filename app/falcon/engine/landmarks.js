import * as THREE from 'three';
import { toWorld, clamp, mix, hash } from './geo.js';
import { withAir } from './sky.js';

/* The towers everyone in Jeddah knows, each modelled on its own from published figures and photographs. Nothing here is taken from Google.
   Places and outlines: OpenStreetMap (ODbL), checked against the satellite picture the map already shows.
   - King's Road Tower (Burj Al Shasha): 170 m, 34 floors over the podium, curved long faces, "pearl", screens on 21 floors north and south and 16 floors west.
     klingconsult.com/project/kings-road-tower, en.wikipedia.org/wiki/King_Road_Tower, mediaarchitecture.org/kings-road-tower
   - Headquarters Business Park: 235.9 m, 11 storey car park, helipad. en.wikipedia.org/wiki/The_Headquarters_Business_Park_Tower
   - National Commercial Bank tower: 126 m, triangular, three open courts. som.com, moma.org
   - Jeddah Tower: being built; just over 500 m in December 2026. en.wikipedia.org/wiki/Jeddah_Tower
   - Jeddah Flagpole: 171 m. King Fahd's Fountain: 312 m.
   Read off photographs, so estimates: podium sizes, setbacks, widths at the top, the heights of single wings and colours. */

const K = { GLASS: 0, STONE: 1, LED: 2, SLOT: 3, METAL: 4, SQUARES: 5, RIBS: 6, RAW: 7, LOBBY: 8, ROOF: 9, DARK: 10, PALE: 11, FORM: 12, GARDEN: 13, PEARL: 14 };

/** collects faces; points are [east, up, north] in metres around the landmark, winding seen from outside is anticlockwise */
function shape() {
  const P = [], N = [], A = [], I = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const o = {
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
const rect = (e0, n0, e1, n1) => [[e0, n0], [e1, n0], [e1, n1], [e0, n1]];

/* ---------- King's Road Tower ---------- */
function screenTower() {
  const o = shape(), T = 3.8 * Math.PI / 180, at = (b, h, a) => [b * Math.cos(T) + a * Math.sin(T), h, -b * Math.sin(T) + a * Math.cos(T)]; // b east, a north along the long side
  const L = 35.5, half = (h) => (h > 50 ? 22 - 5.6 * ((h - 50) / 120) ** 2 : 22 - 1.6 * ((50 - h) / 50) ** 2), slot = (h) => 1.5 + 4.2 * THREE.MathUtils.smoothstep(h, 122, 146) - 1.5 * THREE.MathUtils.smoothstep(h, 152, 170);
  // the four curved sheets of blue glass; the northern pair stands higher, each rising to its outer corner
  const topN = (a, side) => mix(163, side > 0 ? 170 : 166, clamp(a / L, 0, 1)), topS = (a) => mix(157, 153, clamp(-a / L, 0, 1)), LOW = 13;
  for (const side of [1, -1]) for (const n of [1, -1]) {
    const f = (s, t) => { const top = n > 0 ? topN(L * s, side) : topS(-L * s), h = mix(LOW, top, t), a = n * mix(slot(h), L + 1.3, s); return at(side * half(h), h, a); };
    const out = side * n > 0; o.sheet(f, 8, 30, K.GLASS, L, LOW, n > 0 ? 167 : 155, !out);
    // the same sheet from behind, where it stands above the roof
    o.sheet((s, t) => { const top = n > 0 ? topN(L * s, side) : topS(-L * s), h = mix(148, top, t), a = n * mix(slot(h), L + 1.3, s); return at(side * (half(h) - 0.7), h, a); }, 6, 3, K.DARK, L, 148, 168, out);
    // edge of the sheet along the slot and at the corner
    for (const [s, w] of [[0, 1], [1, -1]]) o.sheet((x, t) => { const p = f(s, t), h = p[1], q = at(-side * 2.4 * x, 0, 0); return [p[0] + q[0], h, p[2] + q[2]]; }, 1, 24, K.DARK, 2.4, LOW, 165, (side * n * w > 0));
    // the fin on each corner carries on past the roof
    o.bar(at(side * half(150), 150, n * (L + 1)), at(side * (half(170) + 0.3), n > 0 ? 174 : 158, n * (L + 1.1)), 0.7, K.DARK);
    // what the slot opens on: the glazed lifts and the edges of the floors
    o.sheet((x, t) => { const h = mix(LOW, 156, t); return at(side * (half(h) - 4.2), h, n * mix(0, slot(h) + 0.4, x)); }, 1, 20, K.SLOT, 6, LOW, 156, side * n < 0);
  }
  // north and south ends: flat glass carrying the screens, set between the corner fins
  for (const n of [1, -1]) { const top = n > 0 ? 165 : 152; o.sheet((s, t) => { const h = mix(LOW, top + (n > 0 ? 3.5 * (1 - s) : 2 * s), t); return at((1 - 2 * s) * n * (half(h) - 0.8), h, n * L); }, 6, 26, K.LED, 40, LOW, top); }
  // 16 floors of screen on the west face, a hand's breadth in front of the glass
  for (const n of [1, -1]) o.sheet((s, t) => { const h = mix(70, 139, t), a = n > 0 ? mix(27, slot(h) + 0.3, s) : mix(-slot(h) - 0.3, -27, s); return at(-(half(h) + 0.25), h, a); }, 5, 16, K.LED, 25, 70, 139, false, n > 0 ? 0 : 27);
  // the pearl: three round floors held in the head of the west slot
  const [pe, , pn] = at(-(half(141) + 1.2), 0, 0), S = []; for (let i = 0; i <= 14; i++) { const g = -Math.PI / 2 + i / 14 * Math.PI; S.push([Math.cos(g) * 8 + 0.01, 141 + Math.sin(g) * 9]); } o.turn(pe, pn, S, K.PEARL, 30, 50);
  o.bar(at(-(half(60) - 2.6), LOW, 0), at(-(half(141) - 2.6), 136, 0), 1.3, K.DARK);
  // roof: deck, the round pale platform in the middle, plant rooms
  const r = half(150) - 0.7; o.flat([[-r, -L], [r, -L], [r, L], [-r, L]].map(([b, a]) => { const p = at(b, 0, a); return [p[0], p[2]]; }), 149, K.ROOF);
  const [ce, , cn] = at(1.5, 0, 0); o.turn(ce, cn, [[14.2, 149], [14.2, 151.4], [13.6, 151.4], [0.01, 151.6]], K.PALE, 40, 90);
  for (const [b, a, w, d, h] of [[-6, 22, 12, 9, 156], [8, 25, 7, 6, 154], [5, -21, 9, 8, 153.5], [-7, -25, 7, 5, 152.5]]) o.block([[b - w / 2, a - d / 2], [b + w / 2, a - d / 2], [b + w / 2, a + d / 2], [b - w / 2, a + d / 2]].map(([x, y]) => { const p = at(x, 0, y); return [p[0], p[2]]; }), 149, h, K.STONE);
  // glass hall at the foot, white columns, and the office and parking block on either side
  const plan = (b0, a0, b1, a1) => [[b0, a0], [b1, a0], [b1, a1], [b0, a1]].map(([x, y]) => { const p = at(x, 0, y); return [p[0], p[2]]; });
  o.block(plan(-18.5, -L + 1, 18.5, L - 1), 0, LOW + 1, K.LOBBY, null); o.flat(plan(-half(LOW), -L - 1, half(LOW), L + 1), LOW, K.DARK);
  for (let i = -4; i <= 4; i++) if (i) for (const s of [1, -1]) o.bar(at(s * 20, 0, i * 8), at(s * 20.4, LOW, i * 8), 0.55, K.PALE);
  const N = plan(-21, L + 1.4, 21, 74), Z = plan(-22, -82, 21, -L - 1.4); o.block(N, 0, 31, K.SQUARES); o.block(Z, 0, 30, K.SQUARES);
  for (const [q, h] of [[N, 31], [Z, 30]]) { const m = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2]; o.block(q.map((p) => [mix(p[0], m[0], 0.55), mix(p[1], m[1], 0.55)]), h, h + 3.4, K.STONE); }
  const tower = plan(-22, -L, 22, L); return { o, solids: [[tower, 172], [N, 34], [Z, 33]], clear: plan(-30, -90, 30, 82) };
}

/* ---------- Headquarters Business Park ---------- */
function headquarters() {
  const o = shape(), W = -218, S = 30, N = 60, H0 = 41, H1 = 230, east = (h) => mix(-120, -181, clamp((h - H0) / (H1 - H0), 0, 1));
  // upright west edge, leaning east side: two long blue faces, a white band down the slope
  o.sheet((s, t) => { const h = mix(H0, H1, t); return [mix(W, east(h), s), h, S]; }, 6, 24, K.RIBS, 98, H0, H1);
  o.sheet((s, t) => { const h = mix(H0, H1, t); return [mix(east(h), W, s), h, N]; }, 6, 24, K.RIBS, 98, H0, H1);
  o.quad([W, H0, N], [W, H0, S], [W, H1, S], [W, H1, N], K.GLASS);
  o.sheet((s, t) => { const h = mix(H0, H1, t); return [east(h), h, mix(S, N, s)]; }, 4, 24, K.GLASS, 30, H0, H1);
  for (const n of [S - 0.9, N + 0.9]) for (let i = 0; i < 24; i++) { const a = mix(H0, H1, i / 24), b = mix(H0, H1, (i + 1) / 24); o.bar([east(a) + 1, a, n], [east(b) + 1, b, n], 1.5, K.PALE); }
  o.block(rect(W, S, east(H1), N), H1, 235.9, K.GLASS); o.block(rect(W, S, -200, N), 235.9, 240, K.PALE);
  // the round helipad on its white shaft
  o.turn(-178, 46, [[5.2, 180], [5.2, 236], [7, 239], [16.5, 243.5], [17, 245], [16.4, 245.2], [0.01, 245.3]], K.PALE, 36, 100);
  // V columns between the car park and the tower
  o.block(rect(W + 5, S + 4, -126, N - 4), 33, H0, K.LOBBY, null); for (let i = 0; i <= 11; i++) for (const n of [S + 1, N - 1]) o.bar([W + 3 + i * 8.4, 33, n], [W + (i % 2 ? 0 : 6) + i * 8.4, H0, n], 0.8, K.PALE); o.flat(rect(W, S, -120, N), H0, K.DARK);
  o.sheet((s, t) => [mix(W, -120, s), H0, mix(N, S, t)], 1, 1, K.DARK, 90, 0, 30);
  const A = rect(-222, 6, -108, 66), B = rect(-108, 6, 6, 24), C = rect(-108, 48, 6, 60), D = rect(-108, 24, 6, 48); o.block(A, 0, 33, K.STONE); o.block(B, 0, 17, K.SQUARES); o.block(C, 0, 17, K.SQUARES); o.block(D, 0, 11, K.STONE, K.GARDEN);
  const steps = [0, 1, 2, 3].map((i) => { const h = mix(H0, H1, (i + 1) / 4), l = mix(H0, H1, i / 4); return [rect(W, S, east(l), N), i === 3 ? 246 : h]; });
  return { o, solids: [...steps, [A, 34], [B, 17], [C, 17], [D, 11]], clear: rect(-226, 2, 8, 68) };
}

/* ---------- National Commercial Bank ---------- */
function bank() {
  const o = shape(), R = 73 / Math.sqrt(3), H = 126, C = [33.4, -17.5], tri = [149, 269, 29].map((t) => [C[0] + R * Math.cos(t * Math.PI / 180), C[1] + R * Math.sin(t * Math.PI / 180)]), D = 15;
  const courts = [[], [[15.5, 44], [83.8, 112]], [[46, 82.6]]];
  tri.forEach((p, i) => {
    const q = tri[(i + 1) % 3], at = (s, h, d = 0) => { const n = [C[0] - (p[0] + q[0]) / 2, C[1] - (p[1] + q[1]) / 2], l = Math.hypot(...n); return [mix(p[0], q[0], s) + n[0] / l * d, h, mix(p[1], q[1], s) + n[1] / l * d]; }, s0 = 0.278, s1 = 0.722;
    const wall = (a, b, h, k) => { if (k > h) o.quad(at(a, h), at(b, h), at(b, k), at(a, k), K.STONE, (b - a) * 73, h, k); }; if (!courts[i].length) { wall(0, 1, 0, H); o.block([at(0.24, 0), at(0.24, 0, -11), at(0.76, 0, -11), at(0.76, 0)].map((v) => [v[0], v[2]]), 0, H - 2, K.STONE); return; }
    wall(0, s0, 0, H); wall(s1, 1, 0, H); let h = 0;
    for (const [a, b] of courts[i]) { // an open court: deep glass walls behind a square opening in the stone
      wall(s0, s1, h, a); h = b; o.quad(at(s0, a), at(s0 + 0.02, a, D), at(s0 + 0.02, b, D), at(s0, b), K.GLASS, D, a, b); o.quad(at(s1 - 0.02, a, D), at(s1, a), at(s1, b), at(s1 - 0.02, b, D), K.GLASS, D, a, b); o.quad(at(s0 + 0.02, a, D), at(s1 - 0.02, a, D), at(s1 - 0.02, b, D), at(s0 + 0.02, b, D), K.GLASS, 40, a, b);
      o.quad(at(s0, a), at(s1, a), at(s1, a, D), at(s0, a, D), K.GARDEN); o.quad(at(s0, b, D), at(s1, b, D), at(s1, b), at(s0, b), K.DARK); }
    wall(s0, s1, h, H);
  });
  o.flat(tri, H - 1.2, K.ROOF); o.flat(tri.map((p) => [mix(p[0], C[0], 0.5), mix(p[1], C[1], 0.5)]), H + 0.5, K.STONE);
  // the round car park beside it
  const g = [-28.2, -46.2]; o.turn(g[0], g[1], [[26, 0], [26, 21.5], [25.2, 21.5], [25.2, 19.5], [0.01, 19.5]], K.SQUARES, 56);
  const ring = []; for (let i = 0; i < 20; i++) ring.push([g[0] + 26 * Math.cos(i / 10 * Math.PI), g[1] + 26 * Math.sin(i / 10 * Math.PI)]); return { o, solids: [[tri, H], [ring, 22]], clear: [[-58, -20], [-58, -74], [-10, -76], [33, -66], [74, 6], [34, 12], [-8, 12]] };
}

/* ---------- Jeddah Tower, as far as it has been built ---------- */
function kilometre() {
  const o = shape(), C = [45.5, 27], wings = [[216, 57, 418], [94.5, 55, 432], [-31.5, 52, 406]], F = 10; // direction, length at the ground, height reached
  const wide = (h) => 9.6 - h * 0.0045, solids = [];
  for (const [deg, L, top] of wings) {
    const a = deg * Math.PI / 180, d = [Math.cos(a), Math.sin(a)], n = [-d[1], d[0]], reach = (h) => L * (1 - h / 1080), at = (r, w, h) => [C[0] + d[0] * r + n[0] * w, h, C[1] + d[1] * r + n[1] * w];
    for (const [h0, h1, k] of [[F, 285, K.GLASS], [285, top - 16, K.RAW], [top - 16, top, K.FORM]]) {
      const m = k === K.FORM ? 1 : 12, x = k === K.FORM ? 1.6 : 0;
      for (const s of [1, -1]) o.sheet((u, t) => { const h = mix(h0, h1, t), r = s > 0 ? mix(reach(h) + x, 4, u) : mix(4, reach(h) + x, u); return at(r, s * (wide(h) + x), h); }, 1, m, k, L, h0, h1);
      o.sheet((u, t) => { const h = mix(h0, h1, t); return at(reach(h) + x, mix(-1, 1, u) * (wide(h) + x), h); }, 1, m, k, 18, h0, h1);
    }
    const w = wide(top), r = reach(top), q = [[0, -w], [r, -w], [r, w], [0, w]].map(([x, y]) => { const p = at(x, y, 0); return [p[0], p[2]]; }); o.flat(q, top - 1, K.ROOF);
    o.block([[0, -12], [L + 3, -12], [L + 3, 12], [0, 12]].map(([x, y]) => { const p = at(x, y, 0); return [p[0], p[2]]; }), 0, F, K.LOBBY); solids.push([[[0, -10], [L, -10], [L, 10], [0, 10]].map(([x, y]) => { const p = at(x, y, 0); return [p[0], p[2]]; }), top]);
  }
  o.turn(C[0], C[1], [[15, 380], [13.6, 488]], K.RAW, 6); o.turn(C[0], C[1], [[15.2, 488], [15.2, 504], [0.01, 504]], K.FORM, 6);
  for (const [e, n, h, t] of [[C[0] + 6, C[1] + 3, 548, 0.6], [C[0] - 7, C[1] - 4, 536, 3.4]]) { o.bar([e, 500, n], [e, h, n], 1.1, K.FORM); o.bar([e - Math.cos(t) * 14, h - 9, n - Math.sin(t) * 14], [e + Math.cos(t) * 44, h + 12, n + Math.sin(t) * 44], 0.9, K.FORM); }
  solids.push([[0, 1, 2, 3, 4, 5].map((i) => [C[0] + 16 * Math.cos(i * Math.PI / 3), C[1] + 16 * Math.sin(i * Math.PI / 3)]), 506]); return { o, solids, clear: [[-6, -10], [98, -14], [100, 8], [62, 40], [52, 90], [30, 90], [24, 40], [-6, 6]] };
}

/* ---------- flagpole ---------- */
function flagpole() { const o = shape(); o.turn(0, 0, [[17, 0], [17, 0.9], [9, 1.6], [6, 3], [1.9, 3.2], [1.5, 80], [0.8, 169], [1.4, 169.4], [1.4, 170.6], [0.01, 171]], K.PALE, 18); return { o, solids: [], clear: null }; }
function flagPicture() { // the green field with its words of faith and the sword
  const c = document.createElement('canvas'); c.width = 1024; c.height = 683; const g = c.getContext('2d'); g.fillStyle = '#00713a'; g.fillRect(0, 0, 1024, 683); g.fillStyle = g.strokeStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
  g.font = '700 118px "Diwan Thuluth","Al Nile","Geeza Pro","Noto Naskh Arabic","Traditional Arabic",serif'; g.fillText('لا إله إلا الله', 512, 215, 760); g.fillText('محمد رسول الله', 512, 355, 760);
  g.beginPath(); g.moveTo(250, 492); g.quadraticCurveTo(480, 474, 742, 484); g.lineTo(742, 500); g.quadraticCurveTo(480, 494, 250, 492); g.fill(); g.fillRect(738, 466, 12, 52); g.fillRect(750, 484, 60, 16); g.beginPath(); g.arc(814, 492, 13, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const LIST = [
  { id: 'screen', name: 'برج الشاشة', en: "King's Road Tower", lng: 39.1249353, lat: 21.5591236, make: screenTower },
  { id: 'hq', name: 'برج هيدكوارترز', en: 'Headquarters Business Park', lng: 39.1104028, lat: 21.6020933, make: headquarters },
  { id: 'ncb', name: 'برج البنك الأهلي', en: 'National Commercial Bank', lng: 39.1818119, lat: 21.4882727, make: bank },
  { id: 'jt', name: 'برج جدة', en: 'Jeddah Tower', lng: 39.0824893, lat: 21.7337782, make: kilometre },
  { id: 'flag', name: 'سارية العلم', en: 'Jeddah Flagpole', lng: 39.1697076, lat: 21.5078667, make: flagpole },
  { id: 'fountain', name: 'نافورة الملك فهد', en: "King Fahd's Fountain", lng: 39.1450461, lat: 21.5156595, make: null },
];

const SKIN = /* glsl */`
uniform float uNight;uniform float uTime;varying vec3 vK;varying vec3 vNW;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fp(float x,float a,float b,float w){w=max(w,1e-4);float y=x-.5*w,z=x+.5*w;return ((floor(z)-floor(y))*(b-a)+clamp(fract(z)-a,0.,b-a)-clamp(fract(y)-a,0.,b-a))/w;}
struct Skin{vec3 col;float rough;float metal;vec3 em;};
/* the picture on the screens: slow dunes of light, our own, not anyone's advertisement */
vec3 show(vec2 p){float t=uTime*.22;vec3 c=vec3(.004,.012,.03);
  for(int i=0;i<7;i++){float f=float(i),y=12.+f*11.+11.*sin(p.x*.055+t*(1.+f*.13)+f*.55)+5.*sin(p.x*.15-t*1.5+f*.9),d=p.y-y;c+=mix(vec3(1.,.50,.12),vec3(.04,.55,.62),f/6.)*(exp(-abs(d)*.55)*.42+exp(-max(d,0.)*.9)*exp(min(d,0.)*.085)*.40);}return c;}
Skin skin(vec3 k,vec3 wp){
  float u=k.x,v=k.y,wu=fwidth(u),wv=fwidth(v);int t=int(k.z+.5);Skin o;o.rough=.8;o.metal=0.;o.em=vec3(0.);o.col=vec3(.6);
  if(t==0||t==2||t==3||t==6||t==8){
    float fh=t==6?4.1:4.25,bw=t==6?3.2:1.5;float x=u/bw,y=v/fh,fx=wu/bw,fy=wv/fh;vec2 id=vec2(floor(x),floor(y));float far=smoothstep(.25,.9,max(fx,fy));
    float r=h21(id+7.);vec2 rm=vec2(floor(x/5.),id.y);float p_=smoothstep(.1,1.,uNight)*.36,lit=mix(step(1.-p_,h21(rm+31.))*(.6+.4*r),p_*.8,far);
    float mull=1.-fp(x,.035,.965,fx),sp=fp(y,.0,.20,fy),line=1.-fp(y,.02,.98,fy);
    vec3 glass=t==6?vec3(.075,.15,.34):t==8?vec3(.20,.27,.30):vec3(.115,.215,.33);glass*=mix(.82+.36*r,1.,far);
    o.col=mix(glass,glass*1.5+vec3(.02,.03,.04),sp*.55);o.col=mix(o.col,vec3(.05,.065,.085),clamp(mull*.75+line*.6,0.,1.));o.rough=mix(.085+.05*r,.30,sp*.5);o.metal=.88;
    o.em=mix(vec3(1.,.72,.42),vec3(.80,.90,1.),h21(rm+3.))*lit*(1.-sp)*(1.-mull)*mix(.42,.17,uNight)*step(.02,uNight);
    if(t==6){ /* bands of ribs across, a column of deep windows and two louvred plant floors */
      float rib=fp(y*4.,.0,.35,fy*4.);o.col=mix(glass*1.15,vec3(.10,.20,.46),rib*.55);o.rough=.30;o.metal=.55;float belt=1.-fp(v/21.,.018,.982,wv/21.);o.col*=1.-.6*belt;
      float w=step(3.,u)*step(u,14.)*fp((v-52.)/37.5,.0,.21,wv/37.5);o.col=mix(o.col,vec3(.03,.05,.08),w);o.rough=mix(o.rough,.08,w);
      float lv=step(18.,u)*step(u,62.)*(step(136.,v)*step(v,141.)+step(214.,v)*step(v,218.));o.col=mix(o.col,vec3(.33,.31,.27)*(.6+.4*fp(u,.0,.6,wu)),lv);}
    if(t==3){float s=fp(y,.0,.16,fy);o.col=mix(vec3(.012,.016,.022),vec3(.34,.36,.38),s);o.rough=.5;o.metal=.2;o.em=vec3(1.,.8,.55)*uNight*(1.-s)*.14;}
    if(t==8){float col=fp(u/8.,.0,.09,wu/8.);o.col=mix(o.col,vec3(.75),col);o.metal*=1.-col;o.em+=vec3(1.,.80,.55)*uNight*.24*(1.-col);}
    if(t==2){ /* the screens: lines of lamps on every floor, the glass still seen between them */
      float on=u<27.1&&v<139.5&&v>69.5&&false?1.:smoothstep(54.,55.,v)*smoothstep(146.,145.,v);float lamp=.45+.55*fp(v/.62,.15,.85,wv/.62);
      vec3 c=show(vec2(u,v-55.));o.em+=c*on*lamp*mix(.62,.55,uNight)*(1.-line*.6);o.col*=1.-.35*on;}
  }else if(t==1){ /* travertine and pale stone */
    float s=fp(v/3.6,.0,.985,wv/3.6)*fp(u/2.4,.0,.988,wu/2.4);o.col=vec3(.62,.545,.435)*(.80+.22*vn(vec2(u*.35,v*.12))+.10*vn(vec2(u,v)*2.2))*mix(.80,1.,s);o.rough=.78;
  }else if(t==4){o.col=vec3(.62,.64,.66);o.rough=.28;o.metal=.9;
  }else if(t==5){ /* offices and parking: square openings in a plain wall */
    float x=u/4.2,y=v/3.75,a=fp(x,.27,.73,wu/4.2)*fp(y,.30,.74,wv/3.75)*step(3.8,v);vec2 id=vec2(floor(x),floor(y));o.col=vec3(.50,.465,.41)*(.86+.2*vn(vec2(u*.4,v*.3)));
    o.col=mix(o.col,vec3(.02,.025,.03),a);o.rough=mix(.82,.2,a);float g=step(v,3.8)*fp(u/6.,.06,.94,wu/6.);o.col=mix(o.col,vec3(.06,.08,.09),g);o.rough=mix(o.rough,.12,g);o.metal=.6*g;o.em=vec3(1.,.74,.46)*uNight*(a*step(.62,h21(id))*.24+g*.26);
  }else if(t==7){ /* floors still without glass: slab edges over shadow */
    float y=v/4.,s=fp(y,.0,.20,wv/4.),c=fp(u/6.5,.0,.14,wu/6.5);o.col=mix(vec3(.085,.08,.075),vec3(.46,.44,.41),max(s,c*.8));o.em=vec3(1.,.85,.6)*uNight*.10*(1.-s);
  }else if(t==9){float g=vn(wp.xz*.6)*.5+vn(wp.xz*3.)*.5;o.col=vec3(.60,.57,.52)*(.75+.35*g);o.rough=.93;
  }else if(t==10){o.col=vec3(.035,.045,.06);o.rough=.3;o.metal=.6;
  }else if(t==11){float l=fp(v/3.,.0,.96,wv/3.)*fp(u/2.6,.0,.97,wu/2.6);o.col=vec3(.74,.76,.77)*mix(.78,1.,l);o.rough=.32;o.metal=.12;o.em=vec3(1.,.93,.82)*uNight*.07;
  }else if(t==14){float b=fp((v-132.)/6.,.12,.62,wv/6.),x=1.-fp(u/1.7,.06,.94,wu/1.7);o.col=mix(vec3(.70,.70,.68),vec3(.10,.15,.20),b*(1.-x*.7));o.rough=mix(.35,.08,b);o.metal=.8*b;o.em=vec3(1.,.85,.6)*uNight*(.10+.30*b);
  }else if(t==12){float g=fp(u/2.2,.0,.5,wu/2.2)*fp(v/2.6,.0,.6,wv/2.6);o.col=mix(vec3(.36,.25,.06),vec3(.10,.085,.06),g*.8);o.rough=.6;
  }else if(t==13){float g=vn(wp.xz*.35);o.col=mix(vec3(.42,.37,.30),vec3(.07,.13,.045)*(.7+.7*vn(wp.xz*2.)),smoothstep(.42,.55,g));o.rough=.95;}
  o.col*=mix(.62,1.,smoothstep(-.5,10.,t==9||t==13?99.:v));return o;}`;

export function createLandmarks({ scene, U }) {
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uNight: U.uNight, uTime: U.uTime }); withAir(s, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aK;varying vec3 vK;varying vec3 vNW;').replace('#include <begin_vertex>', 'vec3 transformed=position;vK=aK;vNW=normal;');
    s.fragmentShader = s.fragmentShader.replace('varying vec3 vWP;', `varying vec3 vWP;${SKIN}`).replace('#include <color_fragment>', 'Skin w_=skin(vK,vWP);diffuseColor.rgb=w_.col;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=w_.rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=w_.metal;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=w_.em;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{int t=int(vK.z+.5);if(t==0||t==2||t==6){vec2 b_=t==6?vec2(3.2,4.1):vec2(1.5,4.25),i_=floor(vK.xy/b_);float k_=1.-smoothstep(.2,.7,max(fwidth(vK.x)/b_.x,fwidth(vK.y)/b_.y));normal=normalize(normal+(vec3(h21(i_),h21(i_+5.),h21(i_+9.))-.5)*.05*k_);}}');
  };
  mat.customProgramCacheKey = () => 'landmark';
  const trash = [mat], all = LIST.map((l) => { const [x, z] = toWorld(l.lng, l.lat), m = l.make?.() ?? { solids: [], clear: null }, w = (p) => p.map(([e, n]) => [x + e, z - n]); return { ...l, x, z, o: m.o, solids: m.solids.map(([p, h]) => ({ p: w(p), h })), clear: m.clear && w(m.clear), mesh: null }; });
  for (const l of all) { const ps = l.solids.flatMap((s) => s.p); if (!ps.length) { l.c = [l.x, l.z]; l.r = 4; l.top = 0; continue; } const X = ps.map((p) => p[0]), Z = ps.map((p) => p[1]); l.c = [(Math.min(...X) + Math.max(...X)) / 2, (Math.min(...Z) + Math.max(...Z)) / 2]; l.r = Math.hypot(Math.max(...X) - Math.min(...X), Math.max(...Z) - Math.min(...Z)) / 2; l.top = Math.max(...l.solids.map((s) => s.h)); }

  function flag(l) {
    const t = flagPicture(), g = new THREE.PlaneGeometry(49.35, 32.9, 40, 14).translate(24.7, 151, 0), m = new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.75 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = U.uTime; withAir(s, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;float wv(vec2 p){return sin(p.x*.20-uTime*2.1+p.y*.05)*1.5+sin(p.x*.43-uTime*3.3+p.y*.13)*.6;}')
        .replace('#include <beginnormal_vertex>', 'float am_=smoothstep(0.,16.,position.x);vec3 objectNormal=normalize(vec3(-(wv(position.xy+vec2(.5,0.))-wv(position.xy))*2.*am_,-(wv(position.xy+vec2(0.,.5))-wv(position.xy))*2.*am_,1.));')
        .replace('#include <begin_vertex>', 'vec3 transformed=position;transformed.z+=wv(position.xy)*am_;transformed.y-=position.x*position.x*.0035;');
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec2 q_=vMapUv;if(!gl_FrontFacing)q_.x=1.-q_.x;diffuseColor*=texture2D(map,q_);'); // the words read rightly from both sides
    };
    m.customProgramCacheKey = () => 'flag'; const f = new THREE.Mesh(g, m); f.rotation.y = -0.95; f.castShadow = true; f.frustumCulled = false; trash.push(t, g, m); return f; // out to the south-east, as the usual north-westerly blows it
  }
  function water() {
    const P = [], N = [], I = []; for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3, i = P.length / 3; for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(Math.cos(a) * u, v, Math.sin(a) * u); N.push(u, v, a); } I.push(i, i + 1, i + 2, i, i + 2, i + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...{ uTime: U.uTime, uNight: U.uNight, uAir: U.uAir, uHaze: U.uHaze, uSunDir: U.uSunDir } },
      vertexShader: 'attribute vec3 aW;varying vec3 vW;varying vec3 vWP;void main(){vW=aW;vec3 p=vec3(position.x*46.,position.y*318.,position.z*46.);p.x+=20.*position.y*position.y;p.z+=14.*position.y*position.y;vec4 w=modelMatrix*vec4(p,1.);vWP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `precision highp float;varying vec3 vW;varying vec3 vWP;uniform float uTime;uniform float uNight;uniform sampler2D uAir;uniform float uHaze;uniform vec3 uSunDir;
        vec2 eq(vec3 d){return vec2(atan(d.z,d.x)*0.15915494+0.5,asin(clamp(d.y,-1.,1.))*0.31830989+0.5);}
        float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
        float fb(vec2 p){return vn(p)*.5+vn(p*2.1+3.)*.27+vn(p*4.3+7.)*.15+vn(p*8.7)*.08;}
        void main(){float y=vW.y,x=vW.x*46.;/* the jet climbs, slows, and falls back as spray blown to one side */
          float core=exp(-pow(x/(2.1+y*y*8.),2.))*smoothstep(1.,.93,y+.07*fb(vec2(x*.2,uTime*1.4)));
          float n=fb(vec2(x*.13+vW.z*9.,y*13.+uTime*.55)),up=fb(vec2(x*.5+vW.z*5.,y*22.-uTime*3.2));
          float veil=exp(-pow((x-3.)/(5.+26.*pow(1.-y,.55)*smoothstep(0.,.12,1.-y)),2.))*smoothstep(1.,.8,y)*smoothstep(.36,.74,n)*.42*smoothstep(0.,.05,y);
          float a=clamp(core*(.7+.5*up)+veil,0.,1.)*.78;vec3 d=normalize(vWP-cameraPosition);
          vec3 sky=textureLod(uAir,eq(normalize(vec3(-d.x,.35,-d.z))),0.).rgb,sun=textureLod(uAir,eq(normalize(vec3(uSunDir.x,max(uSunDir.y,.02),uSunDir.z))),0.).rgb;
          float fwd=pow(max(dot(d,uSunDir),0.),6.);vec3 c=mix(sky,vec3(dot(sky,vec3(.3,.5,.2))),.75)*1.5+min(sun,vec3(8.))*(.22+.5*fwd)+vec3(1.,.93,.8)*uNight*.5*(1.-y*.6);
          float L=length(vWP-cameraPosition);vec3 T=exp(-vec3(1.,1.18,1.5)*uHaze*max(L-40.,0.));c=c*T+textureLod(uAir,eq(normalize(vec3(d.x,max(d.y,0.)+.035,d.z))),0.).rgb*(1.-T);gl_FragColor=vec4(c,a);}` });
    const f = new THREE.Mesh(g, m); f.frustumCulled = false; f.renderOrder = 4; trash.push(g, m); return f;
  }
  const inside = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  const close = (x, z, p, d) => { for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const ex = p[i][0] - p[j][0], ez = p[i][1] - p[j][1], t = clamp(((x - p[j][0]) * ex + (z - p[j][1]) * ez) / (ex * ex + ez * ez), 0, 1); if (Math.hypot(x - p[j][0] - ex * t, z - p[j][1] - ez * t) < d) return true; } return false; };
  return {
    /** each is put together the first time the falcon comes within sight of it */
    update(x, z) {
      for (const l of all) {
        const d = Math.hypot(l.x - x, l.z - z), far = l.id === 'jt' ? 15000 : 9000;
        if (!l.mesh && d < far) { const g = new THREE.Group(); if (l.o) { const q = l.o.geometry(), m = new THREE.Mesh(q, mat); m.castShadow = m.receiveShadow = true; g.add(m); trash.push(q); l.o = null; } if (l.id === 'flag') g.add(flag(l)); if (l.id === 'fountain') g.add(water()); g.position.set(l.x, 0, l.z); g.userData.lm = l.id; scene.add(g); l.mesh = g; }
        if (l.mesh) l.mesh.visible = d < far * 1.1;
      }
    },
    /** true where one of these stands, so the plain block from the building list is left out */
    covers(x, z) { return all.some((l) => l.clear && Math.hypot(l.x - x, l.z - z) < 400 && inside(x, z, l.clear)); },
    heightAt(x, z, pad = 9) { let h = 0; for (const l of all) if (l.top && Math.hypot(l.c[0] - x, l.c[1] - z) < l.r + pad) for (const s of l.solids) if (s.h > h && (inside(x, z, s.p) || (pad && close(x, z, s.p, pad)))) h = s.h; return h; },
    /** where a tall tower stands in the way: 1 to the right of the path, -1 to the left, 0 clear */
    around(x, z, y, dx, dz) { for (const l of all) { if (l.top < 100 || y > l.top + 12) continue; const ex = l.c[0] - x, ez = l.c[1] - z, d = Math.hypot(ex, ez), r = Math.min(l.r, 62) + 22; if (d > 520 || d < 1) continue; const f = ex * dx + ez * dz, s = ex * dz - ez * dx; if (f > 0 && Math.abs(s) < r) return (s > 0 ? -1 : 1) * clamp((520 - d) / 260, 0.2, 1); } return 0; },
    list: all.map(({ id, name, en, lng, lat, top }) => ({ id, name, en, lng, lat, top })),
    dispose() { for (const l of all) if (l.mesh) scene.remove(l.mesh); trash.forEach((t) => t.dispose()); },
  };
}
