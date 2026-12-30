/** Is the unit sold before it is finished (off-plan or under construction)? Read from the ad's own words.
 *  Words that only look like it are left out: "on the map" for the location, "plugs" (وافياش), a mosque or park being built nearby. */
/** Aqar ads whose text does not say so, confirmed off-plan by the owner on 30 Dec 2026. */
export const OFF_PLAN_ADS = new Set(['6593618', '6753340']);
const PLACE = /(?:موقع|الموقع|موقعنا|لوكيشن)[^\n]{0,25}على ال(?:خارطة|خريطة|خارطه|خريطه)/gu;
const NEAR = /(?:مسجد|جامع|حديقة|حديقه|مدرسة|مدارس|مول|ممشى|مستشفى|طريق|جسر|محطة|منتزه|كوبري)[^\n،,.]{0,30}(?:تحت|قيد) ?(?:ال)?(?:إنشاء|انشاء|إنشاءات|انشاءات|تنفيذ)/gu;
const SELLS = [
  /(?:بيع|للبيع|شق[ةه]|شقق|وحدات|مشروع|مشاريع|تملك|فلل|فيلا)[^\n]{0,20}على ال(?:خارطة|خريطة|خارطه|خريطه)/u,
  /(?:ترخيص|رخصة|رخصه|برنامج|بنك|مرخص|نظام|حساب|ضمان)[^\n]{0,12}وافي(?![\u0621-\u064a])/u,
  /(?:تحت|قيد) ?(?:ال)?(?:إنشاء|انشاء|إنشاءات|انشاءات|تنفيذ)(?![\u0621-\u064a])/u,
  /(?:التسليم|الاستلام|تسليم)[^\n]{0,12}(?:خلال|بعد)[^\n]{0,12}(?:شهر|شهور|أشهر|اشهر|سنة|سنه)/u,
  /off[- ]?plan|under construction/i,
];
export function offPlan(text: string): boolean {
  const t = text.replace(PLACE, ' ').replace(NEAR, ' ');
  return SELLS.some((r) => r.test(t));
}
