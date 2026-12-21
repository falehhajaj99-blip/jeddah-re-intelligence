import BgFx from '@/components/BgFx';
import type { Metadata } from 'next';
import './globals.css';
import Nav from '@/components/Nav';
import { getLang, t } from '@/lib/i18n';
import { cityQuarters, allDistricts, type DistrictRef } from '@/lib/db';
import CommandPalette from '@/components/CommandPalette';

export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0B140F' };

export const metadata: Metadata = {
  title: 'Jeddah Real Estate Intelligence',
  description: 'Institutional real estate intelligence for Jeddah, built on Ministry of Justice deed data.',
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  let latest = '–';
  let districts: DistrictRef[] = [];
  try { const [qs, ds] = await Promise.all([cityQuarters(), allDistricts()]); latest = qs.at(-1)?.quarter ?? '–'; districts = ds.filter((d) => d.name_ar !== 'أخرى'); } catch { /* shown as dash */ }
  const groups = [
    { title: t(lang, 'intelligence'), items: [
      { href: '/', label: t(lang, 'dashboard'), tag: 'P03' },
      { href: '/map', label: t(lang, 'map'), tag: 'P02' },
      { href: '/offers', label: t(lang, 'offers'), tag: 'NEW' },
      { href: '/transactions', label: t(lang, 'transactions'), tag: 'P03' },
      { href: '/opportunities', label: t(lang, 'opportunities'), tag: 'P04' },
      { href: '/feasibility', label: t(lang, 'feasibility'), tag: 'P04' },
      { href: '/analyst', label: t(lang, 'analyst'), tag: 'P04' },
      { href: '/research', label: t(lang, 'research'), tag: 'NEW' },
    ] },
    { title: t(lang, 'organisation'), items: [
      { href: '/workspace', label: t(lang, 'workspace'), tag: 'P05' },
      { href: '/data', label: t(lang, 'data'), tag: 'P02' },
    ] },
  ];
  return (
    <html lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Sans+Arabic:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap" />
      </head>
      <body>
        <BgFx />
        <input type="checkbox" id="navt" className="navt" aria-hidden="true" />
        <div className="shell">
          <aside className="side">
            <div className="sidetop">
              <div className="brand">{t(lang, 'brand')}<small>{lang === 'ar' ? 'منصة مؤسسية · جدة' : 'Institutional · Jeddah'}</small></div>
              <CommandPalette ar={lang === 'ar'} districts={districts} pages={groups.flatMap((g) => g.items.map((i) => ({ href: i.href, label: i.label })))} />
              <label htmlFor="navt" className="burger" aria-label={lang === 'ar' ? 'القائمة' : 'Menu'}><span /></label>
            </div>
            <div className="sidebody">
              <Nav groups={groups} />
              <div className="sidefoot">
                {t(lang, 'dataThrough')}<b><bdi dir="ltr">{latest}</bdi> · MoJ</b>
                {t(lang, 'disclaimer')}
                <a className="langbtn" href={`/lang?to=${lang === 'ar' ? 'en' : 'ar'}`} style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}>{t(lang, 'switchLang')}</a>
              </div>
            </div>
          </aside>
          <main>{children}</main>
        </div>
      </body>
    </html>
  );
}
