import { clamp, mix } from './geo.js';
import { K, shape, rect } from './shape.js';

/* Jeddah's malls and named centres, each built on its real outline and dressed after published photographs. Nothing here is measured, traced or copied from Google.
   Outlines: OpenStreetMap (ODbL). Roofs: the satellite picture the map already shows.
   Looked at, never copied: Stars Avenue (midad real estate, jamed, sixteen-nine.net), SOUL'S (a photograph the owner sent, and the satellite picture; its place from jeddahnight.com),
   Red Sea Mall (batley partners, en.wikipedia.org/wiki/Red_Sea_Mall), Mall of Arabia (lynx contracting, echo architecture, dormakaba), Al Andalus, Al Salaam,
   Jeddah Park (alucopanel middle east, premco), Aziz, U Walk (its page in Google Maps, seen 29 December 2026; abp contractors, echo architecture; paths, beds, pool and trees judged by eye from the satellite picture), Serafi, Haifaa, Flamingo (alucopanel middle east), Roshan (alumatec),
   The Village (hamat), Boulevard KSA (photographs on its page in Google Maps, seen 29 December 2026; outline judged by eye from the satellite picture), Centrepoint, Jeddah Super Dome (210 m wide, 46 m high: en.wikipedia.org/wiki/Jeddah_Super_Dome), Sail Tower (264 m: OpenStreetMap; alumco),
   Al Rahmah Mosque (commons.wikimedia.org/wiki/Category:Al-Rahmah_Mosque; 52 small domes: en.wikipedia.org/wiki/Al-Rahmah_Mosque), Al Jawharah stadium (arup), Jeddah Municipality
   (commons.wikimedia.org/wiki/File:Jeddah_city_hall.jpg), Islamic Development Bank (commons.wikimedia.org/wiki/Category:Islamic_Development_Bank_headquarters; 107 m, 22 floors: structurae).
   Everything else is an estimate read off those pictures: heights, colours, and where along a wall a gate or a sign stands. */

/** colours of the list in the shader */
export const C = { BEIGE: 0, WHITE: 1, GREY: 2, DARK: 3, ROSE: 4, ORANGE: 5, RED: 6, SAND: 7, RUST: 8, CREAM: 9, BROWN: 10, TEAL: 11, BLUE: 12, TEALPALE: 13, WOOD: 14, YELLOW: 15, TERRA: 16, SEA: 30, NAVY: 31, AZURE: 32, PEACH: 33, TRIM: 34, GOLD: 35 };

/** outlines in metres around the middle of each place, east then north, anticlockwise */
const OUT = {
  stars: [[-178.6,111.9],[-179.6,62.4],[-174.5,62.3],[-174.6,39.7],[-182.4,39.7],[-182.5,26.9],[-176.1,26.9],[-176.3,3.4],[-182.0,3.4],[-183.6,-27.0],[-186.8,-27.5],[-183.6,-42.1],[-172.2,-62.0],[-166.9,-70.0],[-153.9,-82.3],[-136.5,-93.7],[-115.5,-102.2],[-64.4,-103.3],[-64.3,-100.7],[-53.4,-100.9],[-51.0,-103.7],[-37.1,-104.3],[-34.2,-101.6],[-34.4,-97.5],[-28.7,-100.3],[25.8,-101.4],[25.8,-99.2],[27.6,-99.3],[31.2,-101.5],[32.5,-106.9],[44.4,-102.9],[46.4,-103.0],[46.3,-107.0],[71.6,-107.5],[71.7,-103.5],[129.8,-104.6],[129.7,-111.0],[176.3,-111.9],[177.2,-58.7],[184.2,-59.0],[186.8,-54.9],[179.3,-49.3],[130.7,-46.6],[130.7,-48.2],[114.0,-48.4],[67.2,-46.1],[67.1,-48.1],[-4.4,-45.7],[-4.3,-43.6],[-18.6,-43.1],[-18.7,-45.2],[-87.6,-43.0],[-87.5,-41.3],[-123.2,-38.9],[-128.7,-32.9],[-124.7,-25.7],[-117.6,-27.0],[-116.9,7.1],[-119.3,7.1],[-119.2,12.2],[-124.2,12.4],[-122.3,56.4],[-115.5,56.1],[-114.5,77.3],[-122.5,76.8],[-121.0,109.9],[-171.7,111.8]],
  redsea: [[-181.5,87.0],[-154.8,39.5],[-106.5,-23.4],[-162.0,-88.0],[-34.9,-187.9],[17.3,-117.8],[61.7,-139.3],[98.9,-151.5],[140.5,-159.7],[179.4,-163.1],[195.9,22.6],[179.9,65.7],[147.6,116.6],[102.6,157.5],[69.4,174.7],[9.9,187.9],[-40.5,174.8],[-195.9,122.3]],
  arabia: [[179.4,-146.6],[170.9,145.8],[104.3,146.6],[73.2,126.0],[-41.2,127.4],[-78.4,115.3],[-121.2,91.5],[-151.5,57.1],[-170.6,26.0],[-179.4,-9.4],[-170.9,-19.9],[-168.2,-140.4]],
  andalus: [[-125.5,202.0],[-201.1,138.4],[-161.1,98.6],[-219.4,40.6],[-14.9,-155.5],[-8.8,-148.9],[17.8,-173.2],[91.3,-176.4],[100.5,-175.3],[111.2,-161.4],[118.4,-170.1],[112.8,-177.6],[133.0,-196.5],[138.5,-189.2],[149.9,-202.0],[164.7,-197.0],[183.4,-186.4],[192.2,-179.1],[200.0,-168.6],[212.5,-153.6],[219.4,-139.2],[185.1,-80.4],[173.4,-64.3],[104.8,-7.4],[69.8,17.4],[45.6,30.1],[49.8,35.4],[20.9,62.5],[15.9,59.7],[-2.7,91.5],[-25.8,119.4],[-83.0,180.4],[-87.1,178.5],[-109.9,194.0]],
  salaam: [[-187.7,185.2],[0.4,-77.6],[-11.0,-84.6],[-14.0,-97.2],[-11.1,-103.4],[-0.3,-109.4],[7.9,-110.6],[19.1,-105.5],[47.8,-202.3],[64.6,-196.4],[71.6,-224.2],[173.3,-201.2],[181.0,-163.7],[149.7,-53.8],[159.1,120.0],[182.8,119.0],[187.7,200.3],[112.9,207.6],[111.8,195.9],[-158.8,224.2]],
  park: [[-53.7,15.0],[-192.3,-10.5],[-180.2,-75.2],[-15.2,-44.9],[-13.8,-52.5],[115.5,-28.8],[110.8,-3.6],[192.3,11.3],[180.4,75.0],[138.5,67.4],[95.7,73.5],[49.3,75.2],[11.3,62.6],[-23.1,45.9],[-52.6,28.3],[-51.1,24.9],[-54.4,18.9]],
  aziz: [[-76.3,-153.1],[148.8,-81.2],[112.3,34.7],[139.0,43.2],[135.4,49.3],[137.2,56.0],[139.6,61.4],[147.7,64.7],[123.1,140.4],[112.3,139.4],[106.7,143.3],[102.0,153.1],[-148.8,74.3]],
  uwalk: [[248.3,26.4],[168.1,31.8],[169.0,20.7],[160.0,16.2],[103.4,37.2],[28.8,52.9],[-32.7,58.6],[-63.2,54.5],[-186.1,27.8],[-201.8,44.0],[-244.4,45.6],[-248.3,-37.4],[-217.5,-38.7],[-216.4,-26.3],[-116.9,-1.2],[-83.1,3.2],[-51.8,6.7],[12.6,5.7],[42.6,-0.3],[133.5,-26.9],[167.6,-43.4],[166.0,-50.1],[180.0,-58.0],[193.1,-58.6],[213.5,-55.2],[224.7,-44.7]],
  serafi: [[-144.0,15.5],[-136.0,-52.5],[-61.5,-42.6],[-58.2,-52.5],[-51.6,-55.5],[-24.7,-51.0],[-11.6,-36.6],[144.0,-13.4],[133.5,55.5],[67.5,47.4],[68.4,36.8],[-64.9,15.5],[-66.7,26.2]],
  haifaa: [[85.9,110.8],[58.5,95.2],[18.5,62.0],[-13.7,41.1],[-62.2,25.1],[-120.4,14.9],[-115.7,2.7],[-121.5,0.6],[-213.0,-33.7],[-173.1,-138.8],[-84.4,-106.2],[-9.9,-67.7],[9.6,-60.1],[10.1,-57.5],[56.3,-52.4],[213.0,6.0],[163.3,138.8]],
  flamingo: [[-88.8,78.6],[-83.1,15.8],[-70.8,-59.7],[-50.8,-116.9],[-34.4,-140.9],[-17.4,-134.7],[-2.1,-145.4],[31.3,-143.9],[62.1,-135.2],[79.0,-133.2],[88.8,-120.4],[81.1,-101.6],[76.5,-75.5],[57.0,-34.7],[64.7,-20.4],[51.3,-16.8],[52.9,6.1],[45.7,24.5],[53.9,25.5],[39.0,44.4],[45.2,90.3],[40.5,131.2],[29.2,145.4],[8.7,139.8],[-39.0,132.7],[-59.0,117.9],[-64.2,107.2],[-84.7,107.2]],
  roshan: [[89.9,181.6],[81.0,180.5],[82.1,160.6],[92.1,159.5],[91.0,124.2],[57.7,120.9],[40.0,97.7],[41.1,82.2],[25.5,62.4],[11.1,73.4],[-21.1,46.9],[-85.5,-53.5],[-96.6,-99.9],[-82.1,-108.7],[-94.4,-133.0],[-113.2,-138.5],[-123.2,-166.1],[-111.0,-198.1],[4.4,-160.6],[35.5,-142.9],[64.4,-125.3],[92.1,-80.0],[99.9,-44.7],[101.0,-18.2],[98.8,16.0],[118.8,20.4],[123.2,51.3],[118.8,198.1],[88.8,197.0]],
  village: [[194.0,168.9],[-255.7,5.1],[-224.2,-79.7],[-188.9,-146.2],[-184.8,-168.7],[-178.0,-174.0],[215.6,-25.7],[248.1,15.2],[255.7,34.9],[251.4,51.8],[246.7,63.4],[251.7,75.8],[243.7,100.4],[235.0,106.2],[231.0,105.6],[228.6,123.0],[211.9,167.1],[207.1,166.8],[204.5,174.0]],
  oppa: [[21.9,96.2],[-51.5,84.2],[-24.8,-96.2],[51.5,-82.9]],
  souls: [[-30.8,-23.2],[30.6,-25.6],[30.8,24.2],[-30.3,25.6]],
  rahma: [[-1.1,20.7],[-15.3,14.2],[-20.6,0.4],[-17.7,-6.4],[-12.0,-16.5],[-3.9,-20.1],[3.6,-20.7],[12.5,-16.9],[19.1,-10.1],[20.6,-1.3],[16.8,9.6],[12.5,15.3]],
  jawhara: [[138.8,-0.5],[136.2,25.2],[129.5,44.3],[120.5,63.2],[106.2,83.1],[87.9,99.0],[68.1,114.5],[36.9,128.5],[-0.2,134.5],[-32.5,132.6],[-60.2,125.0],[-83.7,110.8],[-107.3,89.6],[-122.5,69.7],[-133.2,46.2],[-138.8,16.7],[-136.4,-17.0],[-127.2,-44.3],[-114.5,-68.3],[-98.7,-89.9],[-80.3,-104.4],[-61.3,-114.7],[-35.0,-127.4],[-7.7,-132.1],[19.8,-134.5],[48.1,-126.7],[75.3,-116.0],[97.0,-99.1],[114.8,-78.1],[128.0,-54.0],[136.1,-27.8]],
  jawharaIn: [[37.4,59.5],[10.0,69.8],[-11.1,71.2],[-29.1,68.4],[-45.7,60.9],[-59.6,50.5],[-69.9,37.4],[-76.0,17.9],[-75.1,-5.4],[-69.1,-26.3],[-54.4,-44.9],[-37.7,-56.1],[-15.9,-65.6],[4.8,-72.0],[22.6,-73.3],[41.5,-67.5],[56.1,-57.1],[69.2,-43.8],[76.1,-31.4],[80.3,-10.7],[79.7,14.0],[71.3,30.4],[59.4,44.8]],
  amana: [[-0.3,62.8],[-63.6,7.8],[-4.7,-59.4],[-2.1,-57.0],[2.7,-62.8],[14.4,-51.5],[20.6,-54.5],[28.1,-55.2],[35.1,-53.1],[41.5,-48.6],[46.2,-42.9],[48.4,-37.2],[49.3,-30.8],[48.1,-24.0],[63.6,-9.0]],
  blvd: [[-44,-55.8],[17,-59],[40,-57],[45,-46],[45,45],[44,54],[23,56],[-38.2,58.5]],
};

export const at0 = (p, q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), x = (q[0] - p[0]) / L, y = (q[1] - p[1]) / L; return { L, x, y, at: (s, h, d = 0) => [p[0] + x * s + y * d, h, p[1] + y * s - x * d] }; }; // s metres along the edge, d metres out from the building
export const flat2 = (v) => [v[0], v[2]];
const lerp2 = (p, q, t) => [mix(p[0], q[0], t), mix(p[1], q[1], t)];
/** the same line moved out by d */
export const offset = (pts, d) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] + (b[1] - a[1]) / l * d, p[1] - (b[0] - a[0]) / l * d]; });
/** a flowing curve through the points */
export const smooth = (p, n = 6) => { const out = []; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n; out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); } } out.push(p[p.length - 1]); return out; };
export const lengths = (p) => { const l = [0]; for (let i = 1; i < p.length; i++) l.push(l[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return l; };
/** a point and the outward direction a given way along a line */
export const along = (p, s) => { const l = lengths(p); let i = 1; while (i < p.length - 1 && l[i] < s) i++; const e = at0(p[i - 1], p[i]); return { p: flat2(e.at(s - l[i - 1], 0)), n: [e.y, -e.x], r: [e.x, e.y] }; };
/** a wall that follows a line; lean moves its head outward */
export function follow(o, pts, h0, h1, kind, d = 0, lean = 0) {
  const a = offset(pts, d), b = offset(pts, d + lean), l = lengths(a); // one sheet, so that a curve is lit as a curve
  const n = pts.length - 1; o.sheet((s, t) => { const i = Math.min(n, Math.round(s * n)); return [mix(a[i][0], b[i][0], t), mix(h0, h1, t), mix(a[i][1], b[i][1], t)]; }, n, 1, kind, l[n], h0, h1);
}
/** a solid strip that follows a line, from d0 to d1 metres out */
export const band = (o, pts, d0, d1, h0, h1, kind, top = kind) => { const poly = [...offset(pts, d1), ...offset(pts, d0).reverse()]; o.block(poly, h0, h1, kind, top); o.flat(poly, h0, kind); };
/** a box set on an edge: from s0 to s1 metres along it, back metres in and out metres out */
export const box = (o, p, q, s0, s1, back, out, h0, h1, kind, top = kind) => { const e = at0(p, q), poly = [e.at(s0, 0, out), e.at(s1, 0, out), e.at(s1, 0, -back), e.at(s0, 0, -back)].map(flat2); o.block(poly, h0, h1, kind, top); return poly; };
/** walls all round, a low parapet, and the roof as the satellite sees it */
export function shell(o, P, h, kind) { P.forEach((p, i) => { const k = typeof kind === 'function' ? kind(i) : kind; if (k === null) return; const q = P[(i + 1) % P.length]; o.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], h, q[1]], [p[0], h, p[1]], k); }); o.top(P, h - 1.1); }
/** a lens-shaped vault between two points */
export const spindle = (o, A, B, w, h0, h, kind, nu = 24) => { const e = at0(A, B); o.sheet((s, t) => { const k = Math.sin(Math.PI * clamp(s, 0.004, 0.996)), g = t * Math.PI; return e.at(s * e.L, h0 + Math.sin(g) * h * k, Math.cos(g) * w * k); }, nu, 10, kind, e.L, 0, w * 3); };
/** a half-round vault along a line */
export const barrel = (o, pts, r, h0, h, kind) => { const l = lengths(pts), n = pts.length - 1, A = Array.from({ length: 9 }, (_, j) => offset(pts, Math.cos(j / 8 * Math.PI) * r)); o.sheet((s, t) => { const i = Math.round(s * n), j = Math.round(t * 8), p = A[j][i]; return [p[0], h0 + Math.sin(j / 8 * Math.PI) * h, p[1]]; }, n, 8, kind, l[n], 0, r * 3); };
export const ring = (e, n, r, m = 32, a0 = 0, a1 = Math.PI * 2) => Array.from({ length: m }, (_, i) => { const a = mix(a0, a1, i / (a1 - a0 > 6.2 ? m : m - 1)); return [e + Math.cos(a) * r, n + Math.sin(a) * r]; });
/** the name on a wall: plain letters, not the brand's own mark */
export const sign = (o, p, q, s, h, w, ar, en, color = '#ffffff', d = 0.5) => { const e = at0(p, q); o.signs.push({ c: e.at(s, h, d), r: [e.x, e.y], w, ar, en, color }); };
const fin = (o, e, n, wide, deep, h) => { const b = [[e - wide / 2, n - deep], [e + wide / 2, n - deep], [e + wide / 2, n], [e - wide / 2, n]], t = [[e - wide / 2, n - deep * 0.55], [e + wide / 2, n - deep * 0.55], [e + wide / 2, n - deep * 0.4], [e - wide / 2, n - deep * 0.4]]; b.forEach((p, i) => { const j = (i + 1) % 4; o.quad([p[0], 0, p[1]], [b[j][0], 0, b[j][1]], [t[j][0], h, t[j][1]], [t[i][0], h, t[i][1]], K.PANEL(C.GREY), Math.hypot(b[j][0] - p[0], b[j][1] - p[1]), 0, h); }); };

/* ---------- Stars Avenue: the curved glass corner under its ring, stone blocks, pointed fins ---------- */
function stars() {
  const o = shape(), P = OUT.stars, H = 16.5; shell(o, P, H, (i) => (i >= 9 && i < 16 ? null : i < 9 || (i > 15 && i < 38) ? K.PANEL(C.BEIGE) : K.PANEL(C.GREY)));
  const curve = smooth([[-183.6, -25], [-183.2, -42], [-172.5, -61.5], [-154.5, -81.8], [-136.5, -93.7], [-112, -102.4]], 9), L = lengths(curve).pop();
  follow(o, curve, 0, H + 0.6, K.PANE(C.DARK), -1);
  follow(o, curve.slice(17, 32), 5, 14.5, K.SCREEN, -0.4); // the long screen in the middle of the glass
  // the ring: an outer rail, an inner rail and slats between them, held off the glass
  band(o, curve, 5.4, 6.4, 18.2, 19, K.PANEL(C.WHITE)); band(o, curve, -1.6, -0.8, 17.2, 18.4, K.PANEL(C.WHITE));
  for (let s = 0.6; s < L; s += 2.3) { const { p, n } = along(curve, s); o.bar([p[0] - n[0] * 1.2, 17.9, p[1] - n[1] * 1.2], [p[0] + n[0] * 6, 18.7, p[1] + n[1] * 6], 0.2, K.PANEL(C.WHITE)); }
  const w = [[-182.3, 34], [-183.4, -24]], s = [[-113, -102.6], [-65, -103.4]];
  box(o, ...w, 0, 58, 14, 2.6, 0, 20, K.RELIEF, K.ROOF); sign(o, ...w, 44, 15.5, 20, 'ستارز أفينيو', 'Stars Avenue', '#8a6a3a', 3.1);
  box(o, ...s, 0, 48, 16, 2.6, 0, 20, K.PANEL(C.BEIGE), K.ROOF); sign(o, ...s, 24, 13.5, 26, 'ستارز أفينيو', 'Stars Avenue', '#8a6a3a', 3.1); o.quad([-108, 0, -105.4], [-72, 0, -105.8], [-72, 4, -105.8], [-108, 4, -105.4], K.LOBBY);
  box(o, [-63, -103], [-38, -103], 0, 25, 14, 1.6, 0, 18, K.PANEL(C.GREY), K.ROOF); box(o, [-57, -103], [-44, -103], 0, 13, 4, 2, 0, 15, K.PANE(C.TEAL));
  for (let i = 0; i < 10; i++) fin(o, -30 + i * 7.6, -102.4, 1.1, 5.5, 28 - i * 0.75);
  o.quad([45, 0, -108.2], [129, 0, -108.4], [129, 5, -108.4], [45, 5, -108.2], K.LOBBY); box(o, [131, -112], [175, -112.6], 0, 44, 20, 1, 0, 19, K.PANEL(C.BEIGE), K.ROOF); sign(o, [131, -112], [175, -112.6], 22, 14, 18, 'ستارز أفينيو', 'Stars Avenue', '#8a6a3a', 1.5);
  spindle(o, [-147, -47], [-126, -64], 7, H - 1, 5, K.PANE(C.BLUE), 14); return { o, h: 19 };
}

/* ---------- SOUL'S: only its corner shop front could be seen in photographs ---------- */
function souls() {
  // after the owner's photograph of the south-west corner; the satellite picture shows the same palm terrace (west) and leaning wall (south). North and east sides were not seen: kept plain
  const o = shape(), P = OUT.souls, H = 20, T = 8.7, W = K.PANEL(C.WHITE), G = K.PANE(C.DARK), B = K.PANEL(C.DARK), S = at0(P[0], P[1]), E = S.L, X = 9.8, f = S.at;
  // the leaning wall in section: how far out it stands at each height; it rolls over the roof and curls in at the foot
  const cut = [[4.9, -3.2], [4.95, -1.6], [5.3, -0.5], [6, 0.1], [7, 0.2], [18, -3.6], [19.1, -4.2], [19.8, -5.1], [20, -6.4]], out = (h, c = cut) => { let i = 1; while (i < c.length - 1 && c[i][0] < h) i++; const [a, b] = [c[i - 1], c[i]]; return mix(a[1], b[1], clamp((h - a[0]) / (b[0] - a[0]), 0, 1)); };
  const skin = (s0, s1, c) => o.sheet((x, t) => { const v = c[Math.round(t * (c.length - 1))]; return f(mix(s0, s1, x), v[0], v[1]); }, 1, c.length - 1, W, s1 - s0, c[0][0], c[c.length - 1][0]);
  const part = (h0, h1) => [[h0, out(h0)], ...cut.filter(([h]) => h > h0 && h < h1), [h1, out(h1)]];
  const slot = (s0, h0, h1) => { const a = out(h0), b = out(h1); o.quad(f(s0, h0, a - 1.3), f(E, h0, a - 1.3), f(E, h1, b - 1.3), f(s0, h1, b - 1.3), G); o.quad(f(s0, h0, a), f(E, h0, a), f(E, h0, a - 1.3), f(s0, h0, a - 1.3), W); };
  skin(X, 23, cut); skin(23, E, part(14.6, 20)); slot(23, 13.3, 14.6); skin(23, 36, part(4.9, 13.3)); skin(36, E, part(10.6, 13.3)); slot(36, 9.3, 10.6);
  const low = [[3.4, -1.6], [3.5, -0.4], [4.2, 0.2], [6, 0.35], [9.3, out(9.3)]]; skin(37, 45, low); skin(45, E, [[7.4, 0.3], [9.3, out(9.3)]]); skin(45, E, [[3.4, -1.6], [3.5, -0.4], [4.2, 0.2], [6.2, 0.35]]); o.quad(f(45, 6.2, -1), f(E, 6.2, -1), f(E, 7.4, -1), f(45, 7.4, -1), G);
  // the wall's thick white edge, seen from the terrace, and the ground floor under it
  o.sheet((t, x) => { const v = cut[Math.round(t * (cut.length - 1))]; return f(X, v[0] - (v[0] > 19 ? 1.6 * x : 0), v[1] - (v[0] > 19 ? 0.8 : 2) * x); }, cut.length - 1, 1, W, 16, 0, 2);
  o.quad(f(0, 0, -3), f(E, 0, -3), f(E, 5.4, -3), f(0, 5.4, -3), G); box(o, P[0], P[1], 28, 35, 3, -1.2, 0, 5.2, W); box(o, P[0], P[1], E - 1.2, E, 3, -1, 0, 9, W);
  for (const x of [20, 21.6, 25, 26.6, 28.2]) barrel(o, [f(x, 0, -4.4), f(x, 0, -9)].map(flat2), 0.65, H - 0.5, 1.5, W);
  // the low front: white band rolled over the shop windows, its south end sweeping down to the ground
  const w = at0(P[3], P[0]), g = w.at, L = w.L, roll = [[6, 0], [7.4, 0.1], [8.3, -0.3], [8.9, -1.2], [9, -2.2]];
  o.sheet((x, t) => { const v = roll[Math.round(t * 4)]; return g(x * L, v[0], v[1]); }, 1, 4, W, L, 6, 9); o.quad(g(L, 6, -2.4), g(0, 6, -2.4), g(0, 6, 0), g(L, 6, 0), W);
  o.quad(g(0, 0, -2.4), g(L, 0, -2.4), g(L, 6, -2.4), g(0, 6, -2.4), G); o.quad(g(L - 1.6, 0, 0.3), g(L, 0, 0.3), g(L, 6, 0), g(L - 4, 6, 0), W); o.quad(g(1.8, 6, 0), g(0, 6, 0), g(0, 0, 0), g(0.9, 0, 0), W); o.quad(g(0, 0, 0), g(0.9, 0, 0), g(1.8, 6, 0), g(0, 6, 0), W);
  o.quad(g(L - 1.6, 0, -2.4), g(L - 1.6, 0, 0.3), g(L - 4, 6, 0), g(L - 4, 6, -2.4), W);
  const side = [[4.9, 0.1], [7.2, 0], [8.4, -0.5], [8.9, -1.4], [9, -2.6]]; skin(0, X + 0.4, side); o.quad(f(0, 0, 0.1), f(3, 0, 0.1), f(3, 4.9, 0.1), f(0, 4.9, 0.1), W);
  // terrace, lounge glass, the upper balcony with its angled white front, the roof edge
  o.top([flat2(f(0.3, 0, -1)), flat2(f(X + 3, 0, -1)), flat2(g(0.3, 0, -X - 3)), flat2(g(0.3, 0, -0.3))], T);
  const u0 = 0, u1 = L - 3.4, wall = (h0, h1, d0, d1, k) => o.quad(g(u0, h0, d0), g(u1, h0, d0), g(u1, h1, d1), g(u0, h1, d1), k);
  wall(T, 13.4, -X - 2.6, -X - 2.6, G); wall(13.4, 16.4, -X + 0.6, -X + 1.3, W); o.quad(g(u1, 13.4, -X - 2.6), g(u0, 13.4, -X - 2.6), g(u0, 13.4, -X + 0.6), g(u1, 13.4, -X + 0.6), W); o.quad(g(u0, 16.4, -X + 1.3), g(u1, 16.4, -X + 1.3), g(u1, 16.4, -X - 2.6), g(u0, 16.4, -X - 2.6), W);
  wall(16.4, 18.4, -X - 2.6, -X - 2.6, G); wall(18.4, H, -X - 0.4, -X - 0.4, W); o.quad(g(u1, 18.4, -X - 2.6), g(u0, 18.4, -X - 2.6), g(u0, 18.4, -X - 0.4), g(u1, 18.4, -X - 0.4), W);
  for (const y of [8, 17, 26, 35]) o.bar(g(y, T, -X - 0.6), g(y, 13.4, -X - 0.6), 0.45, W);
  // the two sides nobody has photographed, and the roof
  o.quad([P[1][0], 0, P[1][1] + 3], [P[2][0], 0, P[2][1]], [P[2][0], H, P[2][1]], [P[1][0], H, P[1][1] + 5], W); const n = at0(P[2], P[3]).at; o.quad(n(0, 0), n(E - X, 0), n(E - X, H), n(0, H), W); o.quad(n(E - X, 0), n(E - 0.6, 0), n(E - 0.6, 9), n(E - X, 9), W);
  o.top([f(X, 0, -5.6), f(E, 0, -5.6), n(0, 0), n(E - X, 0)].map(flat2), H - 0.4);
  for (let i = 0; i < 8; i++) { // palms along the terrace
    const [x, , y] = g(4 + i * 5.7, 0, -2.6 - (i % 2) * 2.4), h = T + 5.4 + (i * 37 % 5) * 0.5; o.bar([x, T, y], [x + 0.3, h, y], 0.2, K.PANEL(C.BROWN));
    for (let k = 0; k < 11; k++) { const a = k * 0.571 + i, c = Math.cos(a), z = Math.sin(a), q = (r, v, m) => [x + 0.3 + c * r - z * m, h + v, y + z * r + c * m], up = k % 2 ? 0.9 : 0.2; o.quad(q(0, 0, -0.15), q(1.6, up, -0.5), q(1.6, up, 0.5), q(0, 0, 0.15), K.GARDEN); o.quad(q(1.6, up, -0.5), q(3.1, up - 1.5, -0.1), q(3.1, up - 1.5, 0.1), q(1.6, up, 0.5), K.GARDEN); }
  }
  const lean = (18 - 7) / 3.8; sign(o, P[0], P[1], 16.2, 14.2, 8.4, 'سولز', "SOUL'S", '#26282c', out(14.2) + 0.12); o.signs[0].lean = 1 / lean; sign(o, P[0], P[1], 16.2, 12.5, 7.6, ' ', 'COMMERCIAL CENTER', '#26282c', out(12.5) + 0.12); o.signs[1].lean = 1 / lean;
  return { o, h: T, solids: [[[f(X, 0, 0), f(E, 0, 0), n(0, 0), n(E - X, 0)].map(flat2), H]] };
}

/* ---------- Red Sea Mall: sweeping front, dark glass below, ribbed metal above, white and blue vaults ---------- */
function redsea() {
  const o = shape(), P = OUT.redsea, H = 20; shell(o, P, H, (i) => (i >= 9 && i < 15 ? null : K.PANEL(i > 1 && i < 5 ? C.CREAM : C.GREY)));
  const curve = smooth(P.slice(9, 16), 7), L = lengths(curve).pop(); follow(o, curve, 0, 5.4, K.PANE(C.DARK), -1.2); follow(o, curve, 5.4, 15, K.PANE(C.AZURE), 0); band(o, curve, -1.4, 0.5, 5, 5.5, K.PANEL(C.DARK)); follow(o, curve, 13.4, H + 2, K.RIB(C.GREY), 0.5, 2.6); band(o, curve, -0.6, 3.2, H + 1.8, H + 2.3, K.PANEL(C.GREY));
  for (const s of [L * 0.2, L * 0.52, L * 0.82]) { // the gates, each with a glass front between silver columns
    const { p, n, r } = along(curve, s), a = [p[0] - r[0] * 13, p[1] - r[1] * 13], b = [p[0] + r[0] * 13, p[1] + r[1] * 13]; box(o, a, b, 0, 26, 8, 5, 0, 17, K.PANE(C.AZURE), K.PANEL(C.WHITE)); box(o, a, b, -2, 28, 4, 9, 17, 18, K.PANEL(C.WHITE));
    for (let i = 0; i < 5; i++) { const c = [a[0] + r[0] * i * 6.5 + n[0] * 8, a[1] + r[1] * i * 6.5 + n[1] * 8]; o.bar([c[0], 0, c[1]], [c[0], 17, c[1]], 0.6, K.METAL); } sign(o, a, b, 13, 20.6, 14, 'رد سي مول', 'Red Sea Mall', '#1d3f6e', 9.2);
  }
  spindle(o, [-22, -40], [88, 106], 17, H - 1.2, 11, K.VAULT, 40);
  barrel(o, smooth([[-132, 101], [-108, 62], [-72, 22], [-54, -1]], 6), 9, H - 1.2, 5, K.VAULT); barrel(o, smooth([[13, -38], [48, -62], [90, -80], [128, -90]], 6), 9, H - 1.2, 5, K.VAULT);
  return { o, h: H + 2 };
}

/* ---------- Mall of Arabia: leaning glass front under a great oval roof ---------- */
function arabia() {
  const o = shape(), P = OUT.arabia, H = 20; shell(o, P, H, (i) => (i >= 3 && i < 9 ? null : i === 1 ? K.PANEL(C.BROWN) : i === 11 ? K.PANEL(C.BEIGE) : K.PANEL(C.DARK)));
  const curve = smooth([P[3], [16, 133], P[4], P[5], P[6], P[7], P[8], P[9]], 6), L = lengths(curve).pop(); follow(o, curve, 1.6, 19.4, K.PANE(C.TEAL), -3, 4.4); follow(o, curve, 0, 1.6, K.PANEL(C.BEIGE), -2.5);
  // the oval roof, wider than the glass below it, with a ribbed rim
  const A = [18, 146], B = [-190, -30], e = at0(B, A), w = 39, up = 19.5;
  const rim = Array.from({ length: 49 }, (_, i) => { const t = i / 48, k = Math.sin(Math.PI * t); return flat2(e.at(t * e.L, 0, -w * 0.72 * k)); }), back = Array.from({ length: 49 }, (_, i) => { const t = 1 - i / 48, k = Math.sin(Math.PI * t); return flat2(e.at(t * e.L, 0, w * 0.86 * k)); }), oval = [...back.slice(0, 48), ...rim.slice(0, 48)].reverse();
  const poly = area(oval) > 0 ? oval : oval.reverse(); o.block(poly, up, up + 2.6, K.RIB(C.WHITE), null); o.flat(poly, up, K.PANEL(C.WHITE));
  o.sheet((s, t) => { const k = Math.sin(Math.PI * clamp(s, 0.003, 0.997)), d = mix(-0.72, 0.86, t); return e.at(s * e.L, up + 2.6 + Math.sin(t * Math.PI) * 8.5 * k, d * w * k); }, 48, 10, K.VAULT, e.L, 0, 60, true);
  sign(o, [-120, 92], [-151, 58], 23, 12.5, 34, 'مول العرب', 'Mall of Arabia', '#ffffff', 3.2);
  barrel(o, smooth([[-20, 128], [52, 122], [60, 40], [62, -60], [44, -92], [-40, -102], [-120, -90], [-146, -70], [-146, -20]], 5), 12, H - 1.2, 7, K.RIB(C.TEALPALE));
  o.quad([-60, 0, -143.9], [40, 0, -145.3], [40, 6, -145.3], [-60, 6, -143.9], K.LOBBY); return { o, h: H + 6 };
}
const area = (p) => p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0);

/* ---------- Al Andalus Mall: sand walls, orange-red blocks, green glass under a curved teal roof ---------- */
function andalus() {
  const o = shape(), P = OUT.andalus, H = 19; shell(o, P, H, K.PANEL(C.SAND));
  for (const [p, q, s, w] of [[P[22], P[23], 44, 34], [P[30], P[31], 40, 30]]) {
    const e = at0(p, q); box(o, p, q, s - w / 2, s + w / 2, 10, 3, 0, 18, K.PANE(C.TEAL)); for (const k of [-1, 1]) box(o, p, q, s + k * (w / 2 + 8) - 8, s + k * (w / 2 + 8) + 8, 12, 4.5, 0, 22, K.PANEL(C.ORANGE), K.ROOF);
    o.sheet((x, t) => e.at(s + (x - 0.5) * (w + 6), 19 + Math.sin(x * Math.PI) * 6, mix(9, -14, t)), 16, 1, K.RIB(C.TEAL), w, 0, 20); o.sheet((x, t) => e.at(s + (x - 0.5) * w, mix(18, 19 + Math.sin(x * Math.PI) * 5.9, t), 2.9), 16, 1, K.PANE(C.TEAL), w, 18, 25);
  }
  for (const [p, q] of [[P[20], P[21]], [P[4], P[3]].reverse()]) { const L = at0(p, q).L; box(o, p, q, L * 0.35, L * 0.35 + 26, 8, 2, 0, 21, K.PANEL(C.ORANGE), K.ROOF); }
  sign(o, P[22], P[23], 80, 11, 34, 'الأندلس مول', 'Al Andalus Mall', '#7a3a18'); sign(o, P[20], P[21], 56, 11, 34, 'الأندلس مول', 'Al Andalus Mall', '#7a3a18', 0.6); return { o, h: 22 };
}

/* ---------- Al Salaam Mall: cream ribbed boxes, a dark red block, blue and white squares ---------- */
function salaam() {
  const o = shape(), P = OUT.salaam, H = 22; shell(o, P, H, (i) => (i === 0 ? K.PIXEL : i === 11 || i === 12 ? K.PANEL(C.BLUE) : K.RIB(C.CREAM)));
  const [p, q] = [P[0], P[1]], L = at0(p, q).L; for (const [a, b, k, h] of [[4, 44, K.RIB(C.CREAM), 25], [96, 132, K.RIB(C.CREAM), 25], [132, 160, K.PANEL(C.RED), 27], [214, 254, K.RIB(C.CREAM), 25]]) box(o, p, q, a, b, 12, 3, 0, h, k, K.ROOF);
  box(o, p, q, 166, 206, 8, 1.5, 0, 17, K.PANE(C.TEAL)); box(o, p, q, 162, 210, 6, 7, 17, 18.2, K.PANEL(C.WHITE)); sign(o, p, q, 114, 17, 26, 'السلام مول', 'Al Salaam Mall', '#7a1a14', 3.5); sign(o, p, q, 234, 17, 26, 'السلام مول', 'Al Salaam Mall', '#7a1a14', 3.5);
  box(o, P[15], P[16], 6, 60, 12, 2, 0, 25, K.PANEL(C.RED), K.ROOF); o.turn(3.5, -97, [[13.6, 0], [13.6, 21], [12.8, 21], [12.8, 19], [0.01, 19]], K.SQUARES, 36);
  for (const [a, b] of [[[-73, 110], [33, -44]], [[-42, 171], [106, 171]], [[125, 133], [125, -18]]]) barrel(o, [a, lerp2(a, b, 0.33), lerp2(a, b, 0.66), b], 11, H - 1.2, 6, K.RIB(C.GREY)); return { o, h: 25 };
}

/* ---------- Jeddah Park: arcades either side of a hollow blue glass front, a shimmering box at the corner, glass towers behind ---------- */
function park() {
  const o = shape(), P = OUT.park, H = 26, A = K.ARCADE(C.ROSE); shell(o, P, H, (i) => (i >= 11 && i <= 13 ? null : i === 0 || i === 1 ? K.DIAMOND : i > 5 && i < 11 ? A : i === 2 ? K.PANE(C.BLUE) : A));
  box(o, P[1], P[2], -3, 69, 74, 2, 6, 31, K.DIAMOND, K.ROOF);
  const hollow = smooth([[49, 75], [32, 52], [2, 40], [-28, 40], [-52, 29]], 6); follow(o, hollow, 0, H + 5, K.PANE(C.BLUE), 0); o.top([...hollow, [-54, 15], [0, 6], [49, 20]], H + 4); follow(o, hollow, H + 4.6, H + 6, K.PANEL(C.WHITE), 0.4);
  sign(o, [2, 40], [-28, 40], 15, 24, 24, 'جدة بارك', 'Jeddah Park', '#ffffff', 1.6);
  for (const [a, b] of [[[-22, 118], [-32, 204]], [[44, 206], [54, 120]]]) box(o, a, b, 0, 86, 0, 26, 0, 13, A, K.ROOF); // the arcaded wings along the square
  for (const [e, n, w, d, h] of [[-78, -66, 42, 30, 72], [52, -52, 62, 32, 80], [186, -4, 36, 34, 68]]) { const u = at0([e, n], [e + 0.985, n + 0.174]), q = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]].map(([s, k]) => flat2(u.at(s, 0, k))); o.block(q, 0, h, K.PANE(C.DARK)); o.solid = [...(o.solid ?? []), [q, h]]; }
  return { o, h: 31 };
}

/* ---------- Aziz Mall: dark stone wings and a curved glass entrance with lit pillars ---------- */
function aziz() {
  const o = shape(), P = OUT.aziz, H = 16; shell(o, P, H, (i) => (i >= 2 && i < 8 ? null : i === 1 || i === 8 ? K.PANEL(C.DARK) : K.PANEL(C.SAND)));
  const f = smooth([P[2], P[3], P[4], P[5], P[6], P[7]], 4); follow(o, f, 0, H + 1, K.PANE(C.TEAL), 0); band(o, f, -2, 4, H + 1, H + 2.2, K.PANEL(C.WHITE)); const L = lengths(f).pop(); for (let s = 2; s < L; s += 6.5) { const { p, n } = along(f, s); o.bar([p[0] + n[0] * 3, 0, p[1] + n[1] * 3], [p[0] + n[0] * 3, H + 1, p[1] + n[1] * 3], 0.7, K.PANEL(C.YELLOW)); }
  box(o, P[1], P[2], 96, 121, 14, 3, 0, 20, K.PANEL(C.DARK), K.ROOF); box(o, P[8], P[9], 0, 10, 10, 6, 0, 20, K.PANEL(C.DARK), K.ROOF); sign(o, P[1], P[2], 62, 11, 26, 'عزيز مول', 'Aziz Mall', '#ffffff'); return { o, h: 18 };
}

/* ---------- U Walk: a long bow of shops and terraces over a great paved court with a round pool, its restaurants and gardens ---------- */
function uwalk() {
  // outlines from the open map; paths, beds, trees and the pool set out by eye on the satellite picture the map shows; the fronts follow published photographs. Heights are estimates
  const o = shape(), P = OUT.uwalk, H = 12, D = K.PANEL(C.DARK), G = K.PANE(C.DARK), R = K.PANEL(C.RUST), W = K.PANEL(C.WHITE), solids = [], palms = [];
  shell(o, P, H, (i) => (i > 12 && i < 20 ? null : i > 19 && i < 25 ? K.PANE(C.TEAL) : i % 2 ? K.PANEL(C.GREY) : K.RIB(C.GREY)));
  const f = smooth(P.slice(13, 21), 6), L = lengths(f).pop(), at = (s, d, h) => { const a = along(f, clamp(s, 0.01, L - 0.01)); return [a.p[0] + a.n[0] * d, h, a.p[1] + a.n[1] * d]; }, near = (e) => { let b = 0, m = 1e9; for (let s = 0; s < L; s += 2) { const d = Math.abs(at(s, 0, 0)[0] - e); if (d < m) { m = d; b = s; } } return b; };
  const pic = (a, b, d, h0, h1, k) => { const p = at(a, d, h0), q = at(b, d, h0); o.quad(p, q, [q[0], h1, q[2]], [p[0], h1, p[2]], k); };
  const blk = (a, b, d0, d1, h0, h1, k, top = K.ROOF) => { const q = [at(a, d1, 0), at(b, d1, 0), at(b, d0, 0), at(a, d0, 0)].map(flat2); o.block(q, h0, h1, k, top); if (h0 > 1) o.flat(q, h0, D); };
  // the upper floor stands back behind its terrace, under a flat dark eave with a line of light
  follow(o, f, 0, H, G, 0); band(o, f, -2, 3, H, H + 0.9, D); follow(o, f, H + 0.2, H + 0.5, K.NEON, 3.05);
  band(o, f, 0, 9.4, 5.2, 6, D, K.FLOOR); follow(o, f, 0, 5.2, G, 9); follow(o, f, 5.25, 5.45, K.NEON, 9.45);
  const mid = near(-26), SKIN = [K.RIB(C.GREY), W, K.PIXEL, K.RIB(C.DARK), K.PANEL(C.GREY), K.RIB(C.WHITE), K.PANEL(C.BROWN)], HUE = [C.ORANGE, C.NAVY, C.ROSE, C.TEAL, C.YELLOW, C.RED];
  for (let i = 0, s = 4; s < L - 13; i++, s += 13) {
    if (Math.abs(s + 6.5 - mid) < 17) continue; const h = [0.5, 0.93, 0.27, 0.71, 0.08][i % 5];
    for (const x of [0.2, 8.6]) blk(s + x, s + x + 0.9, 8.6, 9.7, 0, 5.2, K.PANEL(HUE[(i + (x > 1 ? 2 : 0)) % 6]), null); // lit panels between the shops
    if (i % 3 !== 1) { const t = 11 + h * 4.5; blk(s, s + 12.4, 0.2, 10, 6, t, SKIN[i % 7]); pic(s + 0.8, s + 11.6, 10.08, 6.5, 9.4, i % 7 === 4 ? K.SCREEN : G); } // a room with a skin of ribbed metal
    else { // an open terrace under a steel frame
      for (const x of [0.4, 6.2, 12]) { o.bar(at(s + x, 9, 6), at(s + x, 9, 10.4), 0.16, D); o.bar(at(s + x, 9.3, 10.4), at(s + x, 0, 10.4), 0.16, D); } o.bar(at(s, 9, 10.4), at(s + 12.6, 9, 10.4), 0.18, D); for (let d = 1.2; d < 8.6; d += 0.9) o.bar(at(s, d, 10.5), at(s + 12.6, d, 10.5), 0.07, D);
      pic(s, s + 12.6, 9.35, 6, 7.1, K.PANE(C.TEALPALE)); }
    if (i % 4 !== 2) { blk(s + 0.6, s + 12, 11, 16.5, 3.5, 3.75, W, W); for (const x of [1, 11.6]) o.bar(at(s + x, 16.2, 0), at(s + x, 16.2, 3.5), 0.09, D); } // awnings before the shops
    if (i % 6 === 3) { const q = [at(s + 2, -3, 0), at(s + 9, -3, 0), at(s + 9, -10, 0), at(s + 2, -10, 0)], u = H + 6.4; q.forEach((p, k) => { const n = q[(k + 1) % 4]; o.bar([p[0], H - 1, p[2]], [p[0], u, p[2]], 0.2, D); for (const y of [H + 1.6, u]) o.bar([p[0], y, p[2]], [n[0], y, n[2]], 0.2, D); }); } // an open cube of steel on the roof
  }
  // the way in: tall glass between rust frames, a green screen on its left, a dark ribbed tower behind
  blk(mid - 13, mid + 13, -4, 7, 0, 14.5, G); blk(mid - 14.5, mid + 14.5, -4, 11, 14.5, 15.8, D); pic(mid - 14.5, mid + 14.5, 11.06, 14.9, 15.2, K.NEON); pic(mid - 27, mid - 16, 10.6, 1.4, 11.6, K.SCREEN);
  for (const m of [mid - 14, mid + 13, mid + 17, mid + 21]) { for (const x of [0, 0.01]) o.bar(at(m + x, 13.5, 0), at(m + x, 13.5, 11.4 + (m % 3) * 0.6), 0.42, R); o.bar(at(m, 13.5, 11.4 + (m % 3) * 0.6), at(m, 1, 11.4 + (m % 3) * 0.6), 0.42, R); }
  blk(mid + 24, mid + 33, -9, -1, H - 1, 21, K.RIB(C.BROWN)); { const p = flat2(at(mid - 11, 7, 0)), q = flat2(at(mid + 11, 7, 0)); sign(o, p, q, 11, 11.2, 17, 'يو ووك', 'U Walk', '#ffffff', 0.6); const a = flat2(at(mid + 24, -1, 0)), b = flat2(at(mid + 33, -1, 0)); sign(o, a, b, 4.5, 17.6, 7, 'يو ووك', 'U Walk', '#ffffff', 0.4); }
  // the gate toward the car park on the other side
  for (const x of [-36, -20]) o.block(rect(x, 57, x + 1.6, 72), 0, 12.6, D); o.block(rect(-36, 57, -18.4, 72), 12.6, 14, D); o.flat(rect(-36, 57, -18.4, 72), 12.6, D); o.block(rect(-34, 58, -20.4, 60), 0, 12.4, G); sign(o, [-18.4, 72], [-36, 72], 8.8, 13.3, 5, 'يو ووك', 'U Walk', '#ffffff', 0.2);
  // the rounded glass corner at the east end, with its screens
  const c = smooth(P.slice(20, 26), 5); band(o, c, -1, 1.6, H, H + 1, D); follow(o, c, H + 0.3, H + 0.6, K.NEON, 1.65); follow(o, c.slice(9, 20), 4.6, 10.4, K.SCREEN, 0.25);

  // the court
  const south = [[-150, -117], [-86, -109.5], [-52, -106], [-2, -108], [66, -120.5], [104, -129.5], [143, -139.5], [195, -143], [229, -125], [231, -62], [212, -56]], west = [[-216, -27], [-217, -39], [-213, -66], [-200, -79], [-186, -86], [-173, -83], [-160, -77], [-143, -89]];
  o.flat([...south, ...f.slice().reverse(), ...west], 0.16, K.FLOOR); const lay = (pts, d0, d1, h, k) => o.flat([...offset(pts, d1), ...offset(pts, d0).reverse()], h, k);
  lay(f.slice(4, 36), 12, 31, 0.19, K.SETTS); const walk = smooth([[-193, -58], [-174, -68], [-138, -58.5], [-100, -50.5], [-64, -46.5], [-25, -43], [13, -47.6], [54.5, -55], [91.5, -65], [118.5, -77], [138, -83]], 5); lay(walk, -7.6, 7.6, 0.23, K.PROM);
  const pool = [-25.3, -63.6], arc = (r, a, b, m = 24) => ring(...pool, r, m, a * Math.PI / 180, b * Math.PI / 180), sector = (r0, r1, a, b) => [...arc(r1, a, b), ...arc(r0, a, b).reverse()];
  o.flat(ring(...pool, 24, 48), 0.25, K.PROM); o.turn(...pool, [[15.4, 0.2], [15.4, 0.75], [14.4, 0.75], [14.4, 0.5]], K.PALE, 48); o.turn(...pool, [[14.42, 0.56], [14.42, 0.68]], K.NEON, 48); o.flat(ring(...pool, 14.45, 48), 0.52, K.POOL); for (const r of [4.5, 8, 11.4]) o.turn(...pool, [[r + 0.12, 0.5], [r + 0.12, 0.58], [r - 0.12, 0.58], [r - 0.12, 0.5]], K.METAL, 40); o.turn(...pool, [[1.1, 0.5], [0.7, 1.3], [0.01, 1.4]], K.METAL, 16);
  const hedge = (poly, h = 0.7) => { const p = area(poly) > 0 ? poly : poly.slice().reverse(); o.block(p, 0, h, K.HEDGE, K.HEDGE); }; hedge(sector(17.6, 26, 205, 335), 0.9); o.block(sector(26, 26.7, 200, 340), 0, 1.1, D, D);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 24; i++) { const a = (38 + i * 4.5 + (j % 2) * 2.2) * Math.PI / 180, r = 27 + j * 1.9, e = pool[0] + Math.cos(a) * r, n = pool[1] + Math.sin(a) * r; o.turn(e, n, [[0.5, 0.2], [0.56, 0.75], [0.44, 0.8], [0.3, 0.62], [0.01, 0.6]], K.PANEL(C.ORANGE), 8); } // the arc of orange seats facing the water
  for (const [e, n] of [[-194, -62.8], [141.4, -75.9]]) { o.flat(ring(e, n, 5.4, 28), 0.3, K.FLOOR); o.turn(e, n, [[6.7, 0], [6.7, 0.7], [5.5, 0.7], [5.5, 0]], K.HEDGE, 28); }
  for (const a of [walk.slice(8, 22), walk.slice(29, 46)]) o.block([...offset(a, 8.6), ...offset(a, 7.7).reverse()], 0, 0.55, K.HEDGE, K.HEDGE);
  // planted beds along the walk
  for (const t of [[[-133, -67], [-119, -62], [-125, -76]], [[-99, -59.5], [-84, -56], [-94, -70]], [[-66, -56], [-49, -57], [-46, -76], [-53, -77]], [[-4, -75], [5, -60], [17, -59], [2, -73]], [[29, -59.5], [44, -62.5], [33, -71]], [[70, -68], [88, -74.5], [79, -82]], [[116, -87], [129, -92.5], [122, -99]]]) { hedge(t); const m = t.reduce((a, q) => [a[0] + q[0] / t.length, a[1] + q[1] / t.length], [0, 0]); palms.push([...m, 0.75]); }
  // the garden rows before the shops: slatted shades and small white kiosks
  const spot = (e, n, w, d, a) => [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, y]) => [e + (x * Math.cos(a) - y * Math.sin(a)) / 2, n + (x * Math.sin(a) + y * Math.cos(a)) / 2]);
  for (const [e, n, a] of [[-141, -43, 0.24], [-112, -37.7, 0.2], [-87, -34, 0.14], [39.3, -39, -0.12], [63.6, -44.4, -0.2]]) { const q = spot(e, n, 11, 8.6, a); o.flat(spot(e, n, 14, 11, a), 0.24, K.HEDGE); o.flat(q, 0.3, K.PANEL(C.WOOD)); q.forEach((p, k) => { const m = q[(k + 1) % 4]; o.bar([p[0], 0, p[1]], [p[0], 3.2, p[1]], 0.12, W); o.bar([p[0], 3.2, p[1]], [m[0], 3.2, m[1]], 0.13, W); }); for (let k = 1; k < 12; k++) { const t = k / 12; if (k % 4 === 0) continue; o.quad([mix(q[0][0], q[3][0], t), 3.3, mix(q[0][1], q[3][1], t)], [mix(q[1][0], q[2][0], t), 3.3, mix(q[1][1], q[2][1], t)], [mix(q[1][0], q[2][0], t + 0.05), 3.3, mix(q[1][1], q[2][1], t + 0.05)], [mix(q[0][0], q[3][0], t + 0.05), 3.3, mix(q[0][1], q[3][1], t + 0.05)], W); } for (const x of [-8.6, 8.6]) palms.push([e + x * Math.cos(a), n + x * Math.sin(a) + 2, 0.7]); }
  for (const [e, n, a] of [[-166, -50, 0.27], [91.5, -54, -0.27], [114, -63.6, -0.36]]) { const q = spot(e, n, 11.6, 9.2, a), g = spot(e, n, 10.6, 8.2, a); o.block(g, 0, 3, G, null); o.block(q, 3, 4.2, W, W); o.flat(q, 3, W); for (let k = 0; k < 4; k += 2) o.block(spot(q[k][0] * 0.95 + e * 0.05, q[k][1] * 0.95 + n * 0.05, 2, 2, a), 0, 3, W); solids.push([q, 4.2]); }
  // the restaurants between their slanting paths, each behind a deck
  [[[-71, -96], [-62, -81], [-77, -72], [-86, -87]], [[-113, -102], [-104, -87], [-119, -79], [-128, -94]], [[15, -100], [32, -91], [20, -68], [2, -77]], [[56, -107], [71, -99], [62, -84], [48, -92]], [[98, -122], [116, -113], [104, -90], [86, -99]], [[141, -131], [155, -124], [146, -108], [132, -115]]].forEach((r, i) => {
    const q = area(r) > 0 ? r : r.slice().reverse(), h = 7.2 + (i % 3) * 0.6, m = q.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]), big = q.map((p) => [m[0] + (p[0] - m[0]) * 1.09, m[1] + (p[1] - m[1]) * 1.09]), k = [K.RIB(C.WOOD), W, K.PANEL(C.GREY), K.RIB(C.DARK), K.PANEL(C.SAND), K.PANEL(C.BROWN)][i];
    o.block(q, 0, 4.4, G, null); o.block(q, 4.4, h, k, null); o.block(big, h, h + 0.6, i % 2 ? D : W, K.ROOF); o.flat(big, h, D); solids.push([q, h]);
    const top = q.slice().sort((a, b) => b[1] - a[1]).slice(0, 2).sort((a, b) => b[0] - a[0]), e = at0(top[0], top[1]), dk = [e.at(0, 0, 0), e.at(0, 0, 8), e.at(e.L, 0, 8), e.at(e.L, 0, 0)].map(flat2); o.flat(area(dk) > 0 ? dk : dk.reverse(), 0.3, K.PANEL(C.WOOD)); for (let s = 0; s <= 1; s++) o.bar(e.at(s * e.L, 0, 7.6), e.at(s * e.L, 3.4, 7.6), 0.1, D); for (let t = 0; t <= 1; t += 0.125) o.bar(e.at(t * e.L, 3.4, 0), e.at(t * e.L, 3.4, 7.8), 0.08, D); o.bar(e.at(0, 3.4, 7.6), e.at(e.L, 3.4, 7.6), 0.1, D); });
  // the two large blocks in the west; the low sweeping orange front follows the bend of the walk
  const A = [[-203, -141], [-180, -134], [-171, -130], [-143, -89], [-160, -77], [-173, -83], [-186, -86], [-200, -79]], B = [[-253, -139], [-203, -141], [-200, -79], [-213, -66], [-218, -56], [-217, -39], [-248, -37]]; o.block(A, 0, 9, K.PANEL(C.GREY)); o.block(B, 0, 11, K.PANEL(C.SAND)); solids.push([A, 9], [B, 11]);
  const w = smooth([[-218, -56], [-213, -66], [-200, -79], [-186, -86], [-173, -83], [-160, -77], [-143, -89]], 6); follow(o, w, 0, 4.4, G, 0.3); { const n = w.length - 1, a = offset(w, 0.4), b = offset(w, 4.6); o.sheet((s, t) => { const i = Math.round(s * n), g = Math.sin(s * Math.PI), h0 = 6.4 - 2.2 * g, h1 = 9 + 1.6 * (1 - g); return [mix(b[i][0], a[i][0], t * 0.7), mix(h0, h1, t), mix(b[i][1], a[i][1], t * 0.7)]; }, n, 4, K.PANEL(C.TERRA), 90, 4, 10); o.sheet((s, t) => { const i = Math.round(s * n), g = Math.sin(s * Math.PI); return [mix(a[i][0], b[i][0], t), mix(4.6, 6.4 - 2.2 * g, t), mix(a[i][1], b[i][1], t)]; }, n, 1, K.PANEL(C.TERRA), 90, 4, 6); }
  // trees where the satellite shows them
  for (let j = 0; j < 4; j++) for (let i = 0; i < 11; i++) { const e = -59 + i * 6.6 + (j % 2) * 1.5, n = -86.5 - j * 5.2; if (Math.hypot(e - pool[0], n - pool[1]) < 30.5 || (e > 1 && n > -101)) continue; palms.push([e, n, 0.42 + 0.1 * ((i * 7 + j * 3) % 5) / 5]); }
  for (let i = 0; i < 9; i++) palms.push([155 + i * 2.1, -88 - i * 5.4, 0.8]); for (let i = 0; i < 6; i++) palms.push([214 + (i % 2) * 6, -84 - i * 8, 0.75]);
  return { o, h: H + 2, solids, palms, clear: [[-258, -145], [-196, -147], [-125, -114], [-60, -106], [20, -110], [100, -131], [165, -143], [236, -130], [258, 32], [170, 40], [104, 46], [30, 60], [-32, 76], [-64, 61], [-186, 34], [-201, 50], [-258, 52]] };
}

/* ---------- Serafi Mega Mall: beige arcaded podium with a curved front ---------- */
function serafi() {
  const o = shape(), P = OUT.serafi, H = 18; shell(o, P, H, (i) => (i > 1 && i < 6 ? null : K.ARCADE(C.BEIGE))); const f = smooth(P.slice(2, 7), 5); follow(o, f, 0, 14, K.PANE(C.BLUE), -0.6); follow(o, f, 14, H + 2, K.PANEL(C.BEIGE), 0); band(o, f, -1, 1.4, H + 1.6, H + 2.4, K.PANEL(C.CREAM));
  const L = lengths(f).pop(); for (let s = 1; s < L; s += 7) { const { p, n } = along(f, s); o.bar([p[0] + n[0], 0, p[1] + n[1]], [p[0] + n[0], H + 1.6, p[1] + n[1]], 0.8, K.PANEL(C.CREAM)); }
  box(o, P[6], P[7], 112, 157, 60, 1.5, 0, 22, K.PANEL(C.BEIGE), null); o.top(box(shape(), P[6], P[7], 112, 157, 60, 1.5, 0, 22, 0), 21); sign(o, P[6], P[7], 134, 17, 28, 'الصيرفي ميجا مول', 'Serafi Mega Mall', '#7a5226', 2); sign(o, P[6], P[7], 60, 15, 26, 'الصيرفي ميجا مول', 'Serafi Mega Mall', '#7a5226'); return { o, h: 20 };
}

/* ---------- Haifaa Mall: long plain terracotta walls, red gate blocks ---------- */
function haifaa() {
  const o = shape(), P = OUT.haifaa, H = 15; shell(o, P, H, K.PANEL(C.TERRA)); for (const [p, q, s] of [[P[11], P[13], 12], [P[2], P[3], 20], [P[9], P[10], 40], [P[0], P[1], 16]]) { box(o, p, q, s - 9, s + 9, 10, 4, 0, 19, K.PANEL(C.RED), K.ROOF); box(o, p, q, s - 6, s + 6, 4, 4.3, 0, 9, K.PANE(C.DARK)); }
  sign(o, P[14], P[15], 80, 10.5, 34, 'هيفاء مول', 'Haifaa Mall', '#ffffff'); sign(o, P[4], P[5], 30, 10.5, 28, 'هيفاء مول', 'Haifaa Mall', '#ffffff'); return { o, h: 17 };
}

/* ---------- Flamingo Mall: cream panels with yellow squares, turquoise glass, round drums under flat rims ---------- */
function flamingo() {
  const o = shape(), P = OUT.flamingo, H = 18; shell(o, P, H, K.RELIEF);
  P.forEach((p, i) => { const q = P[(i + 1) % P.length], e = at0(p, q); for (let s = 9; s < e.L - 6; s += 15) o.quad(e.at(s - 3.4, 3.4, 0.3), e.at(s + 3.4, 3.4, 0.3), e.at(s + 3.4, 11, 0.3), e.at(s - 3.4, 11, 0.3), K.PANE(C.TEAL)); o.quad(e.at(0, 0, 0.8), e.at(e.L, 0, 0.8), e.at(e.L, 3, 0.8), e.at(0, 3, 0.8), K.PANEL(C.ROSE)); });
  // the two long roof leaves along the road, each ending in a drum
  const leaf = (pts, d) => { const c = smooth([...pts, pts[0]], 4).slice(0, -1), p = area(c) > 0 ? c : c.reverse(); o.block(p, H, H + 4.2, K.PANEL(C.CREAM), null); const m = p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]), big = p.map((q) => { const l = Math.hypot(q[0] - m[0], q[1] - m[1]); return [q[0] + (q[0] - m[0]) / l * 3.5, q[1] + (q[1] - m[1]) / l * 3.5]; }); o.block(big, H + 4.2, H + 5.4, K.PANEL(C.CREAM), K.PANEL(C.CREAM)); o.flat(big, H + 4.2, K.PANEL(C.CREAM)); o.turn(...d, [[17, 0], [17, 3.4]], K.PANEL(C.ROSE), 36); o.turn(...d, [[16.6, 3.4], [16.6, 11.5]], K.PANE(C.TEAL), 36); o.turn(...d, [[16.8, 11.5], [16.8, H + 4.2]], K.PANEL(C.CREAM), 36); o.turn(...d, [[16.8, H + 4.2], [21, H + 4.2], [21, H + 5.5], [0.01, H + 5.6]], K.PANEL(C.CREAM), 40); };
  leaf([[31, 141], [8, 136], [-2, 118], [-4, 85], [12, 60], [36, 36], [46, 26], [44, 60], [43, 110]], [25, 132]); leaf([[52, -18], [62, -36], [78, -78], [84, -112], [68, -126], [48, -108], [32, -80], [24, -55], [36, -34]], [71, -119]);
  const g = [[53, -14], [52, 20]]; box(o, ...g, 0, 34, 8, 3, 0, 20, K.PANEL(C.BROWN), K.ROOF); box(o, ...g, 7, 27, 4, 3.4, 0, 14, K.PANE(C.TEAL)); sign(o, ...g, 17, 17, 16, 'فلامنجو مول', 'Flamingo Mall', '#ff9ab8', 3.6); return { o, h: 23 };
}

/* ---------- Roshan Mall: a white bow facing the roundabout, glass under a steel trellis ---------- */
function roshan() {
  const o = shape(), P = OUT.roshan, H = 15; shell(o, P, H, (i) => (i >= 19 && i < 24 ? null : i > 16 && i < 27 ? K.PANEL(C.WHITE) : K.PANEL(C.GREY)));
  const f = smooth(P.slice(18, 25), 7), L = lengths(f).pop(); follow(o, f, 0, 12.5, K.PANE(C.DARK), -2); follow(o, f, 5.6, 7, K.PANEL(C.WHITE), -1.7); follow(o, f, 12.5, H + 0.5, K.PANEL(C.WHITE), 0);
  // curved steel brackets with rails across them
  for (const [d, h] of [[2, 17], [5, 16.6], [8, 15.4]]) band(o, f, d - 0.15, d + 0.15, h, h + 0.3, K.METAL); for (let s = 1; s < L; s += 6) { const { p, n } = along(f, s); let a = null; for (let k = 0; k <= 5; k++) { const d = -1 + k * 1.9, b = [p[0] + n[0] * d, 15.2 + Math.sin((k + 1) / 4.4) * 2, p[1] + n[1] * d]; if (a) o.bar(a, b, 0.22, K.METAL); a = b; } }
  box(o, P[17], P[18], 60, 118, 14, 2, 0, 18, K.PANEL(C.WHITE), K.ROOF); sign(o, P[17], P[18], 90, 11.5, 28, 'روشان مول', 'Roshan Mall', '#a3201c', 2.6); box(o, P[25], P[26], 2, 31, 14, 2, 0, 18, K.PANEL(C.WHITE), K.ROOF); sign(o, P[25], P[26], 16, 11.5, 22, 'روشان مول', 'Roshan Mall', '#a3201c', 2.6);
  for (const [e, n] of [[-120, -190], [68, 130]]) o.turn(e, n, [[14, 0], [14, 14], [13, 14], [13, 12.5], [0.01, 12.5]], K.SQUARES, 32); return { o, h: 17 };
}

/* ---------- The Village: dark panels, tall slender posts, glass gates in white frames ---------- */
function village() {
  const o = shape(), P = OUT.village, H = 18; shell(o, P, H, (i) => (i === 5 ? K.PANEL(C.DARK) : i > 5 && i < 18 ? K.PANEL(C.GREY) : K.PANEL(C.WHITE))); const [p, q] = [P[5], P[6]], e = at0(p, q);
  o.quad(e.at(0, 0, 0.3), e.at(e.L, 0, 0.3), e.at(e.L, 5.4, 0.3), e.at(0, 5.4, 0.3), K.LOBBY); for (let i = 0, s = 6; s < e.L - 30; i++, s += 46) {
    box(o, p, q, s, s + 26, 6, 1.6, 6, H + (i % 2) * 1.4, i % 3 === 1 ? K.PANEL(C.BEIGE) : K.PANEL(C.DARK), K.ROOF); for (let k = 0; k < 9; k++) { const x = s + 28 + k * 1.9; o.bar(e.at(x, 0, 2.2), e.at(x + (k % 3 - 1) * 0.4, 14 + (k * 7) % 6, 2.2), 0.28, K.PANEL(C.WOOD)); }
    if (i % 3 === 1) { box(o, p, q, s + 26, s + 46, 6, 2, 0, 17, K.PANE(C.BLUE)); for (const x of [s + 25.4, s + 45.4]) box(o, p, q, x, x + 1.2, 6, 4, 0, 19, K.PANEL(C.WHITE)); box(o, p, q, s + 25.4, s + 46.6, 6, 4, 17.6, 19, K.PANEL(C.WHITE)); sign(o, p, q, s + 36, 14.4, 15, 'ذا فيلج', 'The Village', '#ffffff', 2.5); } }
  const f = smooth(P.slice(6, 11), 4); follow(o, f, 5, H + 1, K.PANE(C.DARK), 0.8); return { o, h: H + 1 };
}

/* ---------- Boulevard KSA: three halls, two courts under white sails, a pavilion with a rounded front at the road end of each hall ---------- */
function blvd() {
  // the open map gives the name to the service strip behind only; halls, courts and pavilions were placed by eye on the satellite picture the map shows, and their look follows published photographs
  const o = shape(), H = 10.5, T = 13.4, S = K.PANEL(C.SAND), G = K.PANEL(C.GOLD), D = K.PANE(C.DARK), W = K.PANEL(C.WHITE), solids = [];
  const halls = [[[-39.2, 37], [21.7, 34], [21.7, 53], [-38.2, 56.7]], [[-41.2, -8.7], [19.2, -11], [20.5, 8], [-40.2, 10.5]], [[-44, -52], [16.7, -55.7], [18.2, -37], [-42.7, -34.2]]];
  halls.forEach((P, k) => {
    shell(o, P, H, S); solids.push([P, H]); P.forEach((p, i) => { const q = P[(i + 1) % 4], e = at0(p, q); band(o, [p, q], 0, 0.5, H - 0.9, H + 0.1, G); band(o, [p, q], 0, 0.9, 4.5, 5, G); if (i % 2) return;
      for (let s = 1.6; s < e.L - 6; s += 6.6) { o.quad(e.at(s, 0, 0.12), e.at(s + 5.2, 0, 0.12), e.at(s + 5.2, 3.7, 0.12), e.at(s, 3.7, 0.12), D); o.quad(e.at(s, 3.7, 0.14), e.at(s + 5.2, 3.7, 0.14), e.at(s + 5.2, 4.5, 0.14), e.at(s, 4.5, 0.14), K.PANEL(C.DARK)); o.quad(e.at(s + 0.6, 5.7, 0.12), e.at(s + 4.6, 5.7, 0.12), e.at(s + 4.6, 9, 0.12), e.at(s + 0.6, 9, 0.12), D); } });
    // the pavilion: glass below, a stone band, ribbed metal round the front (the north one is plain stone), a terrace rail on top
    const [e0, e1, n0, n1] = [[21, 43.7, 34, 52.5], [20, 42, -11, 7.5], [17, 39.2, -55.7, -37]][k], m = (n0 + n1) / 2, r = k ? 6 : 0.01;
    const f = smooth([[e1 - r, n0], [e1 - r * 0.28, n0 + (m - n0) * 0.42], [e1, m], [e1 - r * 0.28, n1 - (n1 - m) * 0.42], [e1 - r, n1]], 5), line = [[e0, n0], ...f, [e0, n1]];
    follow(o, line, 0, 4.7, D, -0.7); band(o, line, -0.7, 0.35, 4.5, 6, S); follow(o, line, 6, T - 0.9, k ? K.RIB(C.GREY) : W, 0); band(o, line, -0.4, 0.5, T - 0.9, T, G); o.top(line, T - 0.5); solids.push([line, T]);
    for (const [e, n] of [[e0 + 4, n0], [e1 - r, n0], [e0 + 4, n1], [e1 - r, n1]]) o.bar([e, 0, n], [e, 4.7, n], 0.5, S);
    if (k === 1) sign(o, [e1, n0], [e1, n1], (n1 - n0) / 2, 9.4, 13, 'بوليفارد', 'Boulevard', '#ffffff', 0.35);
  });
  // the courts: a stone gate between gold screens on the road side, planting, and white sails on masts
  for (const [a, b, c, d, g0, g1] of [[-39, 11, 21, 33.6, 8, 34], [-42, -33.6, 19, -11.4, -37, -11]]) {
    const nx = 5, ny = 2, w = (c - a) / nx, l = (d - b) / ny; o.flat([[a, b], [c, b], [c, d], [a, d]], 0.12, K.FLOOR);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = a + i * w, y = b + j * l, m = [x + w / 2, 13.6, y + l / 2], q = [[x, 8.2, y], [x + w, 8.2, y], [x + w, 8.2, y + l], [x, 8.2, y + l]];
      q.forEach((p, k) => { const z = q[(k + 1) % 4]; o.sheet((s, t) => { const u = [0, 1, 2].map((v) => mix(mix(p[v], z[v], s), m[v], t)); u[1] = mix(8.2 - Math.sin(s * Math.PI) * -0.9 * (1 - t), 13.6, t ** 1.7); return u; }, 4, 5, W, w, 20, 28); }); o.bar([m[0], 0, m[2]], [m[0], 14.2, m[2]], 0.16, K.PANEL(C.WHITE)); o.block([[m[0] - 1.6, m[2] - 1.3], [m[0] + 1.6, m[2] - 1.3], [m[0] + 1.6, m[2] + 1.3], [m[0] - 1.6, m[2] + 1.3]], 0, 0.7, S, K.GARDEN); }
    const p = [23, g0], q = [23, g1], e = at0(p, q), M = e.L / 2; box(o, p, q, M - 5, M + 5, 3, 1.2, 0, 11.5, S, K.ROOF); box(o, p, q, M - 5.3, M + 5.3, 3.2, 1.6, 10.6, 11.4, G); o.quad(e.at(M - 2.4, 0, 1.3), e.at(M + 2.4, 0, 1.3), e.at(M + 2.4, 5.4, 1.3), e.at(M - 2.4, 5.4, 1.3), K.LOBBY);
    for (const [s0, s1] of [[0.4, M - 5], [M + 5, e.L - 0.4]]) box(o, p, q, s0, s1, 0.4, 0.3, 0, 8.6, K.PERF(1)); sign(o, p, q, M, 8, 8, 'بوليفارد', 'Boulevard', '#5a3d1e', 1.35);
  }
  return { o, h: 0.2, solids };
}

/* ---------- Centrepoint, the building with the great ribbed dome ---------- */
function oppa() {
  const o = shape(), P = OUT.oppa, H = 17, e = 13, n = -2; shell(o, P, H, K.ARCADE(C.CREAM)); P.forEach((p, i) => band(o, [p, P[(i + 1) % 4]], -0.8, 1.2, H - 0.4, H + 0.7, K.PANEL(C.CREAM)));
  o.turn(e, n, [[20, H - 1], [20, H + 3]], K.PANEL(C.CREAM), 40); o.turn(e, n, [[15.4, H + 3], [15.4, H + 10]], K.PANE(C.DARK), 40); for (let i = 0; i < 24; i++) { const a = i / 12 * Math.PI; o.bar([e + Math.cos(a) * 17.6, H + 3, n + Math.sin(a) * 17.6], [e + Math.cos(a) * 17.6, H + 10, n + Math.sin(a) * 17.6], 0.6, K.PANEL(C.CREAM)); } o.turn(e, n, [[15.6, H + 10], [19, H + 10], [19, H + 11.6], [16.5, H + 11.8]], K.PANEL(C.CREAM), 40);
  const D = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; D.push([Math.cos(a) * 16.5 + 0.02, H + 11.8 + Math.sin(a) * 15.5]); } o.turn(e, n, D, K.RIB(C.BEIGE), 48, 48); o.turn(e, n, [[2, H + 27], [2, H + 30], [1, H + 31], [0.3, H + 36], [0.01, H + 37]], K.PANEL(C.CREAM), 14);
  const [p, q] = [P[3], P[0]]; box(o, p, q, 72, 108, 8, 5, 0, 20, K.PANEL(C.CREAM), K.ROOF); box(o, p, q, 78, 102, 4, 5.3, 0, 12, K.PANE(C.DARK)); sign(o, p, q, 90, 16, 20, 'سنتربوينت', 'Centrepoint', '#3a2a1c', 5.7); return { o, h: H + 2, solids: [[ring(e, n, 19, 16), H + 28]] };
}

/* ---------- Jeddah Super Dome: 210 m across and 46 m high, no columns ---------- */
function superdome() {
  const o = shape(), R = 105, Q = 142.5, G = Math.asin(100 / Q); // a cap cut from a ball, 100 m to its foot and 41 m high above the ring
  o.sheet((s, t) => { const a = s * Math.PI * 2, g = G * (1 - t); return [Math.cos(a) * Math.sin(g) * Q, 46 - Q + Math.cos(g) * Q, Math.sin(a) * Math.sin(g) * Q]; }, 72, 16, K.SHELL, 616, 0, 130, true); o.turn(0, 0, [[R, 0], [R, 5], [99, 5.6]], K.PANEL(C.GREY), 72);
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 4 * Math.PI, c = [Math.cos(a), Math.sin(a)], p = [c[0] * R + c[1] * 9, c[1] * R - c[0] * 9], q = [c[0] * R - c[1] * 9, c[1] * R + c[0] * 9]; box(o, p, q, 0, 18, 12, 9, 0, 8, K.PANEL(C.WHITE), K.PANEL(C.WHITE)); box(o, p, q, 3, 15, 2, 9.2, 0, 5.5, K.PANE(C.DARK)); }
  return { o, h: 9, solids: [[ring(0, 0, 94, 24), 14], [ring(0, 0, 80, 24), 27], [ring(0, 0, 56, 24), 39], [ring(0, 0, 32, 16), 47]], out: ring(0, 0, R, 40) };
}

/* ---------- Sail Tower: 264 m, woven fins, a head cut on the slope ---------- */
function sail() {
  const o = shape(), A = [-41, -52.2], e = at0(A, [67.9, -15.9]), W = 62, D = 28, H = 264, c = [[0, 0], [W, 0], [W, -D], [0, -D]], top = [H - 30, H, H - 12, H - 42];
  c.forEach(([s, d], i) => { const j = (i + 1) % 4, [s1, d1] = c[j]; o.sheet((x, t) => { const h = mix(8, mix(top[i], top[j], x), t); return e.at(mix(s, s1, x), h, mix(d, d1, x)); }, 8, 40, K.LATTICE, Math.hypot(s1 - s, d1 - d), 8, H); });
  const roof = [0, 1, 2, 3].map((i) => e.at(c[i][0], top[i] - 1.5, c[i][1])); o.quad(...roof, K.DARK); const q = c.map(([s, d]) => flat2(e.at(s, 0, d))); o.block(q, 0, 8, K.LOBBY, null);
  const base = [[-41, -52.2], [67.9, -15.9], [55.6, 52.2], [-67.9, 39]]; o.block(base, 0, 7, K.PANE(C.DARK), K.GARDEN); const r = ring(30, 18, 24, 40); o.block(r, 7, 34, K.LATTICE, K.ROOF); // the round low wing
  return { o, h: 8, solids: [[q, 250], [r, 35]], out: base };
}

/* ---------- Al Rahmah, the mosque on the water: twelve white walls on piles under a pale green dome, one minaret, arcades roofed with little domes ---------- */
function rahma() {
  const o = shape(), P = OUT.rahma, W = K.PANEL(C.WHITE), F = 2.4, H = 11.4, piles = (pts) => pts.forEach(([e, n]) => o.bar([e, -1, n], [e, F - 0.7, n], 0.8, K.PANEL(C.GREY)));
  const arch = (e, s, w, h0, h1, d, k) => { o.quad(e.at(s - w / 2, h0, d), e.at(s + w / 2, h0, d), e.at(s + w / 2, h1, d), e.at(s - w / 2, h1, d), k); o.sheet((x, t) => e.at(s + Math.cos(Math.PI * (1 - x)) * w / 2 * mix(1, 0.02, t), h1 + Math.sin(Math.PI * x) * w / 2 * mix(1, 0.02, t), d), 10, 1, k, w, h1, h1 + w / 2, true); };
  // the prayer hall
  const floor = offset([...P, P[0]], 1.1).slice(0, -1); o.block(floor, F - 0.8, F, W, W); o.flat(floor, F - 0.8, K.PANEL(C.GREY)); piles(offset([...P, P[0]], -2).slice(0, -1)); piles(ring(0, 0, 9, 8));
  P.forEach((p, i) => { const q = P[(i + 1) % P.length], e = at0(p, q), L = e.L, m = L / 2; o.quad(e.at(0, F), e.at(L, F), e.at(L, H), e.at(0, H), W); o.bar(e.at(0, F, 0.1), e.at(0, H + 0.4, 0.1), 0.55, W);
    if (i % 3 === 1) { arch(e, m - 3, 1.5, F + 1, H - 3.2, 0.12, K.PANE(C.DARK)); arch(e, m + 3, 1.5, F + 1, H - 3.2, 0.12, K.PANE(C.DARK)); const c = e.at(m, 0, 0); o.turn(c[0], c[2], [[0.2, F - 0.4], [1.7, F + 0.8], [1.7, H + 1.4], [0.02, H + 1.4]], W, 20); }
    else { for (const s of i % 3 ? [m - L * 0.2, m + L * 0.2] : [m]) o.quad(e.at(s - 1.7, F + 0.9, 0.18), e.at(s + 1.7, F + 0.9, 0.18), e.at(s + 1.7, H - 1.9, 0.18), e.at(s - 1.7, H - 1.9, 0.18), K.RIB(C.CREAM)); if (i % 3 === 0) for (const s of [m - L * 0.36, m + L * 0.36]) arch(e, s, 1.3, F + 1, H - 3.2, 0.12, K.PANE(C.DARK)); }
    o.quad(e.at(0, H - 1.5, 0.22), e.at(L, H - 1.5, 0.22), e.at(L, H - 0.6, 0.22), e.at(0, H - 0.6, 0.22), K.PANEL(C.CREAM)); for (let s = 0.5; s < L - 0.3; s += 0.95) o.quad(e.at(s - 0.3, H, 0.1), e.at(s + 0.3, H, 0.1), e.at(s + 0.05, H + 0.75, 0.1), e.at(s - 0.05, H + 0.75, 0.1), W); });
  o.flat(P, H, W); o.turn(0, 0, [[11, H], [11, H + 0.9], [10.4, H + 0.9]], W, 48); const D = Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI / 2; return [Math.cos(a) * 10.4 + 0.02, H + 0.9 + Math.sin(a) * 5.4]; }); o.turn(0, 0, D, K.PANEL(C.TEALPALE), 48);
  for (let i = 0; i < 16; i++) { const a = i / 8 * Math.PI, c = [Math.cos(a), Math.sin(a)], f = (w, r, h) => [c[0] * r - c[1] * w, H + 0.9 + h, c[1] * r + c[0] * w]; o.quad(f(-1.5, 10.42, 0.9), f(1.5, 10.42, 0.9), f(1.4, 10.16, 1.75), f(-1.4, 10.16, 1.75), K.DARK); } o.turn(0, 0, [[0.14, H + 6], [0.14, H + 7], [0.32, H + 7.3], [0.1, H + 7.6], [0.02, H + 9]], K.METAL, 10);
  // the minaret: square foot, eight-sided shaft, a flaring balcony, an open lantern
  const me = -8.5, mn = 23.5, sq = (r) => rect2(me, mn, r); o.block(sq(2.1), F - 0.8, 15, W); o.block(sq(2.5), 15, 15.7, W); o.turn(me, mn, [[1.75, 15.7], [1.6, 28.5], [2.6, 31.2], [2.6, 32.4], [2.45, 32.4], [2.45, 31.5], [1.3, 31.5]], W, 8); o.turn(me, mn, [[0.8, 31.5], [0.8, 36.2]], K.PANEL(C.CREAM), 8);
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 4 * Math.PI; o.bar([me + Math.cos(a) * 1.35, 31.5, mn + Math.sin(a) * 1.35], [me + Math.cos(a) * 1.35, 36.2, mn + Math.sin(a) * 1.35], 0.2, W); } o.turn(me, mn, [[1.5, 36.2], [2, 36.9], [2, 37.5], [1.25, 37.5], [1.25, 39], [1, 40.2], [0.5, 41], [0.12, 41.3], [0.02, 43.6]], W, 16); for (const [e, n] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) o.quad([me + e * 2.12 - n * 0.5, 9, mn + n * 2.12 + e * 0.5], [me + e * 2.12 + n * 0.5, 9, mn + n * 2.12 - e * 0.5], [me + e * 2.12 + n * 0.5, 12.6, mn + n * 2.12 - e * 0.5], [me + e * 2.12 - n * 0.5, 12.6, mn + n * 2.12 + e * 0.5], K.DARK);
  // the arcades round the outer court, as the satellite sees them
  const deck = [[-41, -15], [-21, -23.2], [-17.8, -14], [-8.8, 21], [25, 5.8], [33.9, 2.6], [38, 12], [45.6, 35], [38.6, 45.5], [27, 41], [24, 33], [8, 37], [11.8, 46.6], [-13.4, 56.2], [-20.4, 37.3]]; o.block(deck, F - 0.9, F, W, K.FLOOR); o.flat(deck, F - 0.9, K.PANEL(C.GREY)); piles(deck.map(([e, n]) => [e * 0.96, n * 0.96 + 0.6]));
  for (const [a, b, n] of [[[-13, 54], [10.5, 45], 6], [[-21.5, 35], [-38.5, -13], 13], [[-11, 19], [-21, -19], 10], [[-8, 23.5], [33, 5.5], 11], [[36, 12], [43, 33], 5], [[29.5, 39.5], [38, 42.8], 2], [[6, 38.5], [24.5, 31.5], 5]]) {
    const e = at0(a, b), w = e.L / n; for (const d of [-1.7, 1.7]) { o.quad(e.at(0, F, d), e.at(e.L, F, d), e.at(e.L, 8, d), e.at(0, 8, d), K.ARCADE(C.WHITE), n * 5.2, 0, 5.38); } for (const s of [0, e.L]) o.quad(e.at(s, F, -1.7), e.at(s, F, 1.7), e.at(s, 8, 1.7), e.at(s, 8, -1.7), K.ARCADE(C.WHITE), 5.2, 0, 5.38);
    const roof = [e.at(0, 0, 1.7), e.at(e.L, 0, 1.7), e.at(e.L, 0, -1.7), e.at(0, 0, -1.7)].map(flat2); o.flat(area(roof) > 0 ? roof : roof.reverse(), 8, W); for (let i = 0; i < n; i++) { const c = e.at((i + 0.5) * w, 0, 0); o.turn(c[0], c[2], [[1.5, 8], [1.42, 8.5], [1.1, 9.05], [0.6, 9.4], [0.02, 9.5]], W, 14); } }
  for (const [e, n] of [[-6, 45], [2, 41], [8, 30], [15, 27], [22, 24], [30, 21], [35, 30]]) { const q = rect2(e, n, 3.2); q.forEach((p, i) => { const r = q[(i + 1) % 4]; o.quad([p[0], 6.2, p[1]], [r[0], 6.2, r[1]], [mix(e, r[0], 0.04), 8.6, mix(n, r[1], 0.04)], [mix(e, p[0], 0.04), 8.6, mix(n, p[1], 0.04)], K.PANEL(C.SAND)); }); o.bar([e, F, n], [e, 8.6, n], 0.12, K.METAL); } // canopies
  return { o, h: 9, solids: [[P, 17], [sq(3), 43]], out: [[-41.5, -15], [-21, -24], [-4, -21.5], [12.5, -17.5], [20.6, -1.3], [38, 10], [46.5, 35], [38.6, 46.5], [12, 47.5], [-13.4, 57], [-21, 38]] };
}
const rect2 = (e, n, r) => [[e - r, n - r], [e + r, n - r], [e + r, n + r], [e - r, n + r]];

/* ---------- Al Jawharah, the stadium of King Abdullah Sports City: 24 white sails round the opening, ribbed grey skin, lattice triangles below ---------- */
function jawhara() {
  const o = shape(), N = 24, S = Math.PI * 2 / N, ray = (poly) => (a) => { const x = Math.cos(a), y = Math.sin(a); let m = 0; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], ex = q[0] - p[0], ey = q[1] - p[1], k = x * ey - y * ex; if (Math.abs(k) < 1e-9) return; const t = (p[0] * ey - p[1] * ex) / k, u = (p[0] * y - p[1] * x) / k; if (t > 0 && u >= -1e-6 && u <= 1.000001) m = Math.max(m, t); }); return m; }, R1 = ray(OUT.jawhara), R0 = ray(OUT.jawharaIn);
  // the skin in section, from the foot over the shoulder to the edge of the opening: how far out, how high
  const cut = [[0.88, 0], [0.93, 9], [0.97, 17], [0.995, 23], [1, 27], [0.985, 31], [0.95, 34.5], [0.88, 38], [0.76, 41], [0.6, 43.2], [0.3, 45], [0, 46]], M = cut.length - 1, at = (a, v, up = 0) => { const i = Math.min(M - 1, Math.floor(v)), f = v - i, t = mix(cut[i][0], cut[i + 1][0], f), r = mix(R0(a), R1(a), t); return [Math.cos(a) * r, mix(cut[i][1], cut[i + 1][1], f) + up, Math.sin(a) * r]; };
  o.sheet((s, t) => at(s * Math.PI * 2, t * M), 96, M, K.RIB(C.GREY), 860, 0, 90, true);
  for (let i = 0; i < N; i++) { const a = i * S, tip = 9; o.sheet((s, t) => { const k = 1 - t, b = a + (s - 0.5) * S * mix(0.02, 1, k), v = mix(M, tip, t); return at(b, v, 0.35 + Math.sin(Math.PI * s) * 2.2 * k * (0.4 + t)); }, 6, 8, K.SHELL, 20, 0, 34);
    const node = a + S / 2; o.sheet((s, t) => { const b = node + (s - 0.5) * S * mix(0.94, 0.02, t), p = at(b, t * 3.6); return [p[0] * 1.006, p[1], p[2] * 1.006]; }, 4, 8, K.LATTICE, 30, 0, 26, true);
    for (const d of [-0.5, 0.5]) { const path = (f0, v0, f1, v1, r, k) => { let q = null; for (let j = 0; j <= 6; j++) { const p = at(node + mix(f0, f1, j / 6) * S, mix(v0, v1, j / 6), 0.3); if (q) o.bar(q, p, r, k); q = p; } }; path(d, 0, 0, 3.6, 0.75, K.PANEL(C.GREY)); path(0, 3.6, d, tip, 0.45, K.PANEL(C.GREY)); } }
  o.sheet((s, t) => { const p = at(s * Math.PI * 2, M); return [p[0], 46.4 - t * 3, p[2]]; }, 72, 1, K.PANEL(C.WHITE), 460, 0, 3);
  // the bowl of seats and the pitch, turned as the satellite shows it
  const g = -0.44, el = (a) => { const b = a - g, r = 1 / Math.hypot(Math.cos(b) / 67, Math.sin(b) / 46); return [Math.cos(a) * r, Math.sin(a) * r]; }; o.top(Array.from({ length: 48 }, (_, i) => el(i / 24 * Math.PI)), 0.6);
  o.sheet((s, t) => { const a = s * Math.PI * 2, p = el(a), r = R0(a) + (R1(a) - R0(a)) * 0.62, step = t > 0.5 ? 3 : 0; return [mix(p[0], Math.cos(a) * r, t), 1 + t * 34 + step, mix(p[1], Math.sin(a) * r, t)]; }, 72, 8, K.PANEL(C.ROSE), 520, 1, 60); o.sheet((s, t) => { const a = s * Math.PI * 2, p = el(a), r = R0(a) + (R1(a) - R0(a)) * 0.62; return [mix(p[0], Math.cos(a) * r, 0.5 + t * 0.06), 18 + t * 5.4, mix(p[1], Math.sin(a) * r, 0.5 + t * 0.06)]; }, 72, 1, K.LOBBY, 520, 0, 5);
  return { o, h: 46 };
}

/* ---------- Jeddah Municipality: four pale stone piers with sea-green glass hung between them, on a long low office block ---------- */
function amana() {
  const o = shape(), P = OUT.amana, B = K.PANEL(C.BEIGE), H = 84, Q = [[-27.4, -11.2], [9.8, 22.3], [-20, 48.4], [-57.2, 14.9]]; shell(o, P, 14, B);
  P.forEach((p, i) => { if (i === 0) return; const e = at0(p, P[(i + 1) % P.length]); if (e.L > 5) for (const h of [3.2, 8.2]) o.quad(e.at(0.8, h, 0.15), e.at(e.L - 0.8, h, 0.15), e.at(e.L - 0.8, h + 2.1, 0.15), e.at(0.8, h + 2.1, 0.15), K.PANE(C.DARK)); });
  Q.forEach((p, i) => { const q = Q[(i + 1) % 4], z = Q[(i + 3) % 4], e = at0(p, q), b = at0(z, p), w = i % 2 ? 10.5 : 13, d = i % 2 ? 13 : 10.5, L = e.L, wq = i % 2 ? 10.5 : 13; // one pier at each corner, glass hung between
    const pier = [[0, 0], [w, 0], [w, -d], [0, -d]].map(([s, k]) => flat2(e.at(s, 0, k))); o.block(pier, 0, H - (i % 2 ? 2 : 0), B, K.ROOF); void b;
    o.quad(e.at(w, 14, -2.2), e.at(L - wq, 14, -2.2), e.at(L - wq, H - 11, -2.2), e.at(w, H - 11, -2.2), K.PANE(C.SEA)); o.quad(e.at(w, H - 11, -0.8), e.at(L - wq, H - 11, -0.8), e.at(L - wq, H - 4, -0.8), e.at(w, H - 4, -0.8), B); o.quad(e.at(w, H - 11, -2.2), e.at(L - wq, H - 11, -2.2), e.at(L - wq, H - 11, -0.8), e.at(w, H - 11, -0.8), B);
    const n = 6, k = (L - w - wq) / n; for (let j = 0; j < n; j++) o.quad(e.at(w + (j + 0.18) * k, H - 9.6, -0.65), e.at(w + (j + 0.82) * k, H - 9.6, -0.65), e.at(w + (j + 0.82) * k, H - 5.4, -0.65), e.at(w + (j + 0.18) * k, H - 5.4, -0.65), K.PANE(C.SEA));
    for (const h of [30, 52, 74]) for (const s of [2.6, L - 2.6]) o.quad(e.at(s - 0.7, h - 4, 0.15), e.at(s + 0.7, h - 4, 0.15), e.at(s + 0.7, h, 0.15), e.at(s - 0.7, h, 0.15), K.DARK); });
  o.flat(Q, H - 4.2, K.ROOF); barrel(o, [[-9.5, 5.7], [-2, -2.5], [5.5, -10.8], [13, -19]], 9.5, 13, 7, K.RIB(C.WHITE)); o.turn(21.5, -33, [[21, 13.2], [20, 15], [8, 19.5], [8, 20.5], [0.02, 21.2]], K.PANE(C.TEALPALE), 40);
  return { o, h: 14, solids: [[Q, H]] };
}

/* ---------- Islamic Development Bank: a square stone tower with cut corners, hollowed on the side of the great road, behind a colonnade ---------- */
function isdb() {
  const o = shape(), a = 32.7, b = 4.1, H = 107, V = [[b, -a], [a, -b], [a, b], [b, a], [-b, a], [-a, b], [-a, -b], [-b, -a]], win = (p, q, r, s, L) => o.quad(p, q, r, s, K.SQUARES, L * 2, 4, 4 + (r[1] - q[1]) * 0.78);
  V.forEach((p, i) => { const q = V[(i + 1) % 8], e = at0(p, q), L = e.L; o.quad(e.at(0, 101), e.at(L, 101), e.at(L, H), e.at(0, H), K.STONE);
    if (i !== 4) { win(e.at(0, 0), e.at(L, 0), e.at(L, 101), e.at(0, 101), L); return; }
    const l = 5, r = 35, D = -25, lo = 14, hi = 93; o.quad(e.at(0, 0), e.at(l, 0), e.at(l, 101), e.at(0, 101), K.STONE); o.quad(e.at(r, 0), e.at(L, 0), e.at(L, 101), e.at(r, 101), K.STONE); o.quad(e.at(l, hi), e.at(r, hi), e.at(r, 101), e.at(l, 101), K.STONE); o.quad(e.at(l, 0), e.at(r, 0), e.at(r, lo), e.at(l, lo), K.LOBBY);
    o.quad(e.at(l, lo, 0), e.at(r, lo, 0), e.at(r, lo, D), e.at(l, lo, D), K.FLOOR); o.quad(e.at(l, hi, D), e.at(r, hi, D), e.at(r, hi, 0), e.at(l, hi, 0), K.STONE); o.quad(e.at(l, lo, D), e.at(r, lo, D), e.at(r, hi, D), e.at(l, hi, D), K.PANE(C.DARK));
    win(e.at(l, lo, 0), e.at(l, lo, D), e.at(l, hi, D), e.at(l, hi, 0), 25); win(e.at(r, lo, D), e.at(r, lo, 0), e.at(r, hi, 0), e.at(r, hi, D), 25);
    const m = 20, k = -5, t = 86; win(e.at(l, lo, k), e.at(m, lo, k), e.at(m, t, k), e.at(l, t, k), m - l); win(e.at(m, lo, k), e.at(m, lo, D), e.at(m, t, D), e.at(m, t, k), 20); o.quad(e.at(l, t, k), e.at(m, t, k), e.at(m, t, D), e.at(l, t, D), K.ROOF); });
  o.flat(V, H - 0.8, K.ROOF); o.turn(0, 0, [[6, H - 0.8], [6, H + 0.6], [0.02, H + 1.6]], K.PANE(C.TEALPALE), 24);
  const w = [-81, 41], n = [-1, 121], Z = K.PANEL(C.SAND); for (const [p, q] of [[w, [-6, -35]], [n, w], [[101, 18], n]]) { const e = at0(p, q); for (let s = 1; s < e.L; s += 7.4) box(o, p, q, s - 0.8, s + 0.8, 3, 1.6, 0, 12, Z); box(o, p, q, -1, e.L + 1, 3.2, 1.8, 12, 14, Z); }
  return { o, h: 14, solids: [[V, H]], out: [w, [-6, -36], [48, -72], [101, 15], n] };
}

/** from: the compass side its front is best seen from */
const M = (id, name, en, lng, lat, from, build) => ({ id, name, en, lng, lat, from, mall: true, make() { const { o, h, solids = [], out = OUT[id], clear, palms } = build(); return { o, palms, solids: [[out, h], ...solids, ...(o.solid ?? [])], clear: clear ?? offset([...out, out[0]], 5).slice(0, -1) }; } });

export const MALLS = [
  M('stars', 'ستارز أفينيو', "Stars Avenue", 39.1288259, 21.5735799, 215, stars),
  M('souls', 'سولز', "SOUL'S Mall", 39.1275007, 21.5772308, 245, souls),
  M('redsea', 'رد سي مول', "Red Sea Mall", 39.1110015, 21.6277247, 60, redsea),
  M('arabia', 'مول العرب', "Mall of Arabia", 39.1560712, 21.6326338, 325, arabia),
  M('andalus', 'الأندلس مول', "Al Andalus Mall", 39.2181329, 21.5069526, 50, andalus),
  M('salaam', 'السلام مول', "Al Salaam Mall", 39.2231322, 21.5072743, 235, salaam),
  M('park', 'جدة بارك', "Jeddah Park", 39.1847914, 21.5561845, 0, park),
  M('aziz', 'عزيز مول', "Aziz Mall", 39.196676, 21.5761813, 100, aziz),
  M('uwalk', 'يو ووك', "U Walk", 39.1409102, 21.5828331, 175, uwalk),
  M('serafi', 'الصيرفي ميجا مول', "Serafi Mega Mall", 39.1853644, 21.5607849, 185, serafi),
  M('haifaa', 'هيفاء مول', "Haifaa Mall", 39.1773776, 21.5274247, 165, haifaa),
  M('flamingo', 'فلامنجو مول', "Flamingo Mall", 39.2028282, 21.5521008, 95, flamingo),
  M('roshan', 'روشان مول', "Roshan Mall", 39.1090861, 21.6660283, 130, roshan),
  M('village', 'ذا فيلج', "The Village", 39.1704058, 21.7740509, 160, village),
  M('blvd', 'بوليفارد', "Boulevard KSA", 39.1253, 21.5697, 85, blvd),
  M('oppa', 'سنتربوينت القبة', "Centrepoint Dome", 39.1410407, 21.6066791, 95, oppa),
  M('superdome', 'جدة سوبر دوم', 'Jeddah Super Dome', 39.1517293, 21.7491925, 120, superdome),
  M('sail', 'برج الشراع', 'Sail Tower', 39.108084, 21.622879, 215, sail),
  M('rahma', 'مسجد الرحمة', 'Al Rahmah Mosque', 39.1008258, 21.6487221, 130, rahma),
  M('jawhara', 'ملعب الجوهرة', 'Al Jawharah Stadium', 39.1642727, 21.763223, 200, jawhara),
  M('amana', 'أمانة محافظة جدة', 'Jeddah Municipality', 39.1677346, 21.5005343, 150, amana),
  M('isdb', 'البنك الإسلامي للتنمية', 'Islamic Development Bank', 39.2018371, 21.4753604, 320, isdb),
];
