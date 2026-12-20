export const n0 = (v: number | null | undefined) => (v == null ? '–' : Math.round(v).toLocaleString('en-US'));
export const bn = (v: number | null | undefined) => (v == null ? '–' : (v / 1e9).toFixed(1));
export const mn = (v: number | null | undefined) => (v == null ? '–' : (v / 1e6).toFixed(1));
export const pct = (v: number | null | undefined, d = 1) => (v == null || !isFinite(v) ? '–' : `${v > 0 ? '+' : ''}${(v * 100).toFixed(d)}%`);
export const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const quantile = (xs: number[], p: number) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b); const i = (s.length - 1) * p; const lo = Math.floor(i);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo);
};

// "2026-Q3" -> "Q3 2026" / "ر3 2026"
export const qName = (q: string, ar: boolean) => { const [y, n] = q.split('-Q'); return ar ? `ر${n} ${y}` : `Q${n} ${y}`; };
export const period = (from: string, to: string, ar: boolean) => `${qName(from, ar)} – ${qName(to, ar)}`;

/** "via" note when part of the data comes from the KSA Land Data open copy of the Ministry's portal data */
export const viaNote = (st: { sources: { id: string; from: string; to: string }[] }, ar: boolean) => {
  const k = st.sources.find((s) => s.id === 'moj_sales_ksald' && s.from);
  return k ? (ar ? `صفقات ${k.from} إلى ${k.to} عبر نسخة KSA Land Data المفتوحة لبيانات الوزارة` : `deals ${k.from} to ${k.to} via the KSA Land Data open copy of the Ministry's data`) : undefined;
};
