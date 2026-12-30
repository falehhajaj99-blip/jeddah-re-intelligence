/** Ground measurements on the WGS84 ellipsoid (the earth model GPS uses). Heights are ignored. */
export type LL = [number, number]; // lng, lat
const A = 6378137, F = 1 / 298.257223563, B = A * (1 - F), E2 = F * (2 - F), EC = Math.sqrt(E2);
const R = Math.PI / 180;

/** Length in metres and heading in degrees from north (Vincenty's inverse formula). */
export function distance(p: LL, q: LL): { m: number; heading: number } {
  if (p[0] === q[0] && p[1] === q[1]) return { m: 0, heading: 0 };
  const L = (q[0] - p[0]) * R, U1 = Math.atan((1 - F) * Math.tan(p[1] * R)), U2 = Math.atan((1 - F) * Math.tan(q[1] * R));
  const s1 = Math.sin(U1), c1 = Math.cos(U1), s2 = Math.sin(U2), c2 = Math.cos(U2);
  let l = L, sS = 0, cS = 0, sg = 0, c2a = 0, cm = 0;
  for (let i = 0; i < 100; i++) {
    const sl = Math.sin(l), cl = Math.cos(l);
    sS = Math.hypot(c2 * sl, c1 * s2 - s1 * c2 * cl); if (!sS) return { m: 0, heading: 0 };
    cS = s1 * s2 + c1 * c2 * cl; sg = Math.atan2(sS, cS);
    const sa = (c1 * c2 * sl) / sS; c2a = 1 - sa * sa; cm = c2a ? cS - (2 * s1 * s2) / c2a : 0;
    const C = (F / 16) * c2a * (4 + F * (4 - 3 * c2a)), l0 = l;
    l = L + (1 - C) * F * sa * (sg + C * sS * (cm + C * cS * (2 * cm * cm - 1)));
    if (Math.abs(l - l0) < 1e-13) break;
  }
  const u2 = (c2a * (A * A - B * B)) / (B * B);
  const a = 1 + (u2 / 16384) * (4096 + u2 * (-768 + u2 * (320 - 175 * u2))), b = (u2 / 1024) * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
  const d = b * sS * (cm + (b / 4) * (cS * (2 * cm * cm - 1) - (b / 6) * cm * (4 * sS * sS - 3) * (4 * cm * cm - 3)));
  const h = Math.atan2(c2 * Math.sin(l), c1 * s2 - s1 * c2 * Math.cos(l)) / R;
  return { m: B * a * (sg - d), heading: (h + 360) % 360 };
}

/** Length of each side; a closed shape also has the side back to the first point. */
export const sides = (pts: LL[], closed: boolean): number[] =>
  pts.slice(1).map((q, i) => distance(pts[i], q).m).concat(closed && pts.length > 2 ? [distance(pts[pts.length - 1], pts[0]).m] : []);

/** Area in m², through an equal-area projection of the ellipsoid. */
export function area(pts: LL[]): number {
  if (pts.length < 3) return 0;
  const Q = (lat: number) => { const s = Math.sin(lat * R), e = EC * s; return (1 - E2) * (s / (1 - e * e) + Math.log((1 + e) / (1 - e)) / (2 * EC)); };
  const q0 = Q(pts[0][1]), xy = pts.map(([lo, la]) => [(lo - pts[0][0]) * R, Q(la) - q0]);
  let s = 0;
  xy.forEach(([x, y], i) => { const [u, v] = xy[(i + 1) % xy.length]; s += x * v - u * y; });
  return (Math.abs(s) * A * A) / 4;
}

/** The real corners of an outline: points that sit within `tol` metres of a straight side are dropped. */
export function corners(pts: LL[], tol = 1): LL[] {
  const p = [...pts];
  while (p.length > 4) {
    const k = 111320 * Math.cos(p[0][1] * R), xy = p.map(([lo, la]) => [(lo - p[0][0]) * k, (la - p[0][1]) * 110574]);
    let at = -1, low = tol;
    xy.forEach(([x, y], i) => {
      const [a, b] = xy[(i + p.length - 1) % p.length], [c, d] = xy[(i + 1) % p.length], l = Math.hypot(c - a, d - b);
      const off = l ? Math.abs((c - a) * (b - y) - (a - x) * (d - b)) / l : 0;
      if (off < low) { low = off; at = i; }
    });
    if (at < 0) break;
    p.splice(at, 1);
  }
  return p;
}

/** True when two sides cross: the area of such a shape means nothing. */
export function crosses(pts: LL[]): boolean {
  const n = pts.length, t = (a: LL, b: LL, c: LL) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = pts[i], b = pts[i + 1], c = pts[j], d = pts[(j + 1) % n];
    if (t(a, b, c) * t(a, b, d) < 0 && t(c, d, a) * t(c, d, b) < 0) return true;
  }
  return false;
}
