/** Jeddah Local Plan building rules (وثيقة أنظمة وضوابط البناء للمخطط المحلي لمحافظة جدة، أمانة محافظة جدة 1447هـ / 2025م).
 *  The general rules by zone, plot area and street width, and the tables of single axes (Tables 2 and 3, p.37-43: AXIS below).
 *  Approved-plan exceptions and Atlas panels can override them, so every result says which article and page it comes
 *  from and that the Atlas is the final word for a given plot.
 *  Page numbers are the document's own (ص n من 140). */

import { atlasGap, atlasText, atlasZone, fromCode } from './atlasZones';
export type ZoneKey = 'sf' | 'sfa' | 'sa' | 'th1' | 'th2' | 'tr1' | 'tr_sa' | 'tr_sf' | 'tb' | 'other';

export const ZONES: { k: ZoneKey; code: string; ar: string; en: string }[] = [
  { k: 'sf', code: 'س ف', ar: 'مناطق الفيلات', en: 'Villa zone' },
  { k: 'sfa', code: 'س ف ع', ar: 'سكني متنوع: فيلات وعمائر طابقين', en: 'Mixed residential: villas and 2-floor buildings' },
  { k: 'sa', code: 'س ع', ar: 'مناطق العمارات السكنية', en: 'Apartment-building zone' },
  { k: 'th1', code: 'ت ح1', ar: 'محور تجاري رئيس', en: 'Main commercial axis' },
  { k: 'th2', code: 'ت ح2', ar: 'محور تجاري ثانوي', en: 'Secondary commercial axis' },
  { k: 'tr1', code: 'ت ر1', ar: 'شارع تجاري رئيس', en: 'Main commercial street' },
  { k: 'tr_sa', code: 'ت ر', ar: 'شارع تجاري محلي في منطقة عمائر', en: 'Local commercial street, apartment area' },
  { k: 'tr_sf', code: 'ت ر', ar: 'شارع تجاري محلي في منطقة فيلات', en: 'Local commercial street, villa area' },
  { k: 'tb', code: 'ت ب', ar: 'المناطق البحرية', en: 'Seafront zone' },
  { k: 'other', code: '…', ar: 'أخرى (المنطقة المركزية، التنمية الخاصة، المشاريع المتميزة، التاريخية، الصناعية، الإقليمية، مراكز الخدمات)', en: 'Other (central, special development, featured projects, historic, industrial, regional, service centres)' },
];

/** What the FAR area leaves out (Art. 1/10 and 22/5), so it is not read as a project's whole built area. */
export const FAR_AREA = { ar: 'هذه المساحة هي المحسوبة في المعامل فقط، وليست كل ما يُبنى. لا يدخل فيها البدروم وطوابق المواقف والخدمات الميكانيكية والدرج والمصاعد والملاحق ضمن الحدود المذكورة في الوثيقة (1/10، ص 23–24 و22/5، ص 107)، فقد يكون إجمالي مساحة المشروع المعلن أكبر.',
  en: 'This is only the area counted in the FAR, not everything that gets built. Basements, parking floors, mechanical areas, stairs, lifts and annexes are left out within the limits set by the document (1/10, p.23–24 and 22/5, p.107), so a project\u2019s announced total area can be larger.' };
/** For plots with no cap on floors: the guide that decides towers is a separate document we do not hold. */
export const TOWER_GUIDE = { ar: 'المباني فوق 12 طابقاً لها «دليل المباني العالية»، وهو وثيقة منفصلة غير متوفرة لدينا. اعتمد رخصة البناء أو قرار الأمانة للقطعة.',
  en: 'Buildings above 12 floors follow the high-rise guide, a separate document we do not have. Rely on the building permit or the municipality\u2019s decision for the plot.' };

export type Rule = {
  ok: boolean;
  floors?: number;          // floors at the base coverage
  floorsMax?: number | null; // more floors allowed if the FAR is kept (null = no cap, high-rise guide applies)
  floorsText?: { ar: string; en: string };
  coverage?: number;        // ground coverage, %
  coverageUpper?: number;   // repeated floors, %
  far?: number;             // floor area ratio
  annex?: { ar: string; en: string };
  gfa?: number;             // max built-up area, m² (FAR × plot area)
  gfaNote?: { ar: string; en: string };
  setbacks: { ar: string; en: string }[];
  parking: { ar: string; en: string };
  refs: string[];           // article + page
  notes: { ar: string; en: string }[];
};

const t = (ar: string, en: string) => ({ ar, en });

/** The document's axes, split into its own segments (Art. 5/3, 6/3; Tables 2 and 3). Geometry: lib/axes.json. */
type Ax = { zone: 'th1' | 'th2' | 'tr1'; ar: string; en: string; seg?: { ar: string; en: string }; ref: string; note?: { ar: string; en: string } };
const COR_USE = t('الاستعمال على طريق الكورنيش: سكني ترفيهي سياحي (5/4، ص 35).', 'Use on the Corniche: residential, leisure and tourism (5/4, p.35).');
const COR_SEA = t(`${COR_USE.ar} موقع ميدان فرس البحر مأخوذ من أطلس المخطط المحلي 1445هـ بدقة نحو 100 م، فتأكد منه للقطع القريبة من خط عرض 21.6543.`, `${COR_USE.en} The place of Seahorse Sq is read from the Local Plan Atlas 1445H to within about 100 m, so check plots near latitude 21.6543.`);
const EAST = t('امتداد المحور شرق طريق الحرمين يُعامل كشارع تجاري رئيس، بعد تنفيذ خط التنظيم المقترح.', 'East of Haramain Road the axis is treated as a main commercial street, once the planned road line is carried out.');
const A = <T extends Record<string, Ax>>(x: T) => x;
export const AXIS = A({
  cor_n: { zone: 'th1', ar: 'الكورنيش الشمالي', en: 'North Corniche', seg: t('من ميدان الجمل إلى ميدان علوم البحار', 'Camel Sq to Marine Science Sq'), ref: 'جدول 2/1 · ص 37', note: COR_USE },
  cor_gap: { zone: 'th1', ar: 'الكورنيش الشمالي', en: 'North Corniche', seg: t('بين ميدان علوم البحار وشارع السلام', 'Marine Science Sq to Salam St'), ref: 'المادة 5/3-1 · ص 35' },
  cor_2f: { zone: 'th1', ar: 'الكورنيش الشمالي', en: 'North Corniche', seg: t('من شارع السلام إلى ميدان فرس البحر', 'Salam St to Seahorse Sq'), ref: 'جدول 2/1 · ص 37', note: COR_SEA },
  cor_t1: { zone: 'th1', ar: 'الكورنيش الشمالي', en: 'North Corniche', seg: t('من ميدان فرس البحر إلى امتداد شارع طاهر زمخشري', 'Seahorse Sq to the Taher Zamakhshari St line'), ref: 'جدول 2/1 · ص 37', note: COR_SEA },
  cor_z: { zone: 'th1', ar: 'الكورنيش الشمالي', en: 'North Corniche', seg: t('من امتداد شارع طاهر زمخشري إلى امتداد شارع الأمير محمد بن عبدالعزيز', 'Taher Zamakhshari St line to the Prince Mohammed bin Abdulaziz St line'), ref: 'جدول 2/1 · ص 37', note: COR_USE },
  cor_m2: { zone: 'th1', ar: 'الكورنيش الأوسط', en: 'Middle Corniche', seg: t('شمال شارع فلسطين', 'north of Palestine St'), ref: 'جدول 2/2 · ص 38 والمادة 28/1-2 · ص 121', note: COR_USE },
  cor_m: { zone: 'th1', ar: 'الكورنيش الأوسط', en: 'Middle Corniche', seg: t('من شارع فلسطين إلى شارع الأمانة', 'Palestine St to Amanah St'), ref: 'جدول 2/2 · ص 38', note: COR_USE },
  cor_s: { zone: 'th1', ar: 'الكورنيش الجنوبي', en: 'South Corniche', ref: 'جدول 2/3 · ص 38', note: COR_USE },
  ka_n: { zone: 'th1', ar: 'طريق الملك عبدالعزيز', en: 'King Abdulaziz Road', seg: t('من ميدان الجمل إلى ميدان علوم البحار', 'Camel Sq to Marine Science Sq'), ref: 'جدول 2/9 · ص 40' },
  ka_7: { zone: 'th1', ar: 'طريق الملك عبدالعزيز', en: 'King Abdulaziz Road', seg: t('من ميدان علوم البحار إلى شارع الأمير محمد بن عبدالعزيز', 'Marine Science Sq to Prince Mohammed bin Abdulaziz St'), ref: 'جدول 2/9 · ص 40' },
  ka_mid: { zone: 'th1', ar: 'طريق الملك عبدالعزيز / الأندلس', en: 'King Abdulaziz / Andalus Road', seg: t('من شارع الأمير محمد بن عبدالعزيز إلى شارع الحمراء', 'Prince Mohammed bin Abdulaziz St to Hamra St'), ref: 'جدول 2/9 · ص 40' },
  ka_a: { zone: 'th1', ar: 'طريق الأندلس', en: 'Andalus Road', seg: t('من شارع الحمراء إلى شارع فلسطين', 'Hamra St to Palestine St'), ref: 'جدول 2/9 · ص 40–41', note: t('الجزء المطل على طريق الأندلس من منطقة الكورنيش الأوسط شمال شارع فلسطين: سكني تجاري طابقان وملحق (28/1-2، منطقة 7، ص 121).', 'The Middle Corniche side facing Andalus Road north of Palestine St: two floors and an annex (28/1-2, area 7, p.121).') },
  ka_s: { zone: 'th1', ar: 'طريق الأندلس', en: 'Andalus Road', seg: t('حتى جسر الفلاح', 'to the Falah bridge'), ref: 'جدول 2/9 · ص 41', note: t('تراعى الضوابط الأمنية في الأجزاء المحددة (ص 41).', 'Security limits apply on set stretches (p.41).') },
  mad_s: { zone: 'th1', ar: 'طريق المدينة', en: 'Madinah Road', seg: t('من شارع الأمل إلى ميدان البيعة', 'Al Amal St to Bayah Sq'), ref: 'جدول 2/4 · ص 38' },
  mad_n: { zone: 'tr1', ar: 'طريق المدينة', en: 'Madinah Road', seg: t('شمال شارع الأمل', 'north of Al Amal St'), ref: 'جدول 2/4 · ص 38', note: t('من شارع أبي الحسن بن عبدالمنعم إلى شارع البساتين تراعى الضوابط الأمنية.', 'Security limits apply between Abi Al Hasan bin Abdulmunim St and Al Basatin St.') },
  fahd: { zone: 'th1', ar: 'طريق الملك فهد', en: 'King Fahd Road', ref: 'جدول 2/5 · ص 39', note: t('ما عدا المنطقة بين طريق مكة القديم وشارع التلفزيون (مشروع خزام، تنمية خاصة).', 'Except between Old Makkah Road and Television St (Khuzam project, special development).') },
  majid: { zone: 'th1', ar: 'طريق الأمير ماجد', en: 'Prince Majid Road', ref: 'جدول 2/6 · ص 39', note: t('من شارع فلسطين إلى بني مالك، ومن باخشب جنوباً: يُطبَّق النظام بعد تنفيذ خط التنظيم لتوسعة الطريق.', 'Palestine St to Bani Malik, and south of Bakhashab: only after the planned widening is carried out.') },
  abd_w: { zone: 'th1', ar: 'طريق الملك عبدالله', en: 'King Abdullah Road', seg: t('من شارع الأندلس إلى طريق الحرمين', 'Andalus St to Haramain Road'), ref: 'جدول 2/7 · ص 40' },
  abd_e: { zone: 'tr1', ar: 'طريق الملك عبدالله', en: 'King Abdullah Road', seg: t('شرق طريق الحرمين', 'east of Haramain Road'), ref: 'جدول 2/7 · ص 40', note: EAST },
  faisal: { zone: 'th1', ar: 'طريق الملك فيصل', en: 'King Faisal Road', ref: 'جدول 2/8 · ص 40', note: t('في المناطق الصناعية (ص 1) على المحور: ثلاثة أدوار بنسبة 60%.', 'In industrial areas (I1) on this axis: three floors at 60%.') },
  layth: { zone: 'th1', ar: 'طريق الليث', en: 'Al Layth Road', ref: 'جدول 2/10 · ص 41–42' },
  mak_w: { zone: 'th2', ar: 'طريق مكة القديم', en: 'Old Makkah Road', seg: t('غرب طريق الحرمين', 'west of Haramain Road'), ref: 'جدول 3/1 · ص 42', note: t('غرب شارع قصر خزام أجزاء منه تنمية خاصة وليست على هذا الجدول.', 'West of Khuzam Palace St parts are special development, not under this table.') },
  mak_e: { zone: 'tr1', ar: 'طريق مكة القديم', en: 'Old Makkah Road', seg: t('شرق طريق الحرمين', 'east of Haramain Road'), ref: 'جدول 3/1 · ص 42' },
  pal_w: { zone: 'th2', ar: 'شارع فلسطين', en: 'Palestine St', seg: t('من الكورنيش إلى طريق الحرمين', 'Corniche to Haramain Road'), ref: 'جدول 3/2 · ص 42' },
  pal_e: { zone: 'tr1', ar: 'شارع فلسطين', en: 'Palestine St', seg: t('شرق طريق الحرمين', 'east of Haramain Road'), ref: 'جدول 3/2 · ص 42', note: EAST },
  pmb_w: { zone: 'th2', ar: 'شارع الأمير محمد بن عبدالعزيز', en: 'Prince Mohammed bin Abdulaziz St', seg: t('من طريق الملك عبدالعزيز إلى طريق الحرمين', 'King Abdulaziz Road to Haramain Road'), ref: 'جدول 3/3 · ص 43' },
  pmb_e: { zone: 'tr1', ar: 'شارع الأمير محمد بن عبدالعزيز', en: 'Prince Mohammed bin Abdulaziz St', seg: t('شرق طريق الحرمين', 'east of Haramain Road'), ref: 'جدول 3/3 · ص 43', note: EAST },
  sari: { zone: 'th2', ar: 'شارع صاري', en: 'Sari St', ref: 'جدول 3/4 · ص 43' },
  sultan: { zone: 'tr1', ar: 'طريق الأمير سلطان', en: 'Prince Sultan Road', seg: t('حتى تقاطعه مع شارع السلام', 'up to Salam St'), ref: 'المادة 6/3 · ص 44' },
  nuzha: { zone: 'tr1', ar: 'طريق الأمير أحمد بن عبدالعزيز (النزهة)', en: 'Prince Ahmed bin Abdulaziz Road (Nuzha)', ref: 'المادة 6/3 · ص 44' },
  makarona: { zone: 'tr1', ar: 'شارع المكرونة', en: 'Makarona St', ref: 'المادة 6/3 · ص 44' },
  baz: { zone: 'tr1', ar: 'شارع عبدالعزيز بن باز', en: 'Abdulaziz bin Baz St', ref: 'المادة 6/3 · ص 44' },
  haramain: { zone: 'tr1', ar: 'طريق الحرمين', en: 'Haramain Road', ref: 'المادة 6/3 · ص 44' },
  khalid: { zone: 'tr1', ar: 'شارع الملك خالد', en: 'King Khalid St', ref: 'المادة 6/3 · ص 44' },
  batarji: { zone: 'tr1', ar: 'شارع البترجي', en: 'Batarji St', ref: 'المادة 6/3 · ص 45', note: t('يُعطى النظام بعد توفير الحلول المرورية والبنية التحتية.', 'Granted once traffic and infrastructure works are provided.') },
  falah: { zone: 'tr1', ar: 'طريق الفلاح', en: 'Falah Road', ref: 'المادة 6/3 · ص 45' },
  masoud: { zone: 'tr1', ar: 'شارع محمد إبراهيم مسعود', en: 'Mohammed Ibrahim Masoud St', ref: 'المادة 6/3 · ص 45', note: t('يُعطى النظام بعد توفير الحلول المرورية والبنية التحتية.', 'Granted once traffic and infrastructure works are provided.') },
  hira: { zone: 'tr1', ar: 'شارع حراء', en: 'Hira St', ref: 'المادة 6/3 · ص 45' },
  jedmak: { zone: 'tr1', ar: 'طريق جدة مكة', en: 'Jeddah–Makkah Road', ref: 'المادة 6/3 · ص 45' },
  saud: { zone: 'tr1', ar: 'شارع الأمير سعود الفيصل (الروضة)', en: 'Prince Saud Al Faisal St (Rawdah)', ref: 'المادة 6/3 · ص 45' },
  huda: { zone: 'tr1', ar: 'طريق هدى الشام', en: 'Huda Al Sham Road', ref: 'المادة 6/3 · ص 45' },
});
export type AxisKey = keyof typeof AXIS;
export const axisLabel = (k: AxisKey, ar: boolean) => { const a: Ax = AXIS[k]; return ar ? `${a.ar}${a.seg ? ` (${a.seg.ar})` : ''}` : `${a.en}${a.seg ? ` (${a.seg.en})` : ''}`; };

/** Table 1 (p.36–37): commercial axes. [minArea, main floors, main FAR, secondary floors, secondary FAR] */
const AXES: [number, number, number, number, number][] = [
  [400, 5, 3, 5, 3], [600, 6, 3.6, 6, 3.6], [1000, 8, 4.8, 7, 4.2], [3000, 9, 5.4, 8, 4.8], [5000, 10, 6, 9, 5.4],
];

function neighbourSetback(floors: number) {
  // Art. 21/7 (p.105), plots of 400 m² or more
  if (floors <= 5) return 2; if (floors <= 8) return 3; if (floors <= 12) return 4; return null;
}

const SMALL = t('أقل من 400 م²: نظام الحيازات الصغيرة (المادة 18، ص 83).', 'Under 400 m²: small-holdings rules (Art. 18, p.83).');

function smallHolding(area: number, base: Rule): Rule {
  // Art. 18 (p.83): only in apartment zones above two floors and on axes/streets that follow them
  const r = area < 200 ? { floors: 2, coverage: 90, far: 1.8 } : { floors: 3, coverage: 70, far: 2.1 };
  return { ...base, ...r, floorsMax: r.floors, gfa: Math.round(r.far * area), refs: ['المادة 18/3 · ص 83'],
    annex: t('ملحق علوي حسب المادة 3/8', 'Roof annex per Art. 3/8'),
    notes: [SMALL, t('يُسمح بدور خدمة كمواقف لعمائر حتى أربعة طوابق (18/3-5).', 'A service floor for parking is allowed for buildings up to four floors (18/3-5).'), ...base.notes] };
}

/** Building rules for a plot. `ax` is the axis segment it faces, when known: its own table then replaces the general one. */
export function plotRules(zone: ZoneKey, area: number, streetW: number | null, ax?: AxisKey | null): Rule {
  const a: Ax | null = ax && AXIS[ax].zone === zone ? AXIS[ax] : null;
  if (!a) return zoneRules(zone, area, streetW);
  const g = zoneRules(zone, area, streetW);
  const extra = [...(a.note ? [a.note] : []), t('لا يُعطى النظام إذا كان عرض الطريق على الطبيعة أقل من عرضه التصميمي (5/5-1، 6/4-2).', 'The rule is not granted where the road as built is narrower than its design width (5/5-1, 6/4-2).')];
  const notes = [...extra, ...g.notes.filter((n) => !/جداول خاصة/.test(n.ar) && !/6\/4-2/.test(n.ar))];
  const two = (cov: number, far: number, refs: string[], more: { ar: string; en: string }[] = []): Rule => ({ ...g, ok: true, floors: 2, floorsMax: 2, floorsText: undefined, annex: undefined,
    coverage: cov, coverageUpper: undefined, far, gfa: Math.round(far * area), setbacks: axisSetbacks(2), refs, notes: [...more, ...notes.filter((n) => n !== SMALL)] });
  const none = (n: { ar: string; en: string }): Rule => ({ ok: false, setbacks: [], parking: t('', ''), refs: [a.ref], notes: [n] });
  switch (ax) {
    case 'cor_2f': return two(60, 1.2, [a.ref], [t('هذا الجزء من الكورنيش طابقان لجميع المساحات.', 'This stretch of the Corniche is two floors for every plot size.')]);
    case 'cor_m2': return { ...two(60, 1.2, [a.ref], [t('المعامل 1.2 محسوب من طابقين × 60%؛ الوثيقة لا تكتبه لهذا الجزء.', 'FAR 1.2 is worked out from two floors × 60%; the document does not state it for this stretch.')]), annex: t('ملحق (28/1-2)', 'Annex (28/1-2)') };
    case 'layth': return { ...two(65, 1.3, [a.ref], [t('هذا الجدول للأراضي المتأثرة بتوسعة الطريق ضمن مخططات تقسيمية؛ الارتدادات الخاصة بها: أمامي 3 إلى 5.5 م وجانبي 2 م.', 'This table is for plots affected by the road widening inside subdivision plans; their setbacks: front 3 to 5.5 m, sides 2 m.')]), floorsText: t('أرضي + ميزانين + أول + ملحق علوي', 'Ground + mezzanine + first + roof annex'), setbacks: [] };
    case 'cor_t1': return { ...g, refs: [a.ref, ...g.refs], notes: area >= 400 && area < 5000
      ? [t(`أطلس 1445هـ يكتب على هذا المحور «ت ح1 / 10 / 60%»، أي 10 طوابق بنسبة 60% ومعامل 6 (${Math.round(6 * area).toLocaleString('en-US')} م²)، دون تفصيل حسب المساحة. وثيقة 1447هـ الأحدث تعطي هذه المساحة ${g.far}، وتجعل المعامل 6 للأراضي من 5,000 م² فأكثر.`, `The 1445H Atlas labels this axis "10 / 60%": 10 floors at 60%, which is FAR 6 (${Math.round(6 * area).toLocaleString('en-US')} m²), whatever the plot size. The newer 1447H document gives this size ${g.far} and keeps FAR 6 for plots of 5,000 m² or more.`), ...notes] : notes };
    case 'cor_gap': return none(t('جداول الوثيقة لا تذكر هذا الجزء من الكورنيش ضمن المحاور التجارية. والأطلس لا يرسم فيه شريطاً تجارياً: على البحر ت ب وخلفه فيلات س ف.', 'The document\u2019s tables don\u2019t list this stretch of the Corniche among the commercial axes. The Atlas draws no commercial strip there either: seafront zone on the sea and villas behind.'));
    case 'ka_mid': return none(t('حسب مشروع الكورنيش الأوسط: من شارع الأمير محمد بن عبدالعزيز إلى شارع يحيى المالكي خمسة طوابق متعددة الاستعمالات، ومنه إلى شارع الحمراء فيلات طابقان، مع الرجوع إلى اللجنة الأمنية. حدد موقع القطعة من شارع يحيى المالكي.', 'Under the Middle Corniche project: five mixed-use floors from Prince Mohammed bin Abdulaziz St to Yahya Al Maliki St, then two-floor villas down to Hamra St, subject to the security committee. Check which side of Yahya Al Maliki St the plot is on.'));
    case 'cor_z': {
      if (area < 400) return { ...g, refs: [a.ref, ...g.refs], notes };
      const [floors, far, cap] = area < 600 ? [5, 3, 8] : [6, 3.6, 10];
      return { ...g, floors, far, floorsMax: cap, gfa: Math.round(far * area), refs: [a.ref], setbacks: axisSetbacks(floors), notes,
        floorsText: t(`${floors} طوابق بنسبة 60%، وأقصى عدد ${cap} بنفس المعامل`, `${floors} floors at 60%; maximum ${cap} with the same FAR`) };
    }
    case 'ka_7': {
      if (area < 400) return { ...g, refs: [a.ref, ...g.refs], notes };
      const floors = Math.min(g.floors!, 7), far = Math.min(g.far!, 4.2);
      return { ...g, floors, far, floorsMax: 7, gfa: Math.round(far * area), refs: [a.ref, ...g.refs], setbacks: axisSetbacks(floors),
        floorsText: t('بحد أقصى 7 طوابق بموجب الأمر السامي رقم 5036/م ب', 'Seven floors at most, by High Order no. 5036/م ب'),
        notes: [...(g.far! > far ? [t(`جدول 1 يعطي معامل ${g.far}، لكن سبعة طوابق بنسبة 60% لا تتسع لأكثر من 4.2.`, `Table 1 gives FAR ${g.far}, but seven floors at 60% can hold no more than 4.2.`)] : []), ...notes] };
    }
    default: return { ...g, refs: [a.ref, ...g.refs], notes };
  }
}

function axisSetbacks(floors: number) {
  const n = neighbourSetback(floors);
  return [
    t('الارتداد الأمامي على المحور أو الشارع التجاري 5 م على الأقل، و5.5 م إذا كانت المواقف داخل الارتداد (21/6-3).', 'Front setback on the axis or commercial street at least 5 m; 5.5 m if parking sits in it (21/6-3).'),
    t('3 م على باقي الشوارع (21/6-4).', '3 m on the other streets (21/6-4).'),
    n == null ? t('الجوار: حسب دليل المباني العالية لأكثر من 12 طابقاً (21/7).', 'Neighbours: high-rise guide above 12 floors (21/7).')
      : t(`الجوار: ${n} م لمبنى من ${floors} طوابق (21/7).`, `Neighbours: ${n} m for a building of ${floors} floors (21/7).`),
  ];
}

function zoneRules(zone: ZoneKey, area: number, streetW: number | null): Rule {
  const res: Rule = { ok: true, setbacks: [], parking: t('', ''), refs: [], notes: [] };
  const commSetbacks = axisSetbacks;
  const commParking = t('محلات ومعارض: موقف لكل 25 م² من المسطحات · مكاتب جديدة: 4 مواقف لكل 100 م² · سكني: موقف لكل 150 م² أو لكل وحدة أيهما أكثر (المادة 22، ص 109–111).',
    'Shops and showrooms: 1 space per 25 m² of floor area · new offices: 4 per 100 m² · residential: 1 per 150 m² or per unit, whichever is more (Art. 22, p.109–111).');

  switch (zone) {
    case 'sf':
    case 'sfa': {
      const villa: Rule = { ...res, floors: 2, floorsMax: 2, coverage: 75, coverageUpper: 75,
        annex: t('ملحق علوي حتى 70% من مساحة الطابق الذي تحته (3/8)', 'Roof annex up to 70% of the floor below (3/8)'),
        gfa: Math.round(area * (0.75 * 2 + 0.75 * 0.7)),
        gfaNote: t('تقديري: طابقان بنسبة 75% + ملحق علوي 70% من الطابق الأول. الوثيقة لا تحدد معامل مسطح بناء للفلل.', 'Estimate: two floors at 75% plus a roof annex at 70% of the first floor. The document sets no FAR for villas.'),
        setbacks: [
          t('الأمامي على الشارع الرئيس 4 م على الأقل (21/6-1).', 'Front on the main street at least 4 m (21/6-1).'),
          t('الجوار وممرات المشاة 1.5 م، والشوارع الجانبية 3 م (21/6-1).', 'Neighbours and footpaths 1.5 m; side streets 3 m (21/6-1).'),
          t('يُسمح بالبناء في ارتداد الجوار بالدور الأرضي بارتفاع حتى 4.5 م ضمن نسبة 75% (21/3).', 'Building in the neighbour setback is allowed on the ground floor, up to 4.5 m high, within the 75% (21/3).'),
        ],
        parking: t('موقفان للفيلا حتى 500 م² من المسطحات، وموقف إضافي لكل 150 م² فوقها (جدول 12، ص 110).', 'Two spaces for a villa up to 500 m² built, plus one per 150 m² above that (Table 12, p.110).'),
        refs: ['المادة 9/2-4 · ص 56', 'المادة 3/8 · ص 31', 'المادة 21 · ص 103–104'],
        notes: [
          t('يجوز تجزئة الأرض لوحدات فيلات منفصلة بشروط: شارع 15 م على الأقل، وقطعة 200 م² على الأقل بعد التجزئة (9/2-3-1).', 'The plot may be split into separate villas if the street is at least 15 m and each part at least 200 m² (9/2-3-1).'),
          t('لا تنطبق النسب على مخططات الإسكان والمخططات ذات الأنظمة الخاصة.', 'These ratios do not apply in housing projects or plans with their own approved rules.'),
        ] };
      if (zone === 'sf') return villa;
      return { ...villa, refs: ['المادة 9/4-3 · ص 57', ...villa.refs.slice(1)],
        notes: [t('للعمائر في هذه المنطقة: طابقان بحد أقصى، 65% للأرضي (خدمة ومواقف) و75% للأول والثاني (9/4-3).', 'Buildings in this zone: two floors at most, 65% ground (service and parking), 75% for upper floors (9/4-3).'), ...villa.notes] };
    }
    case 'sa': {
      const base: Rule = { ...res, floors: 4, floorsMax: 4, coverage: 65, coverageUpper: 75,
        floorsText: t('من طابقين إلى 4 طوابق سكنية + طابق مواقف + ملحق علوي', '2 to 4 residential floors + a parking floor + roof annex'),
        annex: t('ملحق علوي حتى 70% من الطابق الذي تحته (3/8)', 'Roof annex up to 70% of the floor below (3/8)'),
        gfa: Math.round(area * (0.75 * 4 + 0.75 * 0.7)),
        gfaNote: t('تقديري: 4 طوابق بنسبة 75% + ملحق 70%. الأرضي (خدمة ومواقف) 65% غير محسوب.', 'Estimate: 4 floors at 75% plus a 70% annex. The ground floor (service and parking, 65%) is not counted.'),
        setbacks: [
          t('الأمامي على الشارع الرئيس 4 م على الأقل، والجوار وممرات المشاة 2 م، والشوارع الجانبية 3 م (21/6-2).', 'Front on the main street at least 4 m; neighbours and footpaths 2 m; side streets 3 m (21/6-2).'),
          t('لا يُسمح بالبناء في ارتدادات الجوار ولا بالتلاصق إلا بموافقة الجار (21/5، 9/3-3-3).', 'No building in neighbour setbacks, and no party walls without the neighbour\u2019s consent (21/5, 9/3-3-3).'),
        ],
        parking: t('موقف لكل 150 م² أو لكل وحدة سكنية أيهما أكثر، والملحق وحدة مستقلة (جدول 12، ص 111).', 'One space per 150 m² or per flat, whichever is more; an annex counts as a flat (Table 12, p.111).'),
        refs: ['المادة 9/1-1 · ص 51', 'المادة 9/3-4 · ص 57', 'المادة 21 · ص 104'],
        notes: [t('طابق مواقف واحد لا يُحسب من الطوابق ولا من معامل مسطح البناء (22/5-5).', 'One parking floor is not counted in floors or FAR (22/5-5).')] };
      return area < 400 ? smallHolding(area, base) : base;
    }
    case 'th1':
    case 'th2': {
      const main = zone === 'th1';
      const row = [...AXES].reverse().find((r) => area >= r[0]);
      const base: Rule = { ...res, coverage: 60, setbacks: commSetbacks(5), parking: commParking,
        refs: ['جدول 1 · المادة 5/6 · ص 36–37', 'المادة 5/5 · ص 36'],
        notes: [
          t('لبعض المحاور جداول خاصة تُقدَّم على هذا الجدول، منها الكورنيش وطريق المدينة وشارع فلسطين وشارع الأمير محمد بن عبدالعزيز (جداول 2 و3، ص 37–43).', 'Some axes have their own tables that override this one, including the Corniche, Madinah Road, Palestine St and Prince Mohammed bin Abdulaziz St (Tables 2 and 3, p.37–43).'),
          t('العمق التجاري: 150 م للمحاور الرئيسة و100 م للثانوية (5/1).', 'Commercial depth: 150 m on main axes, 100 m on secondary (5/1).'),
          t('طابق مواقف واحد لا يُحسب حتى 6 طوابق، ويُضاف طابق آخر للمباني من 7 إلى 12 طابقاً (22/5-6).', 'One parking floor is not counted up to 6 floors; one more is allowed for 7–12 floors (22/5-6).'),
        ] };
      if (!row) return smallHolding(area, { ...base, notes: base.notes });
      const floors = main ? row[1] : row[3]; const far = main ? row[2] : row[4];
      const cap = area >= 3000 ? null : area >= 1000 ? 12 : area >= 600 ? 10 : floors;
      return { ...base, floors, far, floorsMax: cap, gfa: Math.round(far * area), setbacks: commSetbacks(floors),
        floorsText: cap === floors ? undefined : cap == null
          ? t(`${floors} طوابق بنسبة 60%، ويجوز أي عدد من الطوابق بنفس المعامل (دليل المباني العالية) (5/5-5)`, `${floors} floors at 60%; any number of floors with the same FAR (high-rise guide) (5/5-5)`)
          : t(`${floors} طوابق بنسبة 60%، ويجوز حتى ${cap} طابقاً بنفس المعامل (5/5)`, `${floors} floors at 60%; up to ${cap} floors with the same FAR (5/5)`) };
    }
    case 'tr1': {
      const base: Rule = { ...res, coverage: 60, setbacks: commSetbacks(5), parking: commParking,
        refs: ['جدول 4 · المادة 6/5-1 · ص 46–47', 'المادة 6/4 · ص 45'],
        notes: [
          t('العمق التجاري 75 م من الشارع (6/1).', 'Commercial depth 75 m from the street (6/1).'),
          t('لا يُعطى النظام إذا كان عرض الشارع على الطبيعة أقل من العرض التصميمي إلا بموافقة (6/4-2).', 'The rule is not granted if the street as built is narrower than its design width, unless approved (6/4-2).'),
        ] };
      if (area < 400) return smallHolding(area, base);
      let floors = 5, far = 3, cap: number | null = 6;
      if (area >= 2000 && area < 3000) cap = 9;
      if (area >= 3000) {
        if (streetW == null) return { ...base, ok: false, notes: [t('أدخل عرض الشارع: للمساحات 3,000 م² فأكثر يتغير النظام حسب العرض.', 'Enter the street width: for 3,000 m² or more the rule depends on it.'), ...base.notes] };
        if (streetW < 32) cap = 10; else if (streetW < 52) { floors = 6; far = 3.6; cap = 12; } else { floors = 7; far = 4.2; cap = null; }
      }
      return { ...base, floors, far, floorsMax: cap, gfa: Math.round(far * area), setbacks: commSetbacks(floors),
        floorsText: t(`${floors} طوابق بنسبة 60%، وأقصى عدد ${cap == null ? 'بدون حد أقصى (دليل المباني العالية)' : cap}`, `${floors} floors at 60%; maximum ${cap == null ? 'no cap (high-rise guide)' : cap}`) };
    }
    case 'tr_sa': {
      const base: Rule = { ...res, coverage: 60, setbacks: commSetbacks(5), parking: commParking,
        refs: ['جدول 5 · المادة 6/5-2-1 · ص 47'], notes: [t('العمق التجاري 50 م من الشارع (6/1).', 'Commercial depth 50 m from the street (6/1).')] };
      if (area < 400) return smallHolding(area, base);
      let floors = 5, far = 3, cap = 6;
      if (area >= 5000) {
        if (streetW == null) return { ...base, ok: false, notes: [t('أدخل عرض الشارع: للمساحات فوق 5,000 م² يتغير النظام حسب العرض.', 'Enter the street width: above 5,000 m² the rule depends on it.'), ...base.notes] };
        if (streetW >= 52) { floors = 6; far = 3.6; cap = 7; }
      }
      return { ...base, floors, far, floorsMax: cap, gfa: Math.round(far * area), setbacks: commSetbacks(floors),
        floorsText: t(`${floors} طوابق بنسبة 60%، وأقصى عدد ${cap}`, `${floors} floors at 60%; maximum ${cap}`) };
    }
    case 'tr_sf':
      return { ...res, floors: 2, floorsMax: 2, coverage: 60, far: 1.2, gfa: Math.round(1.2 * area),
        floorsText: t('أرضي + ميزانين + أول + ملحق 50%', 'Ground + mezzanine + first + 50% annex'),
        setbacks: commSetbacks(2), parking: commParking,
        refs: ['جدول 6 · المادة 6/5-2-2 · ص 48', 'المادة 6/4/4-2 · ص 46'],
        notes: [t('لجميع المساحات وعروض الشوارع. إذا كان النظام القائم قبل صدور الوثيقة أكثر من طابقين يُطبَّق النظام القائم (6/4/4-3).', 'For all plot sizes and street widths. If the rule in force before this document allowed more than two floors, that rule applies (6/4/4-3).')] };
    case 'tb':
      return { ...res, floors: 2, floorsMax: 2, coverage: 30, far: 0.6, gfa: Math.round(0.6 * area),
        annex: t('ملاحق علوية بنسبة 50% من مساحة الطابق العلوي', 'Roof annexes at 50% of the top floor'),
        setbacks: [t('حسب لوحات أطلس المخطط المحلي.', 'Per the Local Plan Atlas panels.')],
        parking: t('حسب الاستخدام (جدول 12، ص 110–111).', 'By use (Table 12, p.110–111).'),
        refs: ['المادة 7/4 · ص 48'],
        notes: [t('تنطبق على الأراضي الواقعة على البحر مباشرة بلا طريق أو ملكية تفصلها عنه (7/1).', 'For plots directly on the sea, with no road or other property in between (7/1).'), t('من مركز قيادة حرس الحدود عند التقاء البحر المفتوح مع شرم أبحر وحتى حدود المحافظة شمالاً، تُعد الأراضي المحققة للمعايير الخاصة (13/5-4) مشاريع متميزة (7/3-2).', 'From the Border Guard command at the mouth of Sharm Obhur north to the governorate limit, plots that meet the special criteria (13/5-4) are treated as featured projects (7/3-2).'), t('أقصى نسبة بناء للطابق 40% شاملة الملاحق الأرضية (7/3-1).', 'Coverage may reach 40% at most, ground annexes included (7/3-1).')] };
    default:
      return { ...res, ok: false, setbacks: [], parking: t('', ''),
        refs: ['المواد 4، 8، 10–15 · ص 33–79'],
        notes: [t('أنظمة هذه المناطق تُحدد بلوحات أطلس المخطط المحلي أو بقرار الجهة المختصة، وليست جدولاً عاماً. راجع المادة الخاصة بالمنطقة.', 'Rules for these zones are set by the Local Plan Atlas panels or by the competent authority, not by a general table. See the zone\u2019s own article.')] };
  }
}

/** Streets named in the document as commercial axes (Art. 5/3, p.35) and main commercial streets (Art. 6/3, p.44–45).
 *  Matching a road name near the plot gives a suggestion only: the rule applies to the first block facing the road,
 *  and some entries cover only a segment. */
const STREETS: { k: ZoneKey; names: string[]; seg?: string }[] = [
  { k: 'th1', names: ['الكورنيش', 'الأمير خالد الفيصل'], seg: 'مقاطع محددة (5/3-1)' },
  { k: 'th1', names: ['طريق المدينة', 'المدينة المنورة'], seg: 'من ميدان البيعة حتى شارع الأمل (5/3-1)' },
  { k: 'th1', names: ['الملك فهد'] }, { k: 'th1', names: ['الأمير ماجد'] },
  { k: 'th1', names: ['الملك عبدالله', 'الملك عبد الله'], seg: 'حتى تقاطعه مع طريق الحرمين (5/3-1)' },
  { k: 'th1', names: ['الملك فيصل'], seg: 'من كوبري الفلاح جنوباً (5/3-1)' },
  { k: 'th1', names: ['الملك عبدالعزيز', 'الملك عبد العزيز', 'الأندلس'] },
  { k: 'th1', names: ['الليث'], seg: 'من طريق الحرمين جنوباً (5/3-1)' },
  { k: 'th2', names: ['طريق مكة', 'مكة المكرمة'], seg: 'من طريق الملك خالد إلى طريق الحرمين (5/3-2)' },
  { k: 'th2', names: ['فلسطين'], seg: 'حتى طريق الحرمين شرقاً (5/3-2)' },
  { k: 'th2', names: ['الأمير محمد بن عبدالعزيز', 'الأمير محمد بن عبد العزيز', 'التحلية'], seg: 'حتى طريق الحرمين شرقاً (5/3-2)' },
  { k: 'th2', names: ['صاري'] },
  { k: 'tr1', names: ['الأمير سلطان'] }, { k: 'tr1', names: ['الأمير أحمد بن عبدالعزيز', 'النزهة'] },
  { k: 'tr1', names: ['المكرونة'] }, { k: 'tr1', names: ['عبدالله السليمان', 'عبد الله السليمان'] },
  { k: 'tr1', names: ['الأمير متعب'] }, { k: 'tr1', names: ['عبدالعزيز بن باز', 'عبد العزيز بن باز', 'ابن باز'] },
  { k: 'tr1', names: ['الحرمين'] }, { k: 'tr1', names: ['الملك خالد'] }, { k: 'tr1', names: ['مكة القديم'] },
  { k: 'tr1', names: ['البترجي'], seg: 'بعد توفير الحلول المرورية (6/3)' }, { k: 'tr1', names: ['الفلاح'] },
  { k: 'tr1', names: ['محمد إبراهيم مسعود', 'محمد ابراهيم مسعود'], seg: 'بعد توفير الحلول المرورية (6/3)' },
  { k: 'tr1', names: ['حراء'] }, { k: 'tr1', names: ['جدة مكة'] },
  { k: 'tr1', names: ['الأمير سعود الفيصل', 'الروضة'] }, { k: 'tr1', names: ['هدى الشام'] }, { k: 'tr1', names: ['عسفان'] },
];

const normAr = (s: string) => s.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();

export type StreetHint = { road: string; zone: ZoneKey; seg?: string };
/** Road names found near the clicked spot → zones the document gives those roads. */
export function streetHints(roads: string[]): StreetHint[] {
  const out: StreetHint[] = [];
  for (const road of roads) {
    const r = normAr(road);
    for (const s of STREETS) {
      if (s.names.some((n) => r.includes(normAr(n)))) {
        // "طريق المدينة" also matches "شارع المدينة..." etc. — keep one hint per road and zone
        if (!out.some((o) => o.road === road && o.zone === s.k)) out.push({ road, zone: s.k, seg: s.seg });
      }
    }
  }
  return out;
}

/** Named in the document but on no open road map, so only the name can point to them. */
const NAME_ONLY = /السليمان|متعب|عسفان/;

/** The other listed streets are found by position (lib/axes.ts), not by name. */
export const nameOnlyHints = (roads: string[]) => streetHints(roads.filter((r) => NAME_ONLY.test(r)));

/** "منطقة عمائر" / "حي فلل": the zone the advertiser states. Newer plans can differ from the Atlas. */
const SAID = /(?<!مقابل )(?:منطق[ةه]|حي|مخطط|نظام(?: البناء)?)\s*[:(]?\s*(?:ال)?(فلل|عمائر|عماير)(?![\u0621-\u064A])/u;

export type ZoneGuess = { zone: ZoneKey; ax?: AxisKey; why: { ar: string; en: string }; alt?: ZoneKey };
/** Best guess of a land ad's zone. `ga`: what the Local Plan Atlas shows at the pin (lib/atlasZones.ts); a pin can be metres off, so this stays an estimate.
 *  `gx`: the axis the pinned plot faces (lib/axes.ts), null when its pin faces none. Many ads name the Corniche or a main
 *  road only as "close to it", so the ad's words count only when there is no pin to check them against. */
export function guessZone(o: { title?: string | null; notes?: string | null; land_use?: string | null; street_w?: number | null; gx?: string | null; ga?: number | null }): ZoneGuess {
  const text = `${o.title ?? ''} ${o.notes ?? ''}`;
  if (/(?:أرض|ارض|للبيع)[^.\n]{0,40}على البحر مباشر|شاطئ خاص/.test(text)) return { zone: 'tb', why: t('الإعلان يذكر أن الأرض على البحر مباشرة، فافترضنا المنطقة البحرية (المادة 7).', 'The ad says the plot is directly on the sea, so the seafront zone is assumed (Art. 7).'), alt: 'sf' };
  const sea = !!o.ga && !(o.ga >> 5) && (o.ga & 31) === 7; // the sea side of the Corniche, not the plots facing it
  if (o.gx && o.gx in AXIS && !sea) {
    const k = o.gx as AxisKey;
    return { zone: AXIS[k].zone, ax: k, why: t(`موقع الأرض على ${axisLabel(k, true)}، وله جدول في الوثيقة (${AXIS[k].ref}).`, `The plot\u2019s pin is on ${axisLabel(k, false)}, which the document lists (${AXIS[k].ref}).`) };
  }
  const roads = [...text.matchAll(/(?:شارع|طريق)\s+[^,،.\n|]{2,40}/g)].map((m) => m[0].trim()).filter((r) => o.gx === undefined || NAME_ONLY.test(r));
  const h = streetHints(roads)[0];
  if (h) return { zone: h.zone, why: t(`الشارع "${h.road}" مذكور في قوائم المادتين 5/3 و6/3${h.seg ? ` (${h.seg})` : ''}.`, `"${h.road}" is listed in Art. 5/3 / 6/3${h.seg ? ` (${h.seg})` : ''}.`) };
  const use = o.land_use ?? '';
  const sw = o.street_w ?? null;
  const com = /تجاري/.test(use) || /تجاري|تجارية/.test(o.title ?? '');
  const m = text.match(SAID)?.[1], said: ZoneKey | null = m ? (m === 'فلل' ? 'sf' : 'sa') : null;
  const claim = said === 'sf' ? t('الإعلان يذكر أنها منطقة فلل', 'The ad says it is a villa area') : t('الإعلان يذكر أنها منطقة عمائر', 'The ad says it is an apartment-building area');
  if (o.ga) {
    const hit = fromCode(o.ga), z = atlasZone(hit), gap = atlasGap(hit);
    const says = t(`أطلس المخطط المحلي 1445هـ يرسم هذا الموقع: ${atlasText(hit, true)}.`, `The Local Plan Atlas 1445H shows this spot as: ${atlasText(hit, false)}.`);
    if (com && !hit.strip && (z === 'sa' || z === 'sf' || z === 'sfa')) return { zone: z === 'sa' ? 'tr_sa' : 'tr_sf', why: t(`الإعلان يصفها تجارية، فافترضنا شارعاً تجارياً محلياً. ${says.ar}`, `The ad says commercial, so a local commercial street is assumed. ${says.en}`), alt: z };
    if (said && gap) return { zone: said, why: t(`${claim.ar}. ${says.ar} تأكد من المخطط المعتمد للأرض.`, `${claim.en}. ${says.en} Check the plot\u2019s approved plan.`) };
    if (said && (z === 'sa' || z === 'sf' || z === 'sfa') && (said === 'sa') !== (z === 'sa')) return { zone: z, alt: said, why: t(`${says.ar} لكن ${claim.ar}، فقد يكون لها مخطط معتمد أحدث: تأكد منه.`, `${says.en} But ${claim.en.replace('The', 'the')}, so a newer approved plan may apply: check it.`) };
    if (z || gap) return { zone: z ?? 'other', why: gap ? t(`${says.ar} ${gap.ar}`, `${says.en} ${gap.en}`) : says };
  }
  if (said && !com) return { zone: said, why: t(`${claim.ar}.`, `${claim.en}.`), alt: said === 'sa' ? 'sf' : 'sa' };
  if (com) {
    return sw != null && sw >= 30
      ? { zone: 'tr1', why: t(`الإعلان يصفها تجارية على شارع ${sw} م، فافترضنا شارعاً تجارياً رئيساً.`, `The ad says commercial on a ${sw} m street, so a main commercial street is assumed.`), alt: 'tr_sa' }
      : { zone: 'tr_sa', why: t('الإعلان يصفها تجارية، فافترضنا شارعاً تجارياً محلياً في منطقة عمائر.', 'The ad says commercial, so a local commercial street in an apartment area is assumed.'), alt: 'tr1' };
  }
  return { zone: 'sa', why: t('الإعلان يصفها سكنية ولا يحدد النطاق، فافترضنا منطقة عمائر سكنية. إن كانت في منطقة فيلات فالنظام مختلف (انظر البديل).', 'The ad says residential without a zone, so an apartment-building zone is assumed. A villa zone has different rules (see the alternative).'), alt: 'sf' };
}
