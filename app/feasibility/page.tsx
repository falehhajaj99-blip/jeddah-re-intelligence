import { getLang } from '@/lib/i18n';
import { DEFAULTS } from '@/lib/feasibility';
import FeasClient from './FeasClient';

export default async function Feasibility({ searchParams }: { searchParams: Promise<{ land?: string; d?: string }> }) {
  const ar = (await getLang()) === 'ar'; const sp = await searchParams;
  const land = sp.land && /^\d+$/.test(sp.land) ? Number(sp.land) : DEFAULTS.land;
  return <FeasClient init={{ ...DEFAULTS, land }} ar={ar} district={sp.d?.slice(0, 60)} />;
}
