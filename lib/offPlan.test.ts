import { offPlan } from './offPlan';
const cases: [string, boolean][] = [
  ['المشروع تحت الإنشاء الدفع كاش البيع على الخارطه', true],
  ['شقة ثلاث غرف للبيع في اليقوت، جدة تحت الانشاء', true],
  ['شقة امامية\nترخيص وافي 1012', true],
  ['تقبل بنك وافي ضامن', true],
  ['التسليم خلال 12شهر بإذن الله', true],
  ['حي الصفا | قيد الإنشاء', true],
  ['٢٥ قواطع وافياش', false],
  ['ضمان قواطع وافياش 25 سنة', false],
  ['📌 موقع المشروع على الخريطة:\nhttps://maps.app.goo.gl/x', false],
  ['ممر نافذ إلى مسجد تحت الانشاء', false],
  ['بالقرب من جامع مسجد جديد وحديقة كبيرة تحت الإنشاء ومدارس', false],
  ['ضمان الهيكل الانشائي 15 سنة، جاهزة للسكن', false],
];
let bad = 0;
for (const [t, want] of cases) if (offPlan(t) !== want) { bad++; console.error('FAIL', want, t); }
if (bad) process.exit(1);
console.log(`offPlan: ${cases.length} ok`);
