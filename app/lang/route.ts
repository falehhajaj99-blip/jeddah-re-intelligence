import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const to = req.nextUrl.searchParams.get('to') === 'en' ? 'en' : 'ar';
  const back = req.headers.get('referer') ?? '/';
  const target = new URL(back, req.url);
  const res = NextResponse.redirect(target.origin === req.nextUrl.origin ? target : new URL('/', req.url));
  res.cookies.set('lang', to, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
  return res;
}
