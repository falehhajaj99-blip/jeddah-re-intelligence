/** Centre lines of the commercial axes and main commercial streets named in the Jeddah building-rules document, cut into
 *  the document's own segments. Lines: OpenStreetMap through Overture Maps. Cuts: the crossings the document names
 *  (Salam St, Taher Zamakhshari St, Prince Mohammed bin Abdulaziz St, Haramain Road, Palestine St, Al Amal St, the marine
 *  science roundabout). "ميدان فرس البحر" is on no open map: its place (21.6543 N) is read from the label on the
 *  Al Shati map of the Local Plan Atlas 1445H, where the 10-floor strip starts (within about 100 m). */
import DATA from './axes.json';
import { AXIS, type AxisKey } from './zoning';

const LINES = DATA as unknown as Record<AxisKey, number[][]>;
const KX = Math.cos(21.6 * Math.PI / 180) * 111320, KY = 110720;

/** Metres from a point to an axis' centre line. */
export function axisDistance(k: AxisKey, lng: number, lat: number): number {
  let best = Infinity;
  for (const l of LINES[k] ?? []) {
    for (let i = 0; i + 3 < l.length; i += 2) {
      const ax = (l[i] / 1e5 - lng) * KX, ay = (l[i + 1] / 1e5 - lat) * KY, bx = (l[i + 2] / 1e5 - lng) * KX, by = (l[i + 3] / 1e5 - lat) * KY;
      const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < best) best = d;
    }
  }
  return best;
}

export type Near = { k: AxisKey; d: number };
/** Axes within reach, nearest first; `reach` gives the limit for each axis. */
export function nearAxes(lng: number, lat: number, reach: (k: AxisKey) => number): Near[] {
  return (Object.keys(AXIS) as AxisKey[]).map((k) => ({ k, d: Math.round(axisDistance(k, lng, lat)) })).filter((x) => x.d <= reach(x.k)).sort((a, b) => a.d - b.d);
}

const DEPTH = { th1: 150, th2: 100, tr1: 75 } as const;
export const isCorniche = (k?: AxisKey | null) => !!k && k.startsWith('cor');
/** A tapped spot: the commercial depth plus half the road; the whole first row of blocks along the Corniche. */
export const plotAxes = (lng: number, lat: number) => nearAxes(lng, lat, (k) => (isCorniche(k) ? 300 : DEPTH[AXIS[k].zone as keyof typeof DEPTH] + 25));

const norm = (x: string) => x.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/عبد ال/g, 'عبدال').replace(/\s+/g, ' ').trim();
const names = (k: AxisKey) => (isCorniche(k) ? ['الكورنيش', 'خالد الفيصل'] : AXIS[k].ar.split(/[/()]/).map((x) => x.trim().replace(/^(شارع|طريق) /, '')).filter(Boolean)).map(norm);

/** The road's own name, the same for all its segments. */
export const roadOf = (k: AxisKey, ar: boolean) => AXIS[k][ar ? 'ar' : 'en'].split('/')[0].replace(/\(.*/, '').trim();

const BACK = /(?:ظهير|ضهير|خلف)\S*\s+(?:على\s+|من\s+)?(?:شارع|طريق)?\s*([^,،.\n]{3,40})/gu;
/** The axis a spot stands behind (ظهير): within that axis' depth in the document without facing it, or up to 400 m when
 *  the ad itself says it is behind that road. Ask only for a plot that faces no axis. */
export function behindAxis(o: { lng: number | null; lat: number | null; title?: string | null; notes?: string | null }): AxisKey | null {
  if (o.lng == null || o.lat == null) return null;
  const said = [...`${o.title ?? ''}\n${o.notes ?? ''}`.matchAll(BACK)].map((m) => norm(m[1]));
  const named = said.length ? nearAxes(o.lng, o.lat, () => 400).find((x) => names(x.k).some((n) => said.some((s) => s.includes(n)))) : undefined;
  return (named ?? plotAxes(o.lng, o.lat)[0])?.k ?? null;
}

/** A land ad with a confirmed pin: the axis its plot faces, or null. The pin is taken as the middle of the plot, so the
 *  road may be half a plot plus half the road away. A title that names the axis as the plot's own street ("في شارع …")
 *  may be further, up to the commercial depth. */
export function offerAxis(o: { lng: number | null; lat: number | null; area_m2: number | null; title?: string | null }): AxisKey | null {
  if (o.lng == null || o.lat == null) return null;
  const lim = Math.min(25 + Math.sqrt(o.area_m2 ?? 600) / 2 + 10, 180);
  const own = norm(o.title?.match(/في (?:شارع|طريق) ([^,،]+)/)?.[1] ?? '');
  const n = nearAxes(o.lng, o.lat, (k) => (own && names(k).some((x) => own.includes(x)) ? Math.max(lim, DEPTH[AXIS[k].zone as keyof typeof DEPTH] + 25) : lim));
  const rank = { th1: 0, th2: 1, tr1: 2 } as Record<string, number>;
  return n.sort((a, b) => rank[AXIS[a.k].zone] - rank[AXIS[b.k].zone] || a.d - b.d)[0]?.k ?? null;
}
