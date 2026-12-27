import { unstable_cache } from 'next/cache';
import { q } from './db';
import { offerBands, type DealBand, type OfferBand } from './bands';
import { cleanOffers } from './cleanOffers';
import { enrichFull } from './buildFeed';
import { buildLand, type LandData } from './landPrices';
import { loadOffers, OFFERS_TTL } from './loadOffers';

export const dealBands = () => q<DealBand[]>('rpc/deal_bands');

/** Offer figures from the same checked list the offers page shows, worked out once and kept until the data changes. */
export const offerBandData = unstable_cache(async (): Promise<{ bands: OfferBand[]; seen: Record<string, string> }> => {
  const shown = cleanOffers((await loadOffers()).map(enrichFull)).shown;
  const seen: Record<string, string> = {};
  for (const o of shown) if (o.source && o.seen_at && !(seen[o.source] >= o.seen_at)) seen[o.source] = o.seen_at;
  return { bands: offerBands(shown), seen };
}, ['offer-bands-v3'], { revalidate: OFFERS_TTL, tags: ['db', 'offers'] });

/** Land prices by position (sea, main street, inside) in every district. */
export const landData = unstable_cache(async (): Promise<LandData> => {
  const [offers, deals] = await Promise.all([loadOffers(), dealBands()]);
  return buildLand(cleanOffers(offers.map(enrichFull)).shown, deals);
}, ['land-prices-v3'], { revalidate: OFFERS_TTL, tags: ['db', 'offers'] });

export type PeriodRow = { district_id: number; deals_cur: number | null; val_cur: number | null; deals_prev: number | null; nq_cur: number | null; nq_prev: number | null };
export const periodRows = (ids: number[]) => q<PeriodRow[]>(`district_period_stats?select=district_id,deals_cur,val_cur,deals_prev,nq_cur,nq_prev&district_id=in.(${ids.join(',')})`);
