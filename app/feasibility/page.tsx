import { getLang } from '@/lib/i18n';
import { landData } from '@/lib/bandData';
import { allDistricts } from '@/lib/db';
import { DEFAULTS } from '@/lib/feasibility';
import { startPrice } from '@/lib/landPrices';
import FeasClient from './FeasClient';

export default async function Feasibility({ searchParams }: { searchParams: Promise<{ land?: string; d?: string; did?: string }> }) {
  const ar = (await getLang()) === 'ar'; const sp = await searchParams;
  const did = sp.did && /^\d+$/.test(sp.did) ? Number(sp.did) : null;
  const [prices, ds] = did ? await Promise.all([landData().catch(() => null), allDistricts().catch(() => [])]) : [null, []];
  const x = ds.find((d) => d.id === did);
  // recorded land deals of the district; the all-types median only where land deals are too few
  const land = (prices ? startPrice(prices, did) : null) ?? (sp.land && /^\d+$/.test(sp.land) ? Number(sp.land) : DEFAULTS.land);
  return <FeasClient key={did ?? ''} init={{ ...DEFAULTS, land }} ar={ar} district={x ? (ar ? x.name_ar : x.name_en ?? x.name_ar) : sp.d?.slice(0, 60)} land={prices} did={did} />;
}
