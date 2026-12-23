/** Matching district names the way people type them: with or without حي, ال, hamza, ة/ه, ى/ي, spaces, or English spellings. */
export function normDistrict(s: string): string {
  const t = s.toLowerCase().trim()
    .replace(/[\u064B-\u0652\u0640]/g, '') // vowel marks and stretching
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '')
    .replace(/^(?:حي|مخطط)\s+/, '').replace(/^district\s+|\s+(?:district|dist\.?)$/g, '');
  if (/[\u0600-\u06FF]/.test(t)) return t.replace(/^ال/, '').replace(/[\s\-'’.،,]+/g, '');
  return t.replace(/(^|\s)(?:al|ar|as|ash|an|ad|at|ath|az)[\s\-]+/g, '$1').replace(/[\s\-'’.,]+/g, '')
    .replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/h$/, '');
}
export type NamedDistrict = { id: number; ar: string; en: string };
/** Districts a typed name means: the exact one when there is one, otherwise every name that contains it. */
export function findDistricts<T extends NamedDistrict>(q: string, all: T[]): T[] {
  const k = normDistrict(q); if (!k) return [];
  const exact = all.filter((d) => normDistrict(d.ar) === k || normDistrict(d.en) === k);
  return exact.length ? exact : all.filter((d) => normDistrict(d.ar).includes(k) || normDistrict(d.en).includes(k));
}
/** The ad's own title names this district ("... في حي الروضة، جدة"), for names our list does not have. */
export const titleNames = (title: string, q: string) => {
  const k = normDistrict(q); if (k.length < 3 || !/[\u0600-\u06FF]/.test(k)) return false;
  return [...title.matchAll(/حي\s+([^،,\-–|]+)/g)].some((m) => normDistrict(m[1]).startsWith(k));
};
