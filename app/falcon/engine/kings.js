import { mix } from './geo.js';
import { K, shape } from './shape.js';
import { C, along, at0, band, barrel, box, flat2, follow, lengths, offset, ring, shell, sign, smooth } from './malls.js';

/* Named buildings of King Abdulaziz Road and the corniche beside it, each on its real outline and modelled by eye after published photographs.
   Outlines: OpenStreetMap (ODbL); the arena's was judged by eye from the satellite picture the map shows. Photographs looked at, never copied, measured or traced: the ones visitors and owners publish on each place's page in Google Maps, seen on 29 December 2026.
   Heights, colours, and the places of doors, windows and signs are estimates read off those pictures. Names are plain letters, not the owners' marks. */

/** outlines in metres around the middle of each place, east then north, anticlockwise */
const OUT = {
  prestige: [[-50, -162.2], [34.7, -166.1], [50, 162.2], [-34.6, 166.1]],
  etoile: [[-30.5, -111.8], [2.8, -113.1], [5.3, -48.9], [26.7, -49.7], [30.5, 44.8], [9.6, 45.6], [12.3, 113.1], [-19.5, 112.7]],
  salamah: [[50, -87.1], [-9.6, 99.2], [-38.5, 90.1], [-36.6, 84.3], [-50, 80.1], [-45.5, 66], [-49.8, 64.6], [-39.2, 31.5], [-45.8, 29.4], [-16.6, -61.8], [-6.2, -58.5], [2, -84], [6.3, -82.6], [11.6, -99.2]],
  automall: [[-130.8, -117.1], [-86.2, -111.7], [21.2, -97.7], [87.7, -86], [126.1, -65.8], [144.2, -37], [155.1, -0.4], [155.9, 40.8], [144.9, 67.3], [122.2, 96.9], [92.5, 110.9], [57.2, 117.1], [19.6, 112.4], [-7, 103.9], [-30.6, 89.1], [-58, 75.1], [-79.1, 72], [-98.7, 72.7], [-96.4, 55.6], [-108.1, 40.8], [-127.7, 33.8], [-140.2, 37], [-148.1, 43.2], [-155.9, 41.6],
    [-154.3, 5.8], [-130.8, -0.4], [-101.1, -0.4], [-68.9, 6.6], [-32.9, 23.7], [-18.8, 37.7], [-9.4, 52.5], [15.7, 71.2], [47, 78.2], [78.4, 71.2], [96.4, 57.2], [108.1, 41.6], [113.6, 22.2], [115.2, -2.7], [108.1, -19.8], [97.2, -39.3], [71.3, -54.1], [44.7, -61.9], [12.5, -64.2], [-21.9, -65], [-50.9, -66.5], [-83, -69.6], [-115.2, -80.5], [-128.5, -86.8], [-141, -94.5], [-132.4, -103.1]],
  energy: [[-21.9, -22.8], [19.4, -25], [21.9, 22.8], [-19.4, 25]],
  arena: [[-46.7, -67], [50.5, -65.5], [47, 68], [-50.2, 66.5]],
  arenaAll: [[-46.7, -67], [50.5, -65.5], [47, 68], [2, 68], [2, 90], [-53, 90], [-53, 66.4]],
  leylaty: [[-70.3, -57.5], [65.9, -61.9], [70.3, 55.1], [-64.3, 61.9]],
  trio: [[-32.3, -8.4], [-29.8, -92.9], [35.2, -90.3], [-15.2, 92.9], [-35.2, 92.3]],
  hilton: [[-4.7, -5.9], [36.5, -47.9], [47.4, 42.1], [-47.4, 47.9]],
  waldorf: [[-42.8, -25.9], [41.8, -33.8], [42.8, 33.8], [28.2, 33.5], [19.4, 28.9], [-4, 7.2]],
};
/** the same corners pushed out by d metres on every side */
const grow = (P, d) => P.map((p, i) => { const a = at0(P[(i + P.length - 1) % P.length], p), b = at0(p, P[(i + 1) % P.length]), k = d / (1 + a.x * b.x + a.y * b.y); return [p[0] + (a.y + b.y) * k, p[1] - (a.x + b.x) * k]; });
/** a flat picture on a wall: s0 to s1 along it, h0 to h1 up, d out */
const face = (o, e, s0, s1, h0, h1, d, kind) => o.quad(e.at(s0, h0, d), e.at(s1, h0, d), e.at(s1, h1, d), e.at(s0, h1, d), kind);
/** a round-headed opening with a frame around it */
function arch(o, e, c, w, spring, kind, trim, d = 0.12) {
  const r = w / 2; o.sheet((s, t) => { const x = (s - 0.5) * w * 0.998; return e.at(c + x, t * (spring + Math.sqrt(Math.max(0, r * r - x * x))), d); }, 14, 1, kind, w, 0, spring + r);
  o.sheet((s, t) => { const g = Math.PI * (1 - s), R = r + t * 0.8; return e.at(c + Math.cos(g) * R, spring + Math.sin(g) * R, d + 0.28); }, 14, 1, trim, w * 1.6, 0, 0.8); for (const k of [-r - 0.8, r]) face(o, e, c + k, c + k + 0.8, 0, spring, d + 0.28, trim);
}
/** rows of windows, one in every bay of every floor */
function windows(o, p, q, { bay, floor, h0, rows, w, h, kind, edge = 1.5 }) { const e = at0(p, q), n = Math.max(1, Math.floor((e.L - edge * 2) / bay)), g = (e.L - n * bay) / 2; for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const s = g + (i + 0.5) * bay, y = h0 + j * floor; face(o, e, s - w / 2, s + w / 2, y, y + h, 0.1, kind); } }

/* ---------- Le Prestige: sandstone piers with tall dark shopfronts between, taller stone wings, a long glass vault ---------- */
function prestige() {
  const o = shape(), P = OUT.prestige, H = 11, S = K.PANEL(C.SAND); shell(o, P, H, S);
  const row = (p, q, wings) => {
    const e = at0(p, q), n = Math.floor(e.L / 9.6), k = e.L / n; for (let i = 0; i < n; i++) { const s = i * k; face(o, e, s + 1.3, s + k - 1.3, 0, 8.2, 0.12, K.PANE(C.DARK)); face(o, e, s + 1.3, s + k - 1.3, 6.6, 8.2, 0.2, K.PANEL(C.DARK)); box(o, p, q, s - 1.1, s + 1.1, 0.4, 1.1, 0, 9.2, S); } band(o, [p, q], 0, 0.5, H - 0.5, H + 0.1, K.PANEL(C.CREAM));
    for (const [c, w, out, h] of wings) { box(o, p, q, c - w / 2, c + w / 2, 14, out, 0, h, S, K.ROOF); const f = [e.at(c - w / 2, 0, out), e.at(c + w / 2, 0, out)].map(flat2), g = at0(...f); face(o, g, w * 0.2, w * 0.8, 0, h * 0.62, 0.15, K.PANE(C.DARK)); box(o, f[0], f[1], -0.6, w + 0.6, out + 14.6, 1, h, h + 0.7, K.PANEL(C.DARK), K.ROOF); }
  };
  row(P[1], P[2], [[34, 18, 9, 15], [98, 16, 8, 14.5], [164, 34, 11, 18], [230, 16, 8, 14.5], [296, 18, 9, 15]]); row(P[3], P[0], [[164, 26, 6, 15]]); row(P[0], P[1], [[42, 26, 6, 15]]); row(P[2], P[3], [[42, 26, 6, 15]]);
  barrel(o, [[-3, -26], [3, 39]], 14, H - 0.6, 8, K.VAULT); barrel(o, [[-8.6, -140], [-3.4, -28]], 5, H - 0.8, 3.4, K.VAULT); barrel(o, [[3.4, 41], [8.4, 146]], 5, H - 0.8, 3.4, K.VAULT);
  const e = at0(P[1], P[2]); sign(o, flat2(e.at(147, 0, 11)), flat2(e.at(181, 0, 11)), 17, 14.4, 15, 'لو بريستيج', 'Le Prestige', '#2b2118', 0.4); return { o, h: 14 };
}

/* ---------- Etoile: peach plaster, great round-headed shopfronts, a heavy cornice, little windows between pilasters and curved gables ---------- */
function etoile() {
  const o = shape(), P = OUT.etoile, H = 12.6, W = K.PANEL(C.PEACH), T = K.PANEL(C.TRIM); shell(o, P, H, W); P.forEach((p, i) => { const q = P[(i + 1) % P.length]; band(o, [p, q], 0, 0.6, H - 0.5, H + 0.2, T); if (i !== 7) windows(o, p, q, { bay: 6, floor: 1, h0: 9.4, rows: 1, w: 1.6, h: 1.7, kind: K.PANE(C.DARK) }); });
  const p = P[7], q = P[0], e = at0(p, q), n = 10, k = e.L / n; band(o, [p, q], 0, 1.1, 7.7, 8.5, T); band(o, [p, q], 0, 0.7, 7.3, 7.7, T); band(o, [p, q], 0, 0.9, H - 0.7, H + 0.4, T);
  for (let i = 0; i < n; i++) {
    const c = (i + 0.5) * k; for (const x of [-7.3, 7.3]) arch(o, e, c + x, 6.2, 3.5, K.PANE(C.DARK), T); face(o, e, c - 1.3, c + 1.3, 0, 4, 0.16, K.LOBBY); for (const x of [-1.9, 1.3]) box(o, p, q, c + x, c + x + 0.6, 0.2, 0.5, 0, 4.2, T); box(o, p, q, c - 2.4, c + 2.4, 0.2, 0.8, 4.2, 5, T);
    for (const x of [-9, -4.5, 0, 4.5, 9]) { face(o, e, c + x - 0.8, c + x + 0.8, 9.5, 11.2, 0.14, K.PANE(C.DARK)); face(o, e, c + x - 1.05, c + x + 1.05, 11.2, 11.45, 0.25, T); for (const y of [-1.5, 1.1]) box(o, p, q, c + x + y, c + x + y + 0.4, 0.1, 0.35, 8.5, H - 0.7, T); }
    const g = (s) => 2.3 * Math.sqrt(Math.max(0, 1 - (2 * s - 1) ** 2)) + 0.5; o.sheet((s, t) => e.at(c + (s - 0.5) * 11, H + t * g(s), 0.5), 16, 1, W, 11, H, H + 2.8); o.sheet((s, t) => e.at(c + (0.5 - s) * 11, H + t * g(s), -0.4), 16, 1, W, 11, H, H + 2.8); o.sheet((s, t) => e.at(c + (s - 0.5) * 11.6, H + g(s) + 0.35 * t, 0.95 - t * 0.02), 16, 1, T, 12, 0, 0.35); o.sheet((s, t) => e.at(c + (s - 0.5) * 11.6, H + g(s) + 0.35, 0.95 - t * 1.4), 16, 1, T, 12, 0, 1.4);
  }
  sign(o, p, q, 4.5 * k, H + 1.3, 6.5, 'مركز إيتوال', 'Etoile Center', '#4a2a18', 0.7); return { o, h: H + 1 };
}

/* ---------- Al Salama hospital: blue glass between white floors, two stone blocks, and a jutting crown of white fins ---------- */
function salamah() {
  const o = shape(), P = OUT.salamah, W = K.PANEL(C.WHITE), G = K.PANE(C.AZURE), F = [5.4, 9.4, 13.4, 17.4, 21.4], n = P.length, [se, ne] = P, nw = P[2], sw = P[n - 1];
  P.forEach((p, i) => { const q = P[(i + 1) % n], glass = i === 0 || i === 1 || i === n - 1; if (glass) { o.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], 5.4, q[1]], [p[0], 5.4, p[1]], K.LOBBY); o.quad([p[0], 5.4, p[1]], [q[0], 5.4, q[1]], [q[0], 21.4, q[1]], [p[0], 21.4, p[1]], G); for (const h of F) band(o, [p, q], -0.3, 1.3, h - 0.45, h + 0.45, W); } else { o.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], 21.4, q[1]], [p[0], 21.4, p[1]], W); windows(o, p, q, { bay: 4.2, floor: 4, h0: 6.4, rows: 4, w: 2.4, h: 1.8, kind: G }); } }); o.flat(P, 21.4, K.ROOF);
  const Q = [sw, se, ne, nw], B = grow(Q, 1), X = grow(Q, 4.4); B.forEach((p, i) => { const q = B[(i + 1) % 4], e = at0(p, q); o.quad([p[0], 21.4, p[1]], [q[0], 21.4, q[1]], [q[0], 29.6, q[1]], [p[0], 29.6, p[1]], G); });
  const fl = grow(Q, 3.4); o.block(fl, 20.9, 21.7, W); o.flat(fl, 20.9, W); o.block(grow(Q, 2.6), 25.2, 25.8, W); o.block(X, 29.6, 30.2, W); o.flat(X, 29.6, W); // floor, middle and the thin wide roof
  fl.forEach((p, i) => { const q = fl[(i + 1) % 4], L = at0(p, q).L; for (const [h0, h1, a] of [[21.7, 25.3, 0], [25.7, 29.6, 5]]) for (let s = 0.4, j = a; s < L - 0.6; j++) { box(o, p, q, s, s + 0.55, 0.9, 0, h0, h1, W); s += [1.3, 2.1, 1.3, 1.3, 2.7, 1.6, 1.3][(j * 5) % 7]; } });
  const e = at0(se, ne), slit = (s0, s1) => { box(o, se, ne, s0, s1, 0, 2.2, 4.6, 17.6, W); for (let r = 0; r < 3; r++) for (let s = s0 + 2, j = r; s < s1 - 2; s += 3.1, j++) if ((j * 7 + r * 3) % 5 && (r === 0 || Math.abs(s - 81) > 13)) { const w = (j * 3 + r) % 3 ? 0.7 : 1.4; face(o, e, s, s + w, 6 + r * 4, 8.6 + r * 4, 2.3, K.PANE(C.DARK)); } };
  slit(3, 52); slit(56, 108); for (const [a, b] of [[159, 161.6], [168.4, 171]]) box(o, se, ne, a, b, 0, 4.4, 0, 20, W); box(o, se, ne, 159, 171, 0, 4.4, 18.4, 21, W);
  for (let s = 4; s < e.L; s += 9.5) o.bar(e.at(s, 0, 0.9), e.at(s, 5.4, 0.9), 0.55, W); box(o, ne, nw, 3, 27, 0, 15, 5, 6.2, W); { const f = at0(ne, nw); for (const s of [5, 25]) o.bar(f.at(s, 0, 13.6), f.at(s, 5, 13.6), 0.6, W); }
  box(o, se, ne, 174, 193, -10, 11, 0, 4.4, W); sign(o, flat2(e.at(174, 0, 11)), flat2(e.at(193, 0, 11)), 9.5, 2.5, 13, 'مستشفى السلامة', 'Al Salama Hospital', '#1f6f78', 0.3); sign(o, se, ne, 81, 13, 22, 'مستشفى السلامة', 'Al Salama Hospital', '#1f6f78', 2.6);
  return { o, h: 21, solids: [[X, 30]] };
}

/* ---------- Auto Mall: a horseshoe of car showrooms, curved glass under a dark name band and a sand-coloured eave, with three drums ---------- */
function automall() {
  const o = shape(), P = OUT.automall, H = 10.4, n = P.length; shell(o, P, H, (i) => (i >= 24 && i < n - 1 ? null : K.PANEL(C.BEIGE)));
  const c = smooth(P.slice(24), 5), L = lengths(c).pop(); follow(o, c, 0, 6.6, K.PANE(C.TEALPALE), -0.4); follow(o, c, 6.6, 9.2, K.PANEL(C.DARK), 0.7, 0.5); band(o, c, -0.6, 0.9, 6.3, 6.7, K.PANEL(C.CREAM)); band(o, c, -0.6, 2.4, 9.2, H + 0.6, K.PANEL(C.SAND));
  for (let s = 5; s < L; s += 9) { const { p, n: m } = along(c, s); o.bar([p[0] + m[0] * 0.5, 0, p[1] + m[1] * 0.5], [p[0] + m[0] * 0.5, 6.4, p[1] + m[1] * 0.5], 0.28, K.METAL); }
  const drum = (e, m, r, h, dome) => { for (let y = 0; y < h - 3; y += 4) { o.turn(e, m, [[r, y], [r, y + 3]], K.PANE(C.DARK), 44); o.turn(e, m, [[r + 0.5, y + 3], [r + 0.5, y + 4]], K.PANEL(C.BEIGE), 44); } o.turn(e, m, [[r + 0.6, h - 1], [r + 1.4, h], [r + 1.4, h + 1.2], [r - 0.6, h + 1.2], [r - 0.6, h]], K.PANEL(C.BEIGE), 44); o.flat(ring(e, m, r - 0.5, 40), h + 0.1, K.ROOF); if (dome) o.turn(e, m, [[r * 0.42, h], [r * 0.42, h + 2], [r * 0.3, h + 4.4], [0.02, h + 5.6]], K.PANEL(C.CREAM), 28); return [ring(e, m, r, 20), h + 1]; };
  const D = [drum(-123, 66.5, 28, 23), drum(-149, -115, 22, 27, true), drum(141, 26, 21, 23)];
  const pod = (e, m, a, b, h) => { const R = ring(0, 0, 1, 36).map(([x, y]) => [e + x * a, m + y * b]); R.forEach((p, i) => { const q = R[(i + 1) % 36]; o.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], h - 2.4, q[1]], [p[0], h - 2.4, p[1]], K.PANE(C.TEALPALE), undefined, 0, h - 2.4, i * a * 0.17); }); const E = grow(R, 1.2); o.block(E, h - 2.4, h, K.PANEL(C.SAND), K.ROOF); o.flat(E, h - 2.4, K.PANEL(C.SAND)); return [R, h]; };
  const I = [pod(62, 20, 22, 23, 8.6), pod(15, 10, 17, 20, 8), pod(42, -24, 16, 8, 7)];
  const a = P[24], u = P[23]; sign(o, u, a, 18, 8, 19, 'أوتو مول', 'Auto Mall', '#4a3420', 0.5);
  return { o, h: 11, solids: [...D, ...I], out: [[-172, -139], [-86.2, -114], [21.2, -99], [87.7, -87], [126.1, -67], [146, -37], [163, 5], [163, 46], [146, 69], [122.2, 98], [92.5, 112], [57.2, 118], [19.6, 114], [-7, 105], [-58, 82], [-94, 78], [-108, 94], [-138, 94], [-157, 62]] };
}

/* ---------- Ministry of Energy: a deep blue glass box held above a dark open ground floor, and the teal round-ended building behind ---------- */
function energy() {
  const o = shape(), P = OUT.energy, B = grow(P, 1.6), G = K.PANE(C.NAVY); o.block(grow(P, -2.5), 0, 5, K.PANEL(C.DARK), null); o.flat(B, 5, K.PANEL(C.DARK)); B.forEach((p, i) => { const q = B[(i + 1) % 4], hi = 36.5; o.quad([p[0], 5, p[1]], [q[0], 5, q[1]], [q[0], hi, q[1]], [p[0], hi, p[1]], G); band(o, [p, q], -0.6, 0.1, hi - 0.4, hi + 0.3, G); });
  const R = grow(P, 1); R.forEach((p, i) => { const q = R[(i + 1) % 4]; o.quad([q[0], 33, q[1]], [p[0], 33, p[1]], [p[0], 36.2, p[1]], [q[0], 36.2, q[1]], K.PANEL(C.GREY)); });
  P.forEach((p, i) => { const e = at0(p, P[(i + 1) % 4]); for (let s = 1.5; s < e.L; s += 8) o.bar(e.at(s, 0, -0.6), e.at(s, 5, -0.6), 0.5, K.PANEL(C.GREY)); }); o.flat(B, 33.6, K.ROOF); o.block([[-11, -9], [9, -10], [10, 10], [-10, 11]], 33.6, 38.6, K.PANEL(C.GREY));
  sign(o, B[0], B[1], 20, 25, 15, 'وزارة الطاقة', 'Ministry of Energy', '#ffffff', 0.35); sign(o, B[1], B[2], 32, 30, 13, 'وزارة الطاقة', 'Ministry of Energy', '#ffffff', 0.35);
  const T = [[10.8, 12.3], [10.9, 13.5], [13.6, 13.4], [16, 12.1], [19.7, 8], [20.4, 1.2], [19.1, -2.4], [19.1, -5], [21.8, -5.2], [21.2, -13.2], [15.2, -12.8], [15.4, -8.8], [9.9, -8.8], [9.9, -4.8], [-7.8, -4.8], [-7.8, -7], [-10, -7], [-10, -8.8], [-14.9, -8.8], [-14.9, -13.5], [-21.8, -13.5], [-21.4, -0.8], [-16.7, -0.7], [-17.1, 4.8], [-14.8, 8.9], [-15.6, 10.1], [-10.7, 13.2], [-6.2, 13], [-3.5, 8.3], [7.7, 7.8]].reverse().map(([x, y]) => [x - 42.1, y + 21.2]);
  o.block(T, 0, 22, K.PANE(C.TEAL)); T.forEach((p, i) => { const q = T[(i + 1) % T.length]; if (at0(p, q).L > 1) for (let h = 4; h < 23; h += 3.6) band(o, [p, q], 0, 0.35, h - 0.25, h + 0.25, K.PANEL(C.SEA)); });
  return { o, h: 5, solids: [[B, 36], [T, 22]], out: [[-65, 6], [-21.9, -22.8], [19.4, -25], [21.9, 22.8], [-19.4, 36], [-60, 36]] };
}

/* ---------- Leylaty halls: plain stone halls behind a garden, a square portal and a dome ---------- */
function leylaty() {
  const o = shape(), S = K.PANEL(C.CREAM), A = [[-19, -54], [54, -56], [57, 45], [-15, 48]]; shell(o, A, 13, S); A.forEach((p, i) => { const q = A[(i + 1) % 4]; band(o, [p, q], -0.3, 0.6, 12.3, 13.2, S); });
  const p = [-31, 15], q = [-32, -17], e = at0(p, q); box(o, p, q, 0, 32, 16, 0, 0, 17, S, K.ROOF); face(o, e, 5.5, 26.5, 0, 13, 0.1, K.PANEL(C.BROWN)); for (const [a, b] of [[2.5, 6], [26, 29.5]]) box(o, p, q, a, b, 0, 3.4, 0, 14.6, S); box(o, p, q, 2.5, 29.5, 0, 3.4, 12.6, 15.6, S); for (let s = 7; s < 26; s += 2.4) o.bar(e.at(s, 0, 0.5), e.at(s, 12.6, 0.5), 0.16, K.PANEL(C.GOLD));
  const D = Array.from({ length: 10 }, (_, i) => [Math.cos(i / 9 * Math.PI / 2) * 11 + 0.02, 17 + Math.sin(i / 9 * Math.PI / 2) * 9.6]); o.turn(-5, -1, [[12, 12], [12, 17], [11, 17]], S, 40); o.turn(-5, -1, D, K.RIB(C.BEIGE), 40, 44);
  sign(o, p, q, 16, 14.1, 9, 'ليلتي', 'Leylaty', '#3a2a1c', 3.6); return { o, h: 13, walls: A, solids: [[ring(-5, -1, 12, 16), 25], [[[-46, -17], [-15, -17], [-15, 15], [-46, 15]].map(([x, y]) => [Math.max(x, -36), y]), 17]] };
}

/* ---------- Trio Boulevard: a dark glass office block in a golden frame, and a low row of shops under a floating roof ---------- */
function trio() {
  const o = shape(), P = OUT.trio, S = K.PANEL(C.SAND), G = K.PANEL(C.GOLD), D = K.PANE(C.DARK), p = P[2], q = P[3], e = at0(p, q), H = 10; shell(o, P, H, S);
  const n = 17, k = (e.L - 50) / n; for (let i = 0; i < n; i++) { const s = 49 + i * k; face(o, e, s + 1, s + k - 1, 0, 7.6, 0.12, D); box(o, p, q, s - 0.9, s + 0.9, 0.3, 1, 0, 9, S); } box(o, p, q, 84, 128, 20, 6, 11.4, 12.4, K.PANEL(C.DARK)); for (let s = 87; s < 128; s += 9.5) o.bar(e.at(s, 0, 4.6), e.at(s, 11.4, 4.6), 0.4, K.PANEL(C.DARK));
  box(o, p, q, 5, 47, 29, 1, 0, 40, D, K.ROOF); for (let h = 11; h < 39; h += 3.7) box(o, p, q, 5, 47, 29.3, 1.3, h, h + 0.35, K.PANEL(18));
  box(o, p, q, 5, 24, 0, 2.6, 6.6, 9.8, G); box(o, p, q, 5, 11, 0, 2.6, 6.6, 42, G); box(o, p, q, 18.5, 24, 0, 2.6, 6.6, 36, G); box(o, p, q, 5, 24, 0, 2.6, 33.4, 42, G); box(o, p, q, 24, 48, 0, 2.6, 38.6, 42, G); box(o, p, q, 46.4, 48, 0, 2.6, 6.6, 42, G); box(o, p, q, 4.4, 5.6, 29.5, 1, 38.6, 42, G); box(o, p, q, 4.4, 5.6, 29.5, -27.5, 6.6, 42, G); box(o, p, q, 47, 48, 29.5, 1, 7, 42, G);
  sign(o, p, q, 35.5, 8, 17, 'تريو بوليفارد', 'Trio Boulevard', '#ffffff', 1.6); sign(o, p, q, 106, 10.2, 18, 'تريو بوليفارد', 'Trio Boulevard', '#4a3018', 1.3); return { o, h: 11, solids: [[[e.at(5, 0, 2), e.at(48, 0, 2), e.at(48, 0, -29), e.at(5, 0, -29)].map(flat2), 42]] };
}

/* ---------- Abadi Al Johar Arena: one great hall in a thin gold frame; along the road dark glass, pierced stone, tall screens and ten numbered doors ---------- */
function arena() {
  const o = shape(), P = OUT.arena, H = 26, p = P[3], q = P[0], e = at0(p, q), L = e.L, S = K.PANEL(C.BEIGE), D = K.PANE(C.DARK), G = K.PANEL(C.GOLD), F = K.RIB(C.DARK), W = K.PANEL(C.WHITE);
  [[P[0], P[1], K.RIB(C.BEIGE)], [P[1], P[2], K.PANEL(C.GREY)], [P[2], P[3], K.PANEL(C.GREY)]].forEach(([a, b, k]) => { o.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], H, b[1]], [a[0], H, a[1]], k); band(o, [a, b], 0, 0.4, H - 0.6, H + 0.3, W); }); o.flat(P, H - 0.8, W);
  for (let i = 1; i < 8; i++) { const x = mix(P[0][0], P[1][0], i / 8), y = mix(P[3][0], P[2][0], i / 8); o.bar([x, H - 0.7, -66], [y, H - 0.7, 66], 0.18, K.PANEL(C.GREY)); }
  const n = (s0, s1, k, d = 0, h0 = 0, h1 = H) => face(o, e, s0, s1, h0, h1, d, k), M = L / 2;
  n(0, 14.4, F); n(26, 37, F); n(37, 49, K.PERF(0), 0.5); n(49, L - 49, D); n(L - 49, L - 37, K.PERF(0), 0.5); n(L - 37, L - 26, F); n(L - 14.4, L - 6.3, K.PERF(0), 0.5); n(L - 6.3, L, F);
  for (const s of [14.4, L - 26]) { box(o, p, q, s, s + 11.6, 0.2, 0.9, 3.4, H - 1.4, K.PANEL(C.DARK)); n(s + 0.3, s + 11.3, K.SCREEN, 1, 3.7, H - 1.7); }
  // the doors in blocks of stone a third of the wall high
  const door = (s0, s1, at) => { box(o, p, q, s0, s1, 0.2, 1.6, 0, 8.4, S, S); at.forEach(([s, no]) => { n(s - 1.5, s + 1.5, K.LOBBY, 1.7, 0, 5.2); sign(o, p, q, s, 6.8, 3, '', String(no), '#ffffff', 1.75); }); };
  door(2, 9, [[5.5, 1]]); door(27, 36, [[29.4, 2], [33.6, 3]]); door(49.6, 56, [[52.6, 4]]); door(M - 7, M + 7, [[M - 3.8, 5], [M + 3.8, 6]]); door(L - 56, L - 49.6, [[L - 52.6, 7]]); door(L - 36, L - 27, [[L - 33.6, 8], [L - 29.4, 9]]); door(L - 6, L - 1.4, [[L - 3.7, 10]]);
  sign(o, p, q, M, 17.6, 26, 'عبادي الجوهر أرينا', 'Abadi Al Johar Arena', '#ffffff', 0.35);
  box(o, p, q, -0.6, L + 0.6, 1, 2, H - 1.1, H + 0.5, G); for (const s of [-0.6, L - 0.6]) box(o, p, q, s, s + 1.2, 1, 2, 0, H, G); n(1, L - 1, K.LAMP, 1.4, H - 1.35, H - 1.12);
  const A = [[-53, 66.6], [2, 68], [2, 90], [-53, 90]]; o.block(A, 0, 14, K.PANEL(C.GREY), W);
  return { o, h: H, solids: [[A, 14]], out: OUT.arenaAll };
}

/* ---------- the Globe roundabout: a ball of glass in a net of ribs on a blue foot, on a mound laid with triangles, flags round it ---------- */
function globe() {
  // the ball is published as 600 square metres of glass, so about 13.8 m across (mideastposts.com/?p=22096); okaz.com.sa gives 13 m for its height. Foot, mound and flags are estimates
  const o = shape(), R = 6.9, U = 4.2, h = (r) => U * Math.cos(Math.min(1, r / 44) * Math.PI / 2) ** 1.3 + 0.12, c = U + 2.6 + R, n = 28, m = 9, rr = (j) => 4 + 40 * (j / m) ** 1.12;
  o.turn(0, 0, [[47.5, 0.05], [47.5, 0.35], [44, 0.36]], K.PANEL(C.PEACH), 64);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = (i + (j % 2) / 2) / n * Math.PI * 2, w = Math.PI / n, P = (r, g) => [Math.cos(g) * r, h(r), Math.sin(g) * r], r0 = rr(j), r1 = rr(j + 1); // seen from above: anticlockwise
    const z = 0.03 * w; o.quad(P(r0, a - z), P(r1, a - w), P(r1, a + w), P(r0, a + z), K.PANEL(28), 4, 12, 16); o.quad(P(r0, a + z), P(r1, a + w - z), P(r1, a + w + z), P(r0, a + 2 * w - z), K.PANEL(C.CREAM), 4, 12, 16); } // a corner drawn to a point has no direction to be lit from
  o.flat(ring(0, 0, 4.2, 28), U + 0.12, K.PANEL(C.CREAM));
  o.turn(0, 0, [[3.4, U], [2.5, U + 1.5], [2.7, U + 3.4]], K.PANEL(C.AZURE), 24);
  o.sheet((s, t) => { const a = s * Math.PI * 2, b = (t - 0.5) * Math.PI, r = Math.max(0.01, Math.cos(b)) * R; return [Math.cos(a) * r, c + Math.sin(b) * R, Math.sin(a) * r]; }, 72, 36, K.GLOBE, 360, 10, 190);
  for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * Math.PI * 2, x = Math.cos(a) * 45.6, y = Math.sin(a) * 45.6; o.bar([x, 0, y], [x, 13, y], 0.12, K.METAL); o.sheet((s, t) => [x + s * 3, 9.9 + t * 2 - s * 0.4, y - s * 2.1 + Math.sin(s * 5 + i) * 0.35], 6, 1, K.PANEL(21), 3.6, 14, 16); }
  return { o, h: 1, walls: ring(0, 0, 40, 24), out: ring(0, 0, 47, 24), solids: [[ring(0, 0, R + 0.5, 14), c + R]] };
}

/** a hotel of stone with a deep window in every room */
function hotel(P, { tall, floor, bay, wall, crown, w, h, base }) {
  const o = shape(), W = K.PANEL(wall), T = K.PANEL(crown), rows = Math.floor((tall - base - 6) / floor); o.block(P, 0, tall, W, K.ROOF);
  P.forEach((p, i) => { const q = P[(i + 1) % P.length], e = at0(p, q); windows(o, p, q, { bay, floor, h0: base + 1, rows, w, h, kind: K.PANE(C.DARK) }); for (let j = 0; j <= rows; j++) band(o, [p, q], 0, 0.45, base + 0.25 + j * floor, base + 0.85 + j * floor, T, T); face(o, e, 1.5, e.L - 1.5, tall - 4.4, tall - 2.4, 0.14, K.PANEL(C.BROWN)); band(o, [p, q], 0, 0.9, tall - 0.8, tall + 0.5, T); });
  { const m = [0, 1].map((k) => P.reduce((a, p) => a + p[k], 0) / P.length); o.block(P.map((p) => p.map((v, k) => m[k] + (v - m[k]) * 0.72)), tall, tall + 4, W, K.ROOF); } return o;
}
function hilton() {
  const P = OUT.hilton, o = hotel(P, { tall: 64, floor: 3.55, bay: 4.7, wall: C.ROSE, crown: C.TRIM, w: 3.1, h: 2.3, base: 8 }), S = K.PANEL(C.ROSE);
  for (const [p, q] of [[P[3], P[0]], [P[0], P[1]]]) { box(o, p, q, 2, at0(p, q).L - 2, 0, 11, 0, 9, S, K.ROOF); const f = [at0(p, q).at(2, 0, 11), at0(p, q).at(at0(p, q).L - 2, 0, 11)].map(flat2), e = at0(...f); for (let s = 5; s < e.L - 3; s += 7.6) arch(o, e, s, 4.2, 4.2, K.PANE(C.DARK), K.PANEL(C.TRIM)); band(o, f, 0, 0.7, 8.4, 9.3, K.PANEL(C.TRIM)); }
  sign(o, P[0], P[1], 34, 60.9, 22, 'جدة هيلتون', 'Jeddah Hilton', '#ffffff', 1.1); sign(o, P[3], P[0], 34, 60.9, 22, 'جدة هيلتون', 'Jeddah Hilton', '#ffffff', 1.1); return { o, h: 64 };
}
function waldorf() {
  const P = OUT.waldorf, o = hotel(P, { tall: 48, floor: 3.7, bay: 5.4, wall: C.BEIGE, crown: C.CREAM, w: 2.4, h: 2.2, base: 7 }); sign(o, P[5], P[0], 25, 44.7, 21, 'والدورف أستوريا', 'Waldorf Astoria', '#ffffff', 1.1); return { o, h: 48 };
}

/** from: the compass side its front is best seen from */
const M = (id, name, en, lng, lat, from, build) => ({ id, name, en, lng, lat, from, mall: true, make() { const { o, h, solids = [], walls = OUT[id], out = OUT[id] } = build(); return { o, solids: [[walls, h], ...solids], clear: offset([...out, out[0]], 5).slice(0, -1) }; } });

export const KINGS = [
  M('prestige', 'لو بريستيج', 'Le Prestige', 39.1250074, 21.5656351, 90, prestige),
  M('etoile', 'مركز إيتوال', 'Etoile Center', 39.1274925, 21.5757834, 265, etoile),
  M('salamah', 'مستشفى السلامة', 'Al Salama Hospital', 39.1145932, 21.6226037, 55, salamah),
  M('automall', 'أوتو مول', 'Auto Mall', 39.1135333, 21.6488201, 265, automall),
  M('energy', 'وزارة الطاقة', 'Ministry of Energy', 39.1240973, 21.554822, 130, energy),
  M('leylaty', 'قاعة ليلتي', 'Leylaty', 39.1270215, 21.5645116, 265, leylaty),
  M('trio', 'تريو بوليفارد', 'Trio Boulevard', 39.1216191, 21.5966806, 110, trio),
  M('hilton', 'جدة هيلتون', 'Jeddah Hilton', 39.1087934, 21.604627, 220, hilton),
  M('waldorf', 'والدورف أستوريا', 'Waldorf Astoria', 39.1088417, 21.6035777, 300, waldorf),
  M('arena', 'مسرح عبادي الجوهر (بنش مارك)', 'Abadi Al Johar Arena (Benchmark)', 39.11146, 21.68015, 265, arena),
  M('globe', 'دوار الكرة الأرضية', 'Globe Roundabout', 39.110743, 21.664685, 200, globe),
];
