/** Reads the Atlas zone of a spot or a plot outline in the browser, from the same tiles the map layer shows. */
import { ATLAS_AREA, ATLAS_STRIP, readCounts, type AtlasHit } from './atlasZones';

export const atlasUrl = () => `${location.origin}/geo/jeddah-atlas.pmtiles?v=1`;
export const atlasTiles = () => `pmtiles://${atlasUrl()}`;

const Z = 16, WORLD = 2 ** Z * 256;
const toPx = (lng: number, lat: number): [number, number] => [(lng + 180) / 360 * WORLD, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * WORLD];
const hex = (c: string) => parseInt(c.slice(1), 16);
const AREA = new Map(Object.entries(ATLAS_AREA).map(([k, z]) => [hex(z.color), Number(k)]));
const STRIP = new Map(Object.entries(ATLAS_STRIP).map(([k, z]) => [hex(z.color) >> 8, Number(k)]));
/** Area colours are exact; a strip keeps the zone under it in the last bits of its blue. */
function decode(r: number, g: number, b: number, a: number) {
  if (!a) return 0;
  const s = STRIP.get((r << 8) | g); if (s) return (s << 5) | (b & 31);
  return AREA.get((r << 16) | (g << 8) | b) ?? 0;
}

let file: Promise<import('pmtiles').PMTiles> | null = null;
const seen = new Map<string, Promise<Uint8ClampedArray | null>>();
function tile(x: number, y: number) {
  const k = `${x}/${y}`; let t = seen.get(k);
  if (!t) {
    t = (async () => {
      const f = await (file ??= import('pmtiles').then(({ PMTiles }) => new PMTiles(atlasUrl())));
      const d = await f.getZxy(Z, x, y); if (!d) return null;
      const img = await createImageBitmap(new Blob([d.data], { type: 'image/png' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0);
      return g.getImageData(0, 0, 256, 256).data;
    })();
    t.catch(() => seen.delete(k)); if (seen.size > 40) seen.clear(); seen.set(k, t);
  }
  return t;
}

const inPoly = (x: number, y: number, p: [number, number][]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

/** The zone at a spot, or of a plot when its outline is given. */
export async function atlasAt(lng: number, lat: number, outline?: [number, number][] | null): Promise<AtlasHit> {
  const mpp = 156543.03 * Math.cos(lat * Math.PI / 180) / 2 ** Z, [cx, cy] = toPx(lng, lat);
  const poly = outline && outline.length > 2 ? outline.map(([a, b]) => toPx(a, b)) : null, r = 10 / mpp, pad = 20 / mpp;
  const xs = poly ? poly.map((p) => p[0]) : [cx - r, cx + r], ys = poly ? poly.map((p) => p[1]) : [cy - r, cy + r];
  const x0 = Math.floor(Math.min(...xs) - pad), x1 = Math.ceil(Math.max(...xs) + pad), y0 = Math.floor(Math.min(...ys) - pad), y1 = Math.ceil(Math.max(...ys) + pad);
  const inside = new Map<number, number>(), around = new Map<number, number>();
  const step = Math.max(1, Math.ceil(Math.sqrt((x1 - x0) * (y1 - y0) / 40000))); // a very large outline is sampled
  const need = new Map<string, Uint8ClampedArray | null>();
  const keys: [number, number][] = []; for (let x = x0 >> 8; x <= x1 >> 8; x++) for (let y = y0 >> 8; y <= y1 >> 8; y++) keys.push([x, y]);
  if (keys.length > 40) return { area: null, strip: null, near: null };
  await Promise.all(keys.map(async ([x, y]) => { need.set(`${x}/${y}`, await tile(x, y)); }));
  for (let y = y0; y <= y1; y += step) for (let x = x0; x <= x1; x += step) {
    const d = need.get(`${x >> 8}/${y >> 8}`), i = ((y & 255) * 256 + (x & 255)) * 4, c = d ? decode(d[i], d[i + 1], d[i + 2], d[i + 3]) : 0;
    const on = poly ? inPoly(x + 0.5, y + 0.5, poly) : Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r;
    const m = on ? inside : around; m.set(c, (m.get(c) ?? 0) + 1);
  }
  return readCounts(inside, around);
}
