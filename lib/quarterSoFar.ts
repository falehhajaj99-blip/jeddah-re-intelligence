/** The quarter still running, read by hand from the Ministry of Justice's public report on 30 December 2026.
 *  The single deals of this quarter are not published yet, so only totals exist: they give an average (value ÷ area),
 *  never a median, and they stay out of every other figure on the site.
 *  Check made the same day: the report's totals for Q3 2026 (4,771 deals, SAR 6,871,864,344) equal the deeds in our database. */
export type Total = { deals: number; value: number; area: number };
export const REPORT_URL = 'https://www.moj.gov.sa/ar/OpenData/PowerBIReport/pages/bireportrealestate.aspx';

export const SO_FAR = {
  quarter: '2026-Q4', from: '2026-10-01', to: '2026-11-29', days: 60, readOn: '2026-12-30',
  all: { deals: 3328, value: 4_944_853_777, area: 1_650_161 },
  commercial: { deals: 111, value: 1_480_191_292, area: 417_985 },
};

/** Q3 2026, from the deeds in our database, worked out the same way so the two can be compared. */
export const BEFORE = {
  quarter: '2026-Q3', days: 92,
  all: { deals: 4771, value: 6_871_864_344, area: 3_263_748 },
  residential: { deals: 4590, value: 5_727_065_462, area: 2_679_724 },
  commercial: { deals: 180, value: 1_142_998_882, area: 577_350 },
};

/** Busiest districts of the running quarter, all property types together. */
export const BUSIEST: { ar: string; en: string; now: Total; before: Total }[] = [
  { ar: 'الفلاح', en: 'Al Falah', now: { deals: 726, value: 502_115_928, area: 152_579 }, before: { deals: 24, value: 27_324_651, area: 14_211 } },
  { ar: 'السلامة', en: 'Al Salamah', now: { deals: 134, value: 132_702_150, area: 23_894 }, before: { deals: 216, value: 273_145_253, area: 48_599 } },
  { ar: 'الروضة', en: 'Al Rawdah', now: { deals: 125, value: 144_551_786, area: 21_505 }, before: { deals: 238, value: 304_800_274, area: 48_811 } },
  { ar: 'الصفا', en: 'Al Safa', now: { deals: 103, value: 92_490_913, area: 21_003 }, before: { deals: 238, value: 231_613_313, area: 54_148 } },
  { ar: 'الريان', en: 'Al Rayyan', now: { deals: 99, value: 61_080_141, area: 20_734 }, before: { deals: 141, value: 201_094_004, area: 31_300 } },
  { ar: 'النزهة', en: 'Al Nuzhah', now: { deals: 95, value: 61_773_809, area: 18_456 }, before: { deals: 201, value: 184_234_183, area: 41_555 } },
];

export const minus = (a: Total, b: Total): Total => ({ deals: a.deals - b.deals, value: a.value - b.value, area: a.area - b.area });
export const average = (t: Total) => Math.round(t.value / t.area);
