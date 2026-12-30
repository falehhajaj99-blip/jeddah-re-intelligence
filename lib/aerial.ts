/** Which imagery tiles fill a 16:9 picture around a point. Everything is in tiles, so the card can be any width. */
export type Aerial = { z: number; x: number; y: number; w: number; h: number };
const WORLD = 40_075_016.7;

/** At least 150 m across; a large plot gets about three times its own side. */
export function aerial(lng: number, lat: number, land: number | null, max = 19): Aerial {
  const across = Math.min(1500, Math.max(150, Math.sqrt(Number(land) || 0) * 3)), la = (lat * Math.PI) / 180;
  const z = Math.min(max, across <= 260 ? 19 : across <= 520 ? 18 : across <= 1040 ? 17 : 16), n = 2 ** z;
  const w = across / ((WORLD * Math.cos(la)) / n);
  return { z, x: ((lng + 180) / 360) * n, y: ((1 - Math.asinh(Math.tan(la)) / Math.PI) / 2) * n, w, h: (w * 9) / 16 };
}

export function tiles(v: Aerial): { x: number; y: number; left: number; top: number; w: number; h: number }[] {
  const x0 = v.x - v.w / 2, y0 = v.y - v.h / 2, out = [];
  for (let y = Math.floor(y0); y < y0 + v.h; y++) for (let x = Math.floor(x0); x < x0 + v.w; x++)
    out.push({ x, y, left: ((x - x0) / v.w) * 100, top: ((y - y0) / v.h) * 100, w: 100 / v.w + 0.15, h: 100 / v.h + 0.25 }); // a hair wider, so no line shows between tiles
  return out;
}
