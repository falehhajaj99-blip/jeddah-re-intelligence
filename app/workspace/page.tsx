import { districtScores } from '@/lib/db';
import More from '@/components/More';
import { getLang } from '@/lib/i18n';
import WorkspaceClient from './WorkspaceClient';

export default async function Workspace() {
  const ar = (await getLang()) === 'ar';
  const ds = await districtScores();
  const districts = ds.map((d) => ({ id: d.id, label: ar ? d.name_ar : d.name_en ?? d.name_ar }));
  const plans = [
    ['Professional', 'SAR 24,000', ar ? 'سنوياً · حتى 3 مستخدمين' : 'per year · up to 3 users'],
    ['Business', 'SAR 90,000', ar ? 'سنوياً · حتى 10 مستخدمين' : 'per year · up to 10 users'],
    ['Enterprise', ar ? 'من SAR 250,000' : 'From SAR 250,000', ar ? 'سنوياً · واجهة برمجية ودخول موحد' : 'per year · API and single sign-on'],
  ];
  return (
    <>
      <header><div className="eyebrow">{ar ? 'مساحة عمل الفريق' : 'Institutional workspace'}</div><h1>{ar ? 'فريقك والفرص التي حفظتها' : 'Your team and saved opportunities'}</h1></header>
      <WorkspaceClient ar={ar} districts={districts} />
      <div className="mores"><More id="w-plans" title={ar ? 'الاشتراكات (فرضيات تسعير قيد الاختبار)' : 'Plans (pricing hypotheses, not yet validated)'}>
        <div className="grid4">{plans.map(([n, p, d]) => <div key={n} className="kpi" style={{ background: 'var(--fill)', borderRadius: 12, padding: 14 }}><div className="l">{n}</div><div className="v" style={{ fontSize: 20 }}>{p}</div><div className="note">{d}</div></div>)}</div>
      </More></div>
    </>
  );
}
