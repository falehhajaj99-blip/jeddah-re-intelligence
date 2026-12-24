import type { Offer } from '@/app/map/Offers';

const PAGE = 500;
export const OFFERS_TTL = 21600;

/** Every live offer row, read page by page on the server (the REST API gives at most 1,000 rows a request). */
export async function loadOffers(): Promise<Offer[]> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!base || !key) throw new Error('Supabase environment variables are not set');
  const page = async (from: number): Promise<Offer[]> => {
    const url = `${base}/rest/v1/offers?select=*&org_id=is.null&gone=is.null&order=created_at.desc,id&limit=${PAGE}&offset=${from}`;
    for (let i = 0; ; i++) {
      const r = await fetch(url, { headers: { apikey: key, Authorization: `Bearer ${key}` }, next: { revalidate: OFFERS_TTL, tags: ['db', 'offers'] } });
      if (r.ok) return r.json();
      // a missing page would silently hide ads, so fail instead: the previous result stays in use
      if (i >= 2) throw new Error(`Offers request failed (${r.status})`);
      await new Promise((f) => setTimeout(f, 500 * (i + 1)));
    }
  };
  const all: Offer[] = [];
  for (let from = 0; ; from += PAGE * 8) {
    const got = await Promise.all(Array.from({ length: 8 }, (_, i) => page(from + i * PAGE)));
    for (const g of got) all.push(...g);
    if (got.some((g) => g.length < PAGE)) break;
  }
  return all;
}
