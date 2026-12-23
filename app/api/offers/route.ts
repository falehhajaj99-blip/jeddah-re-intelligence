import { gzipSync } from 'node:zlib';
import { buildFeed } from '@/lib/offersFeed';
import type { Offer } from '@/app/map/Offers';

// Every offer, checked and without repeats, in one compressed file that is kept at the edge until the data changes.
export const dynamic = 'force-static';
export const revalidate = 21600;

const PAGE = 500;
export async function GET() {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!base || !key) throw new Error('Supabase environment variables are not set');
  const page = async (from: number): Promise<Offer[]> => {
    const url = `${base}/rest/v1/offers?select=*&org_id=is.null&gone=is.null&order=created_at.desc,id&limit=${PAGE}&offset=${from}`;
    for (let i = 0; ; i++) {
      const r = await fetch(url, { headers: { apikey: key, Authorization: `Bearer ${key}` }, next: { revalidate, tags: ['db', 'offers'] } });
      if (r.ok) return r.json();
      // a missing page would silently hide ads, so fail instead: the previous file stays in use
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
  // sent as a plain gzip file and unpacked by the page: a content-encoding header does not survive static caching
  const body = gzipSync(JSON.stringify(buildFeed(all)), { level: 9 });
  return new Response(body, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=0, must-revalidate' } });
}
