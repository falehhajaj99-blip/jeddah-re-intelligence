import { revalidateTag } from 'next/cache';

// Called by the database right after the nightly data refresh, so every page shows the new data together.
export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || req.headers.get('x-revalidate-secret') !== secret) return new Response('forbidden', { status: 403 });
  revalidateTag('db', { expire: 0 });
  return Response.json({ revalidated: true, at: new Date().toISOString() });
}
