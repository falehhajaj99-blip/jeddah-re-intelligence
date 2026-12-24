import { gzipSync } from 'node:zlib';
import { buildFeed } from '@/lib/offersFeed';
import { loadOffers } from '@/lib/loadOffers';

// Every offer, checked and without repeats, in one compressed file that is kept at the edge until the data changes.
export const dynamic = 'force-static';
export const revalidate = 21600;

export async function GET() {
  const all = await loadOffers();
  // sent as a plain gzip file and unpacked by the page: a content-encoding header does not survive static caching
  const body = gzipSync(JSON.stringify(buildFeed(all)), { level: 9 });
  return new Response(body, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=0, must-revalidate' } });
}
