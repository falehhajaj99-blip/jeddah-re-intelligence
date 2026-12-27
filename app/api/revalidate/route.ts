import { revalidateTag } from 'next/cache';
import { after } from 'next/server';

const PAGES = ['/api/offers', '/api/land', '/', '/map', '/offers', '/transactions', '/opportunities', '/feasibility', '/analyst', '/analyst?q=offers', '/research', '/data'];
export const maxDuration = 60;

// Called by the database right after the nightly data refresh, so every page shows the new data together.
export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || req.headers.get('x-revalidate-secret') !== secret) return new Response('forbidden', { status: 403 });
  revalidateTag('db', { expire: 0 });
  // open every page once, so the first visitor does not wait for the new data to be read
  const origin = new URL(req.url).origin;
  after(async () => { for (const p of PAGES) await fetch(origin + p, { cache: 'no-store' }).then((r) => r.arrayBuffer()).catch(() => null); });
  return Response.json({ revalidated: true, at: new Date().toISOString() });
}
