import type { Metadata } from 'next';
import './globals.css';
import Nav, { TabBar } from '@/components/Nav';
import { getLang, t } from '@/lib/i18n';
import { cityQuarters, allDistricts, type DistrictRef } from '@/lib/db';
import CommandPalette from '@/components/CommandPalette';

export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#F2F2F7' };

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
      { href: '/', label: t(lang, 'dashboard'), icon: 'home' },
      { href: '/map', label: t(lang, 'map'), icon: 'map' },
      { href: '/falcon', label: t(lang, 'falcon'), icon: 'falcon' },
      { href: '/offers', label: t(lang, 'offers'), icon: 'offers' },
      { href: '/satellite', label: t(lang, 'satellite'), icon: 'plot' },
      { href: '/transactions', label: t(lang, 'transactions'), icon: 'deals' },
      { href: '/opportunities', label: t(lang, 'opportunities'), icon: 'star' },
      { href: '/feasibility', label: t(lang, 'feasibility'), icon: 'calc' },
      { href: '/analyst', label: t(lang, 'analyst'), icon: 'ask' },
      { href: '/research', label: t(lang, 'research'), icon: 'book' },
    ] },
    { title: t(lang, 'organisation'), items: [
      { href: '/workspace', label: t(lang, 'workspace'), icon: 'team' },
      { href: '/data', label: t(lang, 'data'), icon: 'data' },
    ] },
  ];
  return (
    <html lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" />
      </head>
      <body>
        <input type="checkbox" id="navt" className="navt" aria-hidden="true" />
        <div className="shell">
          <aside className="side">
            <div className="sidetop">
              <div className="brand">{t(lang, 'brand')}<small>{lang === 'ar' ? 'منصة مؤسسية · جدة' : 'Institutional · Jeddah'}</small></div>
              <CommandPalette ar={lang === 'ar'} districts={districts} pages={groups.flatMap((g) => g.items.map((i) => ({ href: i.href, label: i.label })))} />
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
        <TabBar more={lang === 'ar' ? 'المزيد' : 'More'} items={groups[0].items.filter((i) => i.href !== '/satellite' && i.href !== '/falcon').slice(0, 4).map((i) => ({ ...i, label: ({ '/': lang === 'ar' ? 'الرئيسية' : 'Home', '/map': lang === 'ar' ? 'الخريطة' : 'Map', '/offers': lang === 'ar' ? 'العروض' : 'Offers', '/transactions': lang === 'ar' ? 'الصفقات' : 'Deals' } as Record<string, string>)[i.href] }))} />
      </body>
    </html>
  );
}
