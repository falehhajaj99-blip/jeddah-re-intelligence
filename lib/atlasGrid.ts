/** The Atlas zones on the server: a compact grid (about 9 m a cell) of the same data as the map layer. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { readCounts, type AtlasHit } from './atlasZones';

const Z = 14, N = 256;
let raw: { buf: Buffer; at: Map<string, [number, number]>; base: number } | null = null;
function load() {
  if (raw) return raw;
  const buf = readFileSync(join(process.cwd(), 'lib', 'atlas-grid.bin')), h = buf.readUInt32LE(0);
  const idx = JSON.parse(buf.subarray(4, 4 + h).toString()) as [number, number, number, number][];
  return (raw = { buf, at: new Map(idx.map(([x, y, o, l]) => [`${x}/${y}`, [o, l]])), base: 4 + h });
}

/** A reader keeps the opened blocks only while it is in use. */
export function atlasReader() {
  const open = new Map<string, Buffer | null>();
  const cell = (x: number, y: number) => {
    const k = `${x >> 8}/${y >> 8}`; let b = open.get(k);
    if (b === undefined) { const g = load(), e = g.at.get(k); b = e ? inflateSync(g.buf.subarray(g.base + e[0], g.base + e[0] + e[1])) : null; open.set(k, b); }
    return b ? b.readUInt16LE(((y & 255) * N + (x & 255)) * 2) : 0;
  };
  return (lng: number, lat: number, radius: number): AtlasHit => {
    const w = 2 ** Z * N, cx = (lng + 180) / 360 * w, cy = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * w;
    const mpp = 156543.03 * Math.cos(lat * Math.PI / 180) / 2 ** Z, r = Math.max(1.2, radius / mpp), R = r + 20 / mpp;
    const inside = new Map<number, number>(), around = new Map<number, number>();
    for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d > R) continue;
      const c = cell(x, y), m = d <= r ? inside : around; m.set(c, (m.get(c) ?? 0) + 1);
    }
    return readCounts(inside, around);
  };
}
