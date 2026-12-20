// Decorative background: drifting colour fields, a 3D perspective grid that slowly moves toward the viewer,
// and a small isometric "data city" of 3D bars that breathe. CSS only, no JS; motion stops for reduced-motion users.
const TOWERS = [
  [0, 0, 62], [1, 0, 96], [2, 0, 48], [3, 0, 130], [0, 1, 80], [1, 1, 150], [2, 1, 70], [3, 1, 104],
  [0, 2, 40], [1, 2, 88], [2, 2, 120], [3, 2, 56], [0, 3, 30], [1, 3, 64], [2, 3, 92], [3, 3, 44],
];
export default function BgFx() {
  return (
    <div className="bgfx" aria-hidden="true">
      <div className="blob b1" /><div className="blob b2" /><div className="blob b3" />
      <div className="floor"><div className="plane" /></div>
      <div className="city">
        <div className="iso">
          {TOWERS.map(([x, y, h], i) => (
            <div key={i} className="tower" style={{ ['--x' as string]: x, ['--y' as string]: y, ['--h' as string]: `${h}px`, ['--d' as string]: `${(i % 7) * 0.9}s` }}>
              <i className="top" /><i className="fa" /><i className="fb" />
            </div>
          ))}
        </div>
      </div>
      <div className="grain" />
    </div>
  );
}
