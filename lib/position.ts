/** Where a pinned ad stands: on the sea or the Corniche, on a main street, behind one, or inside the district (commercial
 *  plots apart from the rest).
 *  Loaded on the server and, on demand, in the browser: it carries the coast line (Overture Maps / OpenStreetMap). */
import COAST from './coast.json';
import { AXIS, type AxisKey } from './zoning';
import { axisDistance, behindAxis, isCorniche, offerAxis } from './axes';
import { commercialLand } from './bands';
import { MAIN_STREET, type Pos } from './landPrices';

const KX = Math.cos(21.6 * Math.PI / 180) * 111320, KY = 110720;
const LINES = (COAST as number[][]).map((l) => {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < l.length; i += 2) { b[0] = Math.min(b[0], l[i]); b[1] = Math.min(b[1], l[i + 1]); b[2] = Math.max(b[2], l[i]); b[3] = Math.max(b[3], l[i + 1]); }
  return { l, b };
});

/** Metres to the coast line, or Infinity beyond `limit`. */
export function seaDistance(lng: number, lat: number, limit = 400): number {
  const X = lng * 1e5, Y = lat * 1e5, kx = KX / 1e5, ky = KY / 1e5, mx = limit / kx, my = limit / ky;
  let best = Infinity;
  for (const { l, b } of LINES) {
    if (X < b[0] - mx || X > b[2] + mx || Y < b[1] - my || Y > b[3] + my) continue;
    for (let i = 0; i + 3 < l.length; i += 2) {
      if ((l[i + 1] < Y - my && l[i + 3] < Y - my) || (l[i + 1] > Y + my && l[i + 3] > Y + my)) continue;
      const ax = (l[i] - X) * kx, ay = (l[i + 1] - Y) * ky, dx = (l[i + 2] - l[i]) * kx, dy = (l[i + 3] - l[i + 1]) * ky, L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    }
  }
  return best <= limit ? best : Infinity;
}

type Row = { ptype?: string | null; title?: string | null; notes?: string | null; land_use?: string | null; lng: number | null; lat: number | null; loc_kind?: string | null; area_m2: number | null; street_w?: number | null; feat?: { w: number | null } | null };

/** Null when there is no confirmed pin. For flats and buildings only the sea matters: asking prices of flats up to
 *  400 m from it stand clearly above their district, while main streets make no difference to them. */
export function positionOf(o: Row): Pos | null {
  if (o.lng == null || o.lat == null || (o.loc_kind !== 'pin' && o.loc_kind !== 'manual')) return null;
  const sea = seaDistance(o.lng, o.lat);
  if (o.ptype !== 'land') return sea <= (o.ptype === 'apartment' ? 400 : 100) ? 's' : null;
  const ax = offerAxis(o);
  if (isCorniche(ax) || sea <= Math.max(100, Math.sqrt(o.area_m2 ?? 600) / 2 + 60)) return 's';
  if (ax || (o.street_w ?? o.feat?.w ?? 0) >= MAIN_STREET) return 'm';
  if (commercialLand({ title: o.title ?? '', notes: o.notes ?? null, land_use: o.land_use })) return 'c';
  return behindAxis(o) ? 'b' : 'i';
}

/** Nearest Corniche stretch or coast, for a tapped spot. */
export const seaside = (lng: number, lat: number) => Math.min(seaDistance(lng, lat), ...(Object.keys(AXIS) as AxisKey[]).filter(isCorniche).map((k) => axisDistance(k, lng, lat)));
