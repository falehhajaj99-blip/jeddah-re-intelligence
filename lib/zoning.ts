/** Jeddah Local Plan building rules (وثيقة أنظمة وضوابط البناء للمخطط المحلي لمحافظة جدة، أمانة محافظة جدة 1447هـ / 2025م).
 *  Only the general rules by zone, plot area and street width are encoded here. Street-specific tables (Corniche,
 *  Madinah Road, Palestine St…), approved-plan exceptions and Atlas panels can override them, so every result says
 *  which article and page it comes from and that the Atlas is the final word for a given plot.
 *  Page numbers are the document's own (ص n من 140). */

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

export function plotRules(zone: ZoneKey, area: number, streetW: number | null): Rule {
  const res: Rule = { ok: true, setbacks: [], parking: t('', ''), refs: [], notes: [] };
  const commSetbacks = (floors: number) => {
    const n = neighbourSetback(floors);
    return [
      t('الارتداد الأمامي على المحور أو الشارع التجاري 5 م على الأقل، و5.5 م إذا كانت المواقف داخل الارتداد (21/6-3).', 'Front setback on the axis or commercial street at least 5 m; 5.5 m if parking sits in it (21/6-3).'),
      t('3 م على باقي الشوارع (21/6-4).', '3 m on the other streets (21/6-4).'),
      n == null ? t('الجوار: حسب دليل المباني العالية لأكثر من 12 طابقاً (21/7).', 'Neighbours: high-rise guide above 12 floors (21/7).')
        : t(`الجوار: ${n} م لمبنى من ${floors} طوابق (21/7).`, `Neighbours: ${n} m for a building of ${floors} floors (21/7).`),
    ];
  };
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
        notes: [t('الأراضي من مركز قيادة حرس الحدود حتى شرم أبحر جنوباً تُعامل كمشاريع متميزة (7/3-2).', 'Plots from the Border Guard command south to Sharm Obhur are treated as featured projects (7/3-2).')] };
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
  { k: 'th1', names: ['الكورنيش'], seg: 'مقاطع محددة (5/3-1)' },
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

/** Area of a polygon given as [lng, lat] points, in m² (local equirectangular projection; plots are small). */
export function polygonArea(pts: [number, number][]): number {
  if (pts.length < 3) return 0;
  const lat0 = (pts.reduce((a, p) => a + p[1], 0) / pts.length) * Math.PI / 180;
  const R = 6371008.8;
  const xy = pts.map(([lo, la]) => [lo * Math.PI / 180 * R * Math.cos(lat0), la * Math.PI / 180 * R]);
  let s = 0;
  for (let i = 0; i < xy.length; i++) { const [x1, y1] = xy[i], [x2, y2] = xy[(i + 1) % xy.length]; s += x1 * y2 - x2 * y1; }
  return Math.abs(s) / 2;
}

export type ZoneGuess = { zone: ZoneKey; why: { ar: string; en: string }; alt?: ZoneKey };
/** Best guess of a land ad's zone. The plot's real zone is on the municipal atlas (not open data), so this is always labelled an estimate. */
export function guessZone(o: { title?: string | null; notes?: string | null; land_use?: string | null; street_w?: number | null }): ZoneGuess {
  const text = `${o.title ?? ''} ${o.notes ?? ''}`;
  const roads = [...text.matchAll(/(?:شارع|طريق)\s+[^,،.\n|]{2,40}/g)].map((m) => m[0].trim());
  const h = streetHints(roads)[0];
  if (h) return { zone: h.zone, why: t(`الشارع "${h.road}" مذكور في قوائم المادتين 5/3 و6/3${h.seg ? ` (${h.seg})` : ''}.`, `"${h.road}" is listed in Art. 5/3 / 6/3${h.seg ? ` (${h.seg})` : ''}.`) };
  const use = o.land_use ?? '';
  const sw = o.street_w ?? null;
  if (/تجاري/.test(use) || /تجاري|تجارية/.test(o.title ?? '')) {
    return sw != null && sw >= 30
      ? { zone: 'tr1', why: t(`الإعلان يصفها تجارية على شارع ${sw} م، فافترضنا شارعاً تجارياً رئيساً.`, `The ad says commercial on a ${sw} m street, so a main commercial street is assumed.`), alt: 'tr_sa' }
      : { zone: 'tr_sa', why: t('الإعلان يصفها تجارية، فافترضنا شارعاً تجارياً محلياً في منطقة عمائر.', 'The ad says commercial, so a local commercial street in an apartment area is assumed.'), alt: 'tr1' };
  }
  return { zone: 'sa', why: t('الإعلان يصفها سكنية ولا يحدد النطاق، فافترضنا منطقة عمائر سكنية. إن كانت في منطقة فيلات فالنظام مختلف (انظر البديل).', 'The ad says residential without a zone, so an apartment-building zone is assumed. A villa zone has different rules (see the alternative).'), alt: 'sf' };
}
