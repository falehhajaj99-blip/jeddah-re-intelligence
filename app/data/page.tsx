import { q, type Dataset, type IngestRun } from '@/lib/db';
import More from '@/components/More';
import { getLang } from '@/lib/i18n';
import { n0 } from '@/lib/format';

export const revalidate = 3600;

export default async function DataHub() {
  const ar = (await getLang()) === 'ar'; const T = (a: string, e: string) => (ar ? a : e);
  const [ds, runs, tot] = await Promise.all([
    q<Dataset[]>('datasets?select=*&order=grade,id'),
    q<IngestRun[]>('ingest_runs?select=*&order=source_file.desc,run_at.desc&limit=60'),
    q<{ quarter: string; deals: number }[]>('city_quarter_stats?select=quarter,deals'),
  ]);
  const total = tot.reduce((s, r) => s + r.deals, 0);
  const last = new Map<string, IngestRun>(); for (const r of runs) if (!last.has(r.source_file)) last.set(r.source_file, r);
  const latest = [...last.values()].filter((r) => r.source_file !== 'daily_refresh');
  const lastCheck = last.get('daily_refresh');
  const flagged = latest.filter((r) => r.status === 'loaded').reduce((s, r) => s + (r.rows_flagged ?? 0), 0);
  // a copy that was rejected or missing no longer matters once the Ministry's own file for that quarter is loaded
  const official = new Set(latest.filter((r) => r.status === 'loaded' && r.source_file.startsWith('open.data.gov.sa')).map((r) => r.source_file.match(/\d{4}-Q\d/)?.[0]));
  const state = (r: IngestRun) => (r.source_file.startsWith('MOJ-Sales') && r.status !== 'loaded' && official.has(r.source_file.match(/\d{4}-Q\d/)?.[0]) ? 'replaced' : r.status);
  const NAMES: Record<string, [string, string]> = { loaded: ['محمّل', 'loaded'], checked: ['فُحص', 'checked'], not_published: ['لم يُنشر بعد', 'not published'], rejected: ['مرفوض', 'rejected'], replaced: ['حلّ محله الملف الرسمي', 'replaced by the official file'], standby: ['احتياطي', 'standby'] };
  const name = (k: string) => (NAMES[k] ? T(...NAMES[k]) : k.replace('_', ' '));
  const cls: Record<string, string> = { standby: 'wait', live: 'ok', planned: 'wait', to_source: 'wait', licence_needed: 'no', partnership_needed: 'no', no_access: 'no' };
  return (
    <>
      <header><div className="eyebrow">{T('مصادر البيانات', 'Data hub')}</div><h1>{T('ما البيانات التي لدينا، ومن أين جاءت، وما مدى موثوقيتها؟', 'What we hold, where it came from, and how far to trust it')}</h1><p className="sub">{T('كل رقم في المنصة يعود إلى مجموعة بيانات في هذه الصفحة.', 'Every figure on the platform traces back to a dataset on this page.')}</p></header>
      <div className="grid4">
        <div className="card kpi"><span className="l">{T('صكوك جدة المحفوظة', 'Jeddah sale deeds held')}</span><span className="v">{n0(total)}</span></div>
        <div className="card kpi"><span className="l">{T('اجتازت فحوص الجودة', 'Passed quality checks')}</span><span className="v">{((1 - flagged / total) * 100).toFixed(1)}%</span><span className="note">{n0(flagged)} {T('مستبعدة من التسعير', 'excluded from pricing')}</span></div>
        <div className="card kpi"><span className="l">{T('آخر فحص تلقائي', 'Last automatic check')}</span><span className="v" style={{ fontSize: 18 }}>{lastCheck ? new Date(lastCheck.run_at).toLocaleString('en-GB', { timeZone: 'Asia/Riyadh', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–'}</span><span className="note">{T('يومياً 3:00 صباحاً بتوقيت الرياض. وزارة العدل تنشر ربع سنوياً.', 'Daily at 3:00 AM Riyadh time. MoJ publishes quarterly.')}</span></div>
        <div className="card kpi"><span className="l">{T('مجموعات بيانات حية', 'Datasets live')}</span><span className="v">{ds.filter((d) => d.status === 'live').length} / {ds.length}</span></div>
      </div>
      <section className="card"><h2>{T('فهرس البيانات', 'Dataset catalogue')}</h2>
        <div className="dsl">{ds.map((d) => (
          <details key={d.id} className="dsr"><summary><span className="pill">{d.grade}</span><span className="lt"><b>{ar ? d.name_ar ?? d.name_en : d.name_en}</b><small>{d.source}</small></span><span className={`pill ${cls[d.status] ?? ''}`}>{name(d.status)}</span></summary>
            <dl><div><dt>{T('الترخيص والاستخدام', 'Licence and use')}</dt><dd>{d.licence}</dd></div><div><dt>{T('التحديث', 'Updates')}</dt><dd>{d.update_frequency ?? '–'}</dd></div><div><dt>{T('الدقة', 'Resolution')}</dt><dd>{d.resolution ?? '–'}</dd></div>{d.coverage_to && <div><dt>{T('التغطية', 'Coverage')}</dt><dd><bdi dir="ltr">{d.coverage_from} → {d.coverage_to}</bdi></dd></div>}</dl>
          </details>))}</div>
        <p className="note">{T('A: رسمية وكاملة للفترة. B: رسمية مع فجوات أو قيود وصول. C: مفتوحة أو من طرف ثالث وغير متحقق منها. D: تقدير أو غير متوفرة بعد.', 'A: official, complete for the period. B: official, with gaps or access limits. C: open or third-party, unverified. D: estimate or not yet held.')}</p>
      </section>
      <div className="mores"><More id="d-log" title={T('سجل الإدخال', 'Ingest log')} hint={T(`${latest.length} ملفاً`, `${latest.length} files`)}>
        <p className="note">{T('المرجع هو ملفات وزارة العدل نفسها على منصة البيانات المفتوحة (open.data.gov.sa)، وطوبقت معها كل الصفقات واحدة واحدة. ملفات MOJ-Sales وksa-land-data نسخ منها تُجلب تلقائياً، ويحل الملف الرسمي محلها عند أي اختلاف. يُرفض الملف تلقائياً إذا كانت أغلب تواريخه خارج الربع المعلن.', 'The reference is the Ministry of Justice’s own files on open.data.gov.sa; every deed was matched with them one by one. MOJ-Sales and ksa-land-data files are copies fetched automatically, and the official file replaces them wherever they differ. A file is rejected automatically when most of its dates fall outside its stated quarter.')}</p>
        <div className="scroll"><table className="t"><thead><tr><th>{T('الملف', 'File')}</th><th>{T('الحالة', 'Status')}</th><th className="num">{T('صفوف جدة', 'Jeddah rows')}</th><th className="num">{T('حُمّلت', 'Loaded')}</th><th className="num">{T('مُعلَّمة', 'Flagged')}</th><th>{T('ملاحظة', 'Note')}</th></tr></thead>
          <tbody>{latest.map((r) => <tr key={r.id}><td className="mono">{r.source_file}</td><td><span className={`pill ${r.status === 'loaded' || r.status === 'checked' ? 'ok' : state(r) === 'not_published' || state(r) === 'replaced' ? 'wait' : 'no'}`}>{name(state(r))}</span></td><td className="num">{n0(r.rows_read)}</td><td className="num">{n0(r.rows_loaded)}</td><td className="num">{n0(r.rows_flagged)}</td><td className="note">{r.message}</td></tr>)}</tbody></table></div>
      </More></div>
    </>
  );
}
