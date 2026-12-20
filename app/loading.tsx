export default function Loading() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }} aria-busy="true">
      <div className="skel" style={{ height: 22, width: 160 }} />
      <div className="skel" style={{ height: 34, width: '55%' }} />
      <div className="grid4">{[0, 1, 2, 3].map((i) => <div key={i} className="skel" style={{ height: 96 }} />)}</div>
      <div className="skel" style={{ height: 320 }} />
    </div>
  );
}
