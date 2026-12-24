'use client';
import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import More from '@/components/More';
import { sb } from '@/lib/supabaseClient';

type Item = { id: string; kind: string; title: string; stage: string; created_at: string };
type Member = { user_id: string; role: string };
type Log = { id: number; action: string; at: string };
const STAGES = ['watchlist', 'screening', 'feasibility', 'committee', 'closed'];

export default function WorkspaceClient({ ar, districts }: { ar: boolean; districts: { id: number; label: string }[] }) {
  const T = (a: string, e: string) => (ar ? a : e);
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState(''); const [sent, setSent] = useState(false); const [err, setErr] = useState('');
  const [org, setOrg] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]); const [members, setMembers] = useState<Member[]>([]); const [log, setLog] = useState<Log[]>([]);
  const [pick, setPick] = useState(String(districts[0]?.id ?? ''));

  useEffect(() => {
    sb().auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb().auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  async function load(o: string) {
    const [i, m, l] = await Promise.all([
      sb().from('saved_items').select('id,kind,title,stage,created_at').eq('org_id', o).order('created_at', { ascending: false }),
      sb().from('members').select('user_id,role').eq('org_id', o),
      sb().from('activity_log').select('id,action,at').eq('org_id', o).order('at', { ascending: false }).limit(20),
    ]);
    setItems(i.data ?? []); setMembers(m.data ?? []); setLog(l.data ?? []);
  }
  useEffect(() => {
    if (!session) return;
    sb().rpc('ensure_workspace').then(({ data, error }) => { if (error) setErr(error.message); else { setOrg(data as string); load(data as string); } });
  }, [session]);

  async function signIn(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    const { error } = await sb().auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.href } });
    if (error) setErr(error.message); else setSent(true);
  }
  async function add() {
    if (!org) return; const d = districts.find((x) => String(x.id) === pick); if (!d) return;
    const { error } = await sb().from('saved_items').insert({ org_id: org, kind: 'district', title: d.label, payload: { district_id: d.id } });
    if (error) return setErr(error.message);
    await sb().from('activity_log').insert({ org_id: org, action: `Saved district ${d.label}`, user_id: session!.user.id });
    load(org);
  }
  async function move(it: Item, stage: string) {
    if (!org) return;
    await sb().from('saved_items').update({ stage, updated_at: new Date().toISOString() }).eq('id', it.id);
    await sb().from('activity_log').insert({ org_id: org, action: `Moved ${it.title} to ${stage}`, user_id: session!.user.id });
    load(org);
  }

  if (!session) return (
    <form className="card" onSubmit={signIn} style={{ maxWidth: 460 }}>
      <h2>{T('تسجيل الدخول', 'Sign in')}</h2>
      <p className="note">{T('نرسل لك رابط دخول على بريدك. أول دخول ينشئ مساحة عمل لمؤسستك وتكون أنت المدير.', 'We email you a sign-in link. Your first sign-in creates an organisation workspace with you as admin.')}</p>
      <label className="f">{T('البريد الإلكتروني', 'Work email')}<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <button className="btn" type="submit">{T('أرسل رابط الدخول', 'Send sign-in link')}</button>
      {sent && <p className="note" role="status">{T('تحقق من بريدك.', 'Check your inbox.')}</p>}
      {err && <p className="note neg" role="alert">{err}</p>}
    </form>
  );

  return (
    <>
      <div className="row">
        <section className="card" style={{ flex: '999 1 520px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}><h2>{T('الفرص المحفوظة', 'Saved opportunities')}</h2>
            <div style={{ display: 'flex', gap: 8 }}><select value={pick} onChange={(e) => setPick(e.target.value)} aria-label={T('الحي', 'District')}>{districts.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select><button className="btn" onClick={add}>{T('حفظ الحي', 'Save district')}</button></div></div>
          {items.length === 0 ? <p className="note">{T('لا توجد عناصر محفوظة بعد.', 'Nothing saved yet.')}</p> : (
            <table className="t"><thead><tr><th>{T('العنصر', 'Item')}</th><th>{T('المرحلة', 'Stage')}</th><th>{T('أضيف', 'Added')}</th></tr></thead>
              <tbody>{items.map((it) => <tr key={it.id}><td>{it.title}</td><td><select value={it.stage} onChange={(e) => move(it, e.target.value)} aria-label={T('المرحلة', 'Stage')}>{STAGES.map((s) => <option key={s}>{s}</option>)}</select></td><td>{it.created_at.slice(0, 10)}</td></tr>)}</tbody></table>
          )}
        </section>
        <aside className="card" style={{ flex: '1 1 280px' }}>
          <h2>{T('الفريق', 'Team')}</h2>
          {members.map((m) => <div key={m.user_id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>{m.user_id === session.user.id ? session.user.email : m.user_id.slice(0, 8)}</span><span className="pill">{m.role}</span></div>)}
          <p className="note">{T('بيانات كل مؤسسة معزولة عن غيرها بسياسات أمان على مستوى الصفوف.', 'Each organisation’s data is isolated from every other client by row-level security.')}</p>
          <button className="btn ghost" onClick={() => sb().auth.signOut()}>{T('تسجيل الخروج', 'Sign out')}</button>
        </aside>
      </div>
      <div className="mores"><More id="w-log" title={T('سجل النشاط', 'Activity log')} hint={log.length || ''}>
        {log.map((l) => <div key={l.id} style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 10, fontSize: 13 }}><span className="note">{l.at.slice(0, 16).replace('T', ' ')}</span><span>{l.action}</span></div>)}
      </More></div>
      {err && <p className="note neg" role="alert">{err}</p>}
    </>
  );
}
