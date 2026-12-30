/** Which imported ads are not shown, and why. Works on the loaded list, so nothing is deleted:
 *  the original rows stay in the database and the rules can be changed at any time. */
export type CleanRow = {
  id: string; source?: string | null; source_url?: string | null; title: string; notes: string | null; ptype?: string | null; status?: string;
  op?: boolean | number | null; price_bad?: boolean; area_bad?: boolean | null; area_src?: string | null; price_sar: number | null; area_m2: number | null; lat: number | null; lng: number | null; loc_kind?: string | null; district_id: number | null;
};
export type HideReason = 'duplicate' | 'sold' | 'rent' | 'other_city' | 'bad_price' | 'broker' | 'area_unsure';

/** Above this a plot's SAR/m² can only be a typing error (SAR/m² multiplied twice, extra zeros). */
export const MAX_LAND_PPM = 100_000;

/** repeats: how many copies this card stands for. alt: the same property on another platform, [platform, link]. */
type Extra = { repeats?: number; alt?: [string, string | null] };

/** Two pinned plots of one size and price further apart than this are different plots. */
export const PLOT_M = 500;
const metres = (a: CleanRow, b: CleanRow) => Math.hypot((a.lat! - b.lat!) * 110_800, (a.lng! - b.lng!) * 103_300);

const adNo = (o: CleanRow) => Number(o.source_url?.match(/(\d{5,12})(?:\.html)?$/)?.[1] ?? 0);
const pinned = (o: CleanRow) => (o.loc_kind === 'pin' || o.loc_kind === 'manual') && o.lat != null && o.lng != null;

export function invalidReason(o: CleanRow): Exclude<HideReason, 'duplicate'> | null {
  const notes = o.notes ?? '';
  // "sold" as the ad's opening words, or the whole property; "one of 10 plots sold" is still an open ad
  if (/(?:مكة المكرمة|جدة)[\s\-‐–—_*✅🔴]*تم البيع/u.test(notes) || notes.includes('تم بيع العقار')) return 'sold';
  if (o.source === 'bayut' && /للإيجار|للايجار/.test(o.title) && !/للبيع|للتمليك/.test(o.title)) return 'rent';
  if (/مدينة (?:الرياض|الدمام|الخبر|الطائف)/.test(o.title)) return 'other_city';
  // an owner's request to brokers, open to paid broker accounts only: not an offer a buyer can open
  if (o.source === 'aqar' && notes.includes('طلب تسويق') && notes.includes('باقات الوسطاء')) return 'broker';
  if (o.price_bad) return 'bad_price';
  if (o.ptype === 'land' && o.price_sar && o.area_m2 && o.price_sar / o.area_m2 > MAX_LAND_PPM) return 'bad_price';
  // the area cannot be confirmed (user rule: every area shown is correct); the ad returns by itself once its area is read
  if (o.area_bad && (o.source === 'aqar' || o.source === 'bayut')) return 'area_unsure';
  return null;
}

export function cleanOffers<T extends CleanRow>(all: T[]): { shown: (T & Extra)[]; hidden: Record<HideReason, number> } {
  const hidden: Record<HideReason, number> = { duplicate: 0, sold: 0, rent: 0, other_city: 0, bad_price: 0, broker: 0, area_unsure: 0 };
  const out: (T & Extra)[] = [];
  const seen = new Map<string, T & Extra>();
  const grid = new Map<string, T[]>(); // Bayut ads by type|price|area, to match the same property on Aqar
  // hand-placed first, then the newest ad, so the copy we keep is the best one; Bayut before Aqar
  // an ad whose area was borrowed from its twin comes last, so the card kept is the one that states the area itself
  const rank = (o: T) => (o.loc_kind === 'manual' ? 0 : o.area_src === 'twin' ? 3 : o.source === 'bayut' ? 1 : 2);
  const imported = all.filter((o) => o.source === 'aqar' || o.source === 'bayut').sort((a, b) => rank(a) - rank(b) || adNo(b) - adNo(a));
  // Aqar ads with a real pin, by facts and district: they win over a Bayut copy whose spot is only a district default
  const exact = new Map<string, T>();
  for (const o of imported) if (o.source === 'aqar' && pinned(o) && o.price_sar && o.area_m2 && o.status !== 'closed' && !invalidReason(o)) exact.set(`${o.ptype}|${o.price_sar}|${o.area_m2}|${o.district_id}`, o);
  const drop = new Set<string>(); const reps = new Map<string, number>(), alt = new Map<string, [string, string | null]>();
  const plan = new Set<string>(); // the copy left out may be the one that says it is sold off-plan
  const other = (kept: T, o: T) => { if (o.op || plan.has(o.id)) plan.add(kept.id);
    if (kept.source !== o.source && !alt.has(kept.id)) alt.set(kept.id, [o.source!, o.source_url ?? null]); };
  for (const o of imported) {
    const why = invalidReason(o);
    if (why) { hidden[why]++; drop.add(o.id); continue; }
    if (!o.price_sar || !o.area_m2 || o.status === 'closed') continue;
    const facts = `${o.ptype}|${o.price_sar}|${o.area_m2}`;
    const key = pinned(o) ? `${facts}|${o.lat!.toFixed(4)}|${o.lng!.toFixed(4)}` // same spot, about 11 m
      : o.source === 'bayut' && o.lat != null && o.lng != null ? `${facts}|default|${o.lat}|${o.lng}` // same facts on the same default point
      : (o.notes ?? '').length > 60 ? `${facts}|${o.source}|${o.district_id}|${o.notes}` : null; // no pin: identical text only
    const first = key ? seen.get(key) : undefined;
    const better = o.source === 'bayut' && !pinned(o) ? exact.get(`${facts}|${o.district_id}`) : undefined;
    if (better) { hidden.duplicate++; drop.add(o.id); reps.set(better.id, (reps.get(better.id) ?? 1) + 1); other(better, o); continue; }
    const twin = first ?? (o.source === 'aqar' && pinned(o)
      ? grid.get(facts)?.find((b) => Math.abs(b.lat! - o.lat!) < 0.0018 && Math.abs(b.lng! - o.lng!) < 0.0019) : undefined); // about 200 m
    if (twin) { hidden.duplicate++; drop.add(o.id); reps.set(twin.id, (reps.get(twin.id) ?? 1) + 1); other(twin, o); continue; }
    if (key) seen.set(key, o);
    if (o.source === 'bayut' && pinned(o)) grid.set(facts, [...(grid.get(facts) ?? []), o]);
  }
  // one card per property (user rule): the same type, price (to the nearest thousand) and area in one district is one offer, however often and wherever it was posted.
  // Plots are the exception: neighbours in one plan often share size and price, so two pinned plots over PLOT_M apart stay separate; ads in no known district are held to the same distance.
  const wide = new Map<string, T[]>();
  const once = imported.filter((o) => !drop.has(o.id) && o.status !== 'closed' && o.price_sar && o.area_m2).sort((a, b) => Number(pinned(b)) - Number(pinned(a)));
  for (const o of once) {
    const key = `${o.ptype}|${Math.round(o.price_sar! / 1000)}|${Math.round(o.area_m2!)}|${o.district_id}`, kept = wide.get(key) ?? [];
    const twin = kept.find((k) => (o.ptype !== 'land' && o.district_id != null) || !pinned(k) || !pinned(o) || metres(k, o) <= PLOT_M);
    if (!twin) { wide.set(key, [...kept, o]); continue; }
    hidden.duplicate++; drop.add(o.id); reps.set(twin.id, (reps.get(twin.id) ?? 1) + (reps.get(o.id) ?? 1)); other(twin, o);
  }
  for (const o of all) if (!drop.has(o.id)) out.push(reps.has(o.id) ? { ...o, repeats: reps.get(o.id), ...(alt.has(o.id) ? { alt: alt.get(o.id) } : {}), ...(plan.has(o.id) ? { op: 1 } : {}) } : o);
  return { shown: out, hidden };
}
