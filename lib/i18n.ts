import { cookies } from 'next/headers';

export type Lang = 'ar' | 'en';
export async function getLang(): Promise<Lang> {
  const c = await cookies();
  return c.get('lang')?.value === 'en' ? 'en' : 'ar';
}

const D = {
  brand: { ar: 'منصة جدة للذكاء العقاري', en: 'Jeddah Real Estate Intelligence' },
  dashboard: { ar: 'الرئيسية', en: 'Home' },
  map: { ar: 'خريطة الأسعار', en: 'Jeddah map' },
  falcon: { ar: 'تحليق الصقر (تجريبي)', en: 'Falcon flight (test)' },
  satellite: { ar: 'الصورة والقطع', en: 'Satellite and plots' },
  offers: { ar: 'العروض المتوفرة', en: 'Available offers' },
  transactions: { ar: 'سجل الصفقات', en: 'Transactions' },
  opportunities: { ar: 'الفرص الاستثمارية', en: 'Opportunities' },
  feasibility: { ar: 'دراسة الجدوى', en: 'Feasibility' },
  analyst: { ar: 'اسأل المحلل', en: 'AI analyst' },
  research: { ar: 'أبحاث السوق', en: 'Market research' },
  workspace: { ar: 'مساحة عمل الفريق', en: 'Workspace' },
  data: { ar: 'مصادر البيانات', en: 'Data hub' },
  intelligence: { ar: 'التحليل', en: 'Intelligence' },
  organisation: { ar: 'الحساب والبيانات', en: 'Organisation' },
  dataThrough: { ar: 'البيانات محدّثة حتى', en: 'Data through' },
  disclaimer: { ar: 'تحليل مبدئي، وليس تقييماً عقارياً معتمداً ولا استشارة استثمارية.', en: 'Preliminary analysis. Not a certified valuation or investment advice.' },
  switchLang: { ar: 'English', en: 'العربية' },
} as const;

export type Key = keyof typeof D;
export const t = (lang: Lang, k: Key) => D[k][lang];
export const dname = (lang: Lang, d: { name_ar: string; name_en: string | null } | null | undefined) =>
  !d ? '–' : lang === 'ar' ? d.name_ar : d.name_en ?? d.name_ar;
