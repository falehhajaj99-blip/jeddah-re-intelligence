/** Land-use zones read from the Jeddah Local Plan Atlas 1445H (أمانة محافظة جدة): 15 municipality maps, placed on the
 *  street network and read by colour. The colour key is the regulations document's own (p.20-21).
 *  The number is what the map tiles and the grid store; `zone` links it to the building rules in lib/zoning.ts. */
import type { ZoneKey } from './zoning';

type Z = { code: string; ar: string; en: string; color: string; zone?: ZoneKey };
export const ATLAS_AREA: Record<number, Z> = {
  1: { code: 'س ف', ar: 'مناطق الفيلات', en: 'Villa zone', color: '#FFFF00', zone: 'sf' },
  2: { code: 'س ف ع', ar: 'فيلات وعمائر طابقين', en: 'Villas and 2-floor buildings', color: '#C0C000', zone: 'sfa' },
  3: { code: 'س ع', ar: 'مناطق العمارات', en: 'Apartment buildings', color: '#F0B400', zone: 'sa' },
  7: { code: 'ت ب', ar: 'المناطق البحرية', en: 'Seafront zone', color: '#D0D8A0', zone: 'tb' },
  8: { code: 'س و', ar: 'سكني غير مخطط (أحياء قائمة)', en: 'Unplanned residential (existing quarters)', color: '#C09000' },
  9: { code: 'م خ', ar: 'منطقة تنمية خاصة', en: 'Special development area', color: '#FFD0A0', zone: 'other' },
  10: { code: 'خدمات', ar: 'خدمات حكومية', en: 'Government services', color: '#6068D0' },
  11: { code: 'خدمات', ar: 'خدمات تعليمية', en: 'Education', color: '#80A8FF' },
  12: { code: 'خدمات', ar: 'خدمات صحية', en: 'Health', color: '#A0FFFF' },
  14: { code: 'خدمات', ar: 'حدائق ومناطق خضراء', en: 'Parks and green areas', color: '#60A000' },
  16: { code: 'ت خ', ar: 'مركز تجاري', en: 'Commercial centre', color: '#BE000A', zone: 'other' },
  17: { code: 'متعدد', ar: 'منطقة متعددة الاستخدام لها نظامها', en: 'Mixed-use area with its own rules', color: '#FF8284', zone: 'other' },
  18: { code: 'ص 1', ar: 'مستودعات وورش وصناعات خفيفة', en: 'Warehouses, workshops, light industry', color: '#FFD0FF', zone: 'other' },
  19: { code: 'ص 2', ar: 'مدينة صناعية', en: 'Industrial city', color: '#C890FF', zone: 'other' },
  20: { code: 'س ق', ar: 'أراضٍ غير مخططة لتوسع سكني', en: 'Unplanned land for future housing', color: '#FFECB0' },
  21: { code: 'خ 3', ar: 'مشاريع القرى المتكاملة (خارج النطاق العمراني)', en: 'Integrated villages (outside the built-up area)', color: '#FFFFB0', zone: 'other' },
  22: { code: 'ت م', ar: 'المنطقة المركزية', en: 'Central area', color: '#FA4046', zone: 'other' },
  24: { code: 'ص 3', ar: 'صناعات بتروكيماوية', en: 'Petrochemical industry', color: '#8000FF', zone: 'other' },
  25: { code: 'خ', ar: 'المنطقة التاريخية', en: 'Historic district', color: '#D8966E', zone: 'other' },
};
export type StripKey = 'th1' | 'th2' | 'tr1' | 'tr';
/** Commercial strips drawn along the streets. */
export const ATLAS_STRIP: Record<number, Omit<Z, 'zone'> & { k: StripKey }> = {
  4: { k: 'th1', code: 'ت ح1', ar: 'محور تجاري رئيس', en: 'Main commercial axis', color: '#E61E1E' },
  23: { k: 'th2', code: 'ت ح2', ar: 'محور تجاري ثانوي', en: 'Secondary commercial axis', color: '#78321E' },
  5: { k: 'tr1', code: 'ت ر1', ar: 'شارع تجاري رئيس', en: 'Main commercial street', color: '#964B0A' },
  6: { k: 'tr', code: 'ت ر', ar: 'شارع تجاري محلي', en: 'Local commercial street', color: '#F08214' },
};
export const ATLAS_SRC = { ar: 'أطلس المخطط المحلي، أمانة محافظة جدة 1445هـ', en: 'Local Plan Atlas, Jeddah Municipality, 1445H' };

export type AtlasHit = { area: number | null; strip: number | null; near: number | null };

/** The zone key the building rules use. A local commercial street takes the rule of the area behind it. */
export function atlasZone(h: AtlasHit): ZoneKey | null {
  if (h.strip) { const k = ATLAS_STRIP[h.strip].k; return k !== 'tr' ? k : h.area === 1 || h.area === 2 ? 'tr_sf' : h.area === 3 || h.area === 8 ? 'tr_sa' : null; }
  return h.area ? ATLAS_AREA[h.area].zone ?? null : null;
}

/** Counts of codes → the zone. A strip counts only when it really covers part of the plot. */
export function readCounts(inside: Map<number, number>, around: Map<number, number>): AtlasHit {
  const area = new Map<number, number>(), strip = new Map<number, number>(); let n = 0;
  for (const [c, k] of inside) { n += k; const a = c & 31, s = c >> 5; if (ATLAS_AREA[a]) area.set(a, (area.get(a) ?? 0) + k); if (ATLAS_STRIP[s]) strip.set(s, (strip.get(s) ?? 0) + k); }
  const top = (m: Map<number, number>) => [...m].sort((x, y) => y[1] - x[1])[0];
  const other = new Map<number, number>(); let m = 0;
  for (const [c, k] of around) { m += k; const a = c & 31; if (ATLAS_AREA[a]) other.set(a, (other.get(a) ?? 0) + k); }
  const a = top(area)?.[0] ?? null, s = top(strip);
  const b = [...other].filter(([k, v]) => k !== a && v > m * 0.15).sort((x, y) => y[1] - x[1])[0]?.[0] ?? null;
  return { area: a, strip: s && s[1] >= n * 0.12 ? s[0] : null, near: b };
}

/** One number for the offers list: strip * 32 + area. */
export const atlasCode = (h: AtlasHit) => ((h.strip ?? 0) << 5) | (h.area ?? 0);
export const fromCode = (c: number): AtlasHit => ({ area: c & 31 || null, strip: c >> 5 || null, near: null });

/** What the Atlas shows, in words: the strip first, then the area behind it. */
export function atlasText(h: AtlasHit, ar: boolean): string {
  const f = (z: { code: string; ar: string; en: string }) => `${z.code} · ${ar ? z.ar : z.en}`;
  const s = h.strip ? f(ATLAS_STRIP[h.strip]) : '', a = h.area ? f(ATLAS_AREA[h.area]) : '';
  return s && a ? (ar ? `${s}، وخلفه ${a}` : `${s}; behind it ${a}`) : s || a;
}

const SERVICE = [10, 11, 12, 14];
/** Areas the general tables give no figures for, and the honest reason. */
export function atlasGap(h: AtlasHit): { ar: string; en: string } | null {
  if (h.strip || !h.area) return null;
  if (h.area === 8) return { ar: 'وثيقة الأنظمة لا تعرّف الرمز س و ولا تضع له جدولاً، فاسأل الأمانة عن نظام هذه القطعة.', en: 'The regulations document doesn\u2019t define the code س و or give it a table, so ask the Municipality for this plot\u2019s rules.' };
  if (h.area === 20) return { ar: 'وثيقة الأنظمة لا تعرّف الرمز س ق ولا تضع له جدولاً. يلزم مخطط معتمد أولاً، فاسأل الأمانة.', en: 'The regulations document doesn\u2019t define the code س ق or give it a table. An approved subdivision plan comes first, so ask the Municipality.' };
  if (SERVICE.includes(h.area)) return { ar: `الأطلس يخصص هذا الموقع لاستعمال: ${ATLAS_AREA[h.area].ar}. إن كانت قطعتك بجواره فاختر نطاقها بنفسك.`, en: `The Atlas sets this spot aside for: ${ATLAS_AREA[h.area].en}. If your plot is next to it, choose its zone yourself.` };
  return null;
}
