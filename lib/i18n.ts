import { cookies } from 'next/headers';

export type Lang = 'ar' | 'en';
export async function getLang(): Promise<Lang> {
  const c = await cookies();
  return c.get('lang')?.value === 'en' ? 'en' : 'ar';
}

const D = {
  brand: { ar: 'منصة جدة للذكاء العقاري', en: 'Jeddah Real Estate Intelligence' },
  dashboard: { ar: 'لوحة القيادة', en: 'Executive dashboard' },
  map: { ar: 'خريطة جدة', en: 'Jeddah map' },
  transactions: { ar: 'الصفقات والمقارنات', en: 'Transactions' },
  opportunities: { ar: 'الفرص الاستثمارية', en: 'Opportunities' },
  feasibility: { ar: 'الجدوى المالية', en: 'Feasibility' },
  analyst: { ar: 'المحلل الذكي', en: 'AI analyst' },
  research: { ar: 'أبحاث السوق', en: 'Market research' },
  workspace: { ar: 'مساحة العمل', en: 'Workspace' },
  data: { ar: 'مركز البيانات', en: 'Data hub' },
  intelligence: { ar: 'الذكاء', en: 'Intelligence' },
  organisation: { ar: 'المؤسسة', en: 'Organisation' },
  dataThrough: { ar: 'البيانات حتى', en: 'Data through' },
  disclaimer: { ar: 'تحليل أولي، وليس تقييماً معتمداً أو استشارة استثمارية.', en: 'Preliminary analysis. Not a certified valuation or investment advice.' },
  switchLang: { ar: 'English', en: 'العربية' },
} as const;

export type Key = keyof typeof D;
export const t = (lang: Lang, k: Key) => D[k][lang];
export const dname = (lang: Lang, d: { name_ar: string; name_en: string | null } | null | undefined) =>
  !d ? '–' : lang === 'ar' ? d.name_ar : d.name_en ?? d.name_ar;
