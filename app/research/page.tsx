import { q } from '@/lib/db';
import More from '@/components/More';
import { getLang } from '@/lib/i18n';

export const revalidate = 3600;

type Fig = { id: number; publisher: string; report: string; period: string; published: string | null; sector: string; metric_ar: string; metric_en: string; value: string; change: string | null; url: string; via: string | null; grade: string; note: string | null };
type Watch = { id: string; publisher: string; name_en: string; name_ar: string; url: string; method: string; last_status: number | null; last_edition: string | null; edition_changed_at: string | null; last_checked: string | null; note: string | null };

const riyadh = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Riyadh', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–');

export default async function Research() {
  const ar = (await getLang()) === 'ar'; const T = (a: string, e: string) => (ar ? a : e);
  const [figs, watch] = await Promise.all([
    q<Fig[]>('research_figures?select=*&order=published.desc,publisher,id'),
    q<Watch[]>('source_watch?select=*&order=method,publisher'),
  ]);
  const sectors: [string, string, string][] = [['residential', 'السكني', 'Residential'], ['office', 'المكاتب', 'Office'], ['retail', 'التجزئة', 'Retail'], ['hospitality', 'الضيافة', 'Hospitality'], ['all', 'عام', 'General']];
  const sign = (c: string | null) => (!c ? '' : c.trim().startsWith('-') ? 'neg' : c.trim().startsWith('+') || c.includes('+') ? 'pos' : '');
  return (
    <>
      <header>
        <div className="eyebrow">{T('أبحاث السوق', 'Market research')}</div>
        <h1>{T('ماذا تقول شركات الأبحاث العقارية عن جدة؟', 'What the research houses say about Jeddah')}</h1>
        <p className="sub">{T('أرقام رئيسية فقط من تقارير JLL و CBRE و Knight Frank و Colliers، مع رابط المصدر لكل رقم. لا ننسخ التقارير؛ اقرأ الأصل للتفاصيل.', 'Headline figures only from JLL, CBRE, Knight Frank and Colliers, each linked to its source. We do not copy reports; read the original for detail.')}</p>
      </header>


      <div className="mores">
      {sectors.map(([k, a, e], si) => {
        const rows = figs.filter((f) => f.sector === k); if (!rows.length) return null;
        return (
          <More id={`r-${k}`} key={k} open={si === 0} title={T(a, e)} hint={T(`${rows.length} أرقام`, `${rows.length} figures`)}>
            <div className="figgrid">
              {rows.map((f) => (
                <article key={f.id} className="fig">
                  <div className="fh"><span className="pill">{f.publisher}</span><span className="pill">{f.period}</span><span className="pill" title={T('درجة الثقة', 'Confidence grade')}>{f.grade}</span></div>
                  <div className="fm">{ar ? f.metric_ar : f.metric_en}</div>
                  <div className="fv"><span className="num">{f.value === '—' ? '' : f.value}</span>{f.change && <span className={`num ${sign(f.change)}`}>{f.change}</span>}</div>
                  {f.note && <div className="note">{f.note}</div>}
                  <a className="note" href={f.url} target="_blank" rel="noopener noreferrer">{f.report}{f.via ? ` · ${T('عبر', 'via')} ${f.via}` : ''} ↗</a>
                </article>
              ))}
            </div>
          </More>
        );
      })}
      </div>
      <div className="mores"><More id="r-watch" title={T('مراقبة المصادر اليومية', 'Daily source monitor')} hint={T(`${watch.length} مصادر`, `${watch.length} sources`)}>
        <p className="note">{T('تفحص المنصة هذه الصفحات كل ليلة (3:10 صباحاً بتوقيت الرياض) وتسجّل الإصدار الأحدث. المواقع التي تحجب الفحص الآلي تُراجع يدوياً.', 'The platform checks these pages every night (3:10 AM Riyadh time) and records the latest edition. Sites that block automated checks are reviewed by hand.')}</p>
        <div className="scroll" style={{ maxHeight: 'none' }}>
          <table className="t"><thead><tr><th>{T('الناشر', 'Publisher')}</th><th>{T('المصدر', 'Source')}</th><th>{T('أحدث إصدار', 'Latest edition')}</th><th>{T('آخر فحص', 'Last checked')}</th><th>{T('الطريقة', 'Method')}</th></tr></thead>
            <tbody>{watch.map((w) => (
              <tr key={w.id}>
                <td><b style={{ fontWeight: 500 }}>{w.publisher}</b></td>
                <td><a href={w.url} target="_blank" rel="noopener noreferrer">{ar ? w.name_ar : w.name_en}</a>{w.note && <div className="note">{w.note}</div>}</td>
                <td>{w.last_edition ? <span className="pill ok">{w.id === 'moj_mirror' ? riyadh(w.last_edition) : w.last_edition}</span> : '–'}{w.edition_changed_at && <div className="note">{T('رُصد', 'Detected')} {riyadh(w.edition_changed_at)}</div>}</td>
                <td className="note">{riyadh(w.last_checked)}{w.last_status && w.last_status !== 200 ? ` · HTTP ${w.last_status}` : ''}</td>
                <td><span className={`pill ${w.method === 'auto' ? 'ok' : 'wait'}`}>{w.method === 'auto' ? T('آلي', 'Automatic') : T('يدوي', 'Manual')}</span></td>
              </tr>))}</tbody></table>
        </div>
      </More></div>

      <div className="alert">{T('هذه أرقام منشورة من أطراف خاصة (الدرجة B أو C) وتختلف منهجياتها عن صكوك وزارة العدل. لم تنشر Knight Frank و Colliers أرقاماً خاصة بجدة تحققنا منها بعد؛ ستُضاف عند صدورها. الاستخدام التجاري لمحتوى هذه التقارير يخضع لشروط ناشريها.', 'These are figures published by private firms (grade B or C), and their methods differ from MoJ deeds. Knight Frank and Colliers have not yet published Jeddah figures we could verify; they will be added when they do. Commercial reuse of report content is subject to each publisher\u2019s terms.')}</div>
    </>
  );
}
