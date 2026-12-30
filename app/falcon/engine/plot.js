import { PMTiles } from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';

let file = null;
const inside = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
/** The estimated plot line around a point, as [lng, lat] corners, or null; `slack`: how many metres outside its line the point may lie; `want`: the plot's size in the ad, which decides between neighbours and may lie twice as far. One cut by a tile edge is left out: half a plot is worse than none. */
export async function plotAt(url, lng, lat, slack = 0, want = 0) {
  file ??= new PMTiles(url); const z = (await file.getHeader()).maxZoom, n = 2 ** z, s = Math.sin(lat * Math.PI / 180);
  const X = (lng + 180) / 360 * n, Y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n, tx = Math.floor(X), ty = Math.floor(Y), t = await file.getZxy(z, tx, ty); if (!t) return null;
  const l = new VectorTile(new PbfReader(new Uint8Array(t.data))).layers.plots; if (!l) return null; const E = l.extent, px = (X - tx) * E, py = (Y - ty) * E;
  let best = null, size = Infinity, off = slack * E * n / (40075016.686 * Math.cos(lat * Math.PI / 180)), by = null;
  const gap = (r) => { let m = Infinity; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const ex = r[i][0] - r[j][0], ey = r[i][1] - r[j][1], t = Math.max(0, Math.min(1, ((px - r[j][0]) * ex + (py - r[j][1]) * ey) / (ex * ex + ey * ey || 1))); m = Math.min(m, Math.hypot(px - r[j][0] - ex * t, py - r[j][1] - ey * t)); } return m; };
  for (let i = 0; i < l.length; i++) {
    const f = l.feature(i); if (f.type !== 3) continue;
    for (const ring of f.loadGeometry()) {
      const r = ring.map((p) => [p.x, p.y]); if (r.length < 4) continue; if (!inside(px, py, r)) { if (slack && !best) { const u = 40075016.686 * Math.cos(lat * Math.PI / 180) / n / E, big = r.reduce((s, p, j) => { const q = r[(j + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2 * u * u, fits = want && Math.abs(Math.abs(big) / want - 1) < 0.12, d = gap(r), g = d >= slack * (fits ? 2.2 : 1) / u ? Infinity : d - (fits ? slack * 2.2 / u : 0); if (g < off) { off = g; by = { r, whole: Number(f.properties.a) || null }; } } continue; } let a = 0; for (let j = 0, k = r.length - 1; j < r.length; k = j++) a += r[k][0] * r[j][1] - r[j][0] * r[k][1]; a = Math.abs(a);
      if (a < size) { size = a; best = { r, whole: Number(f.properties.a) || null, k: f.properties.k ?? null }; }
    }
  }
  if (!best && by) { best = by; size = 0; by.r.forEach((p, i) => { const q = by.r[(i + 1) % by.r.length]; size += p[0] * q[1] - q[0] * p[1]; }); size = Math.abs(size); }
  if (!best) return null; const m = 40075016.686 * Math.cos(lat * Math.PI / 180) / n / E, area = size / 2 * m * m;
  if (best.whole && area < best.whole * 0.9) return null; // cut by the edge of the tile
  if (area > 60000) return null; const pts = best.r.map(([x, y]) => [(tx + x / E) / n * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * (ty + y / E) / n))) * 180 / Math.PI]);
  const [a, b] = [pts[0], pts[pts.length - 1]]; if (a[0] === b[0] && a[1] === b[1]) pts.pop();
  return pts;
}
