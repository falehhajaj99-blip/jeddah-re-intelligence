/** Price tags for the offers map: a coloured label whose tip stands on the ad's own spot.
 *  Drawn on a canvas so it uses the site's own Arabic font. */
export type TagLook = { text: string; bg: string; fg: string; more?: number; sel?: boolean };

const FONT = `'IBM Plex Sans Arabic','IBM Plex Sans',system-ui,sans-serif`;
const PR = 2; // drawn at double density so it stays sharp
const H = 24, TIP = 6, PAD = 8, M = 11; // tag height, tip height, side padding, margin for shadow and count

export function drawTag({ text, bg, fg, more = 0, sel = false }: TagLook, ar: boolean): ImageData {
  const c = document.createElement('canvas');
  let x = c.getContext('2d')!;
  const font = `600 13px ${FONT}`;
  x.font = font;
  const w = Math.max(30, Math.ceil(x.measureText(text).width) + PAD * 2);
  c.width = (w + M * 2) * PR; const T = more > 0 ? 14 : M; // room above for the count, so it never covers the price
  c.height = (H + TIP + T + 2) * PR;
  x = c.getContext('2d')!; x.scale(PR, PR);
  const l = M, t = T, r = M + w, b = T + H, m = M + w / 2, q = 6;
  x.beginPath();
  x.moveTo(l + q, t); x.arcTo(r, t, r, b, q); x.arcTo(r, b, l, b, q);
  x.lineTo(m + 6, b); x.lineTo(m, b + TIP); x.lineTo(m - 6, b);
  x.arcTo(l, b, l, t, q); x.arcTo(l, t, r, t, q); x.closePath();
  x.shadowColor = 'rgba(0,0,0,.38)'; x.shadowBlur = 5 * PR; x.shadowOffsetY = 1.5 * PR;
  x.fillStyle = bg; x.fill();
  x.shadowColor = 'transparent';
  x.lineWidth = sel ? 3 : 1.25; x.lineJoin = 'round';
  x.strokeStyle = sel ? '#0B140F' : fg === '#FFFFFF' ? 'rgba(255,255,255,.9)' : 'rgba(11,20,15,.55)'; x.stroke();
  x.font = font; x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = ar ? 'rtl' : 'ltr';
  x.fillText(text, m, t + H / 2 + 1);
  if (more > 0) { // other ads this tag speaks for: same spot or close by
    const s = `+${more.toLocaleString('en-US')}`;
    x.font = `600 10px ${FONT}`;
    const bw = Math.max(15, x.measureText(s).width + 7);
    x.beginPath(); x.roundRect(r - bw + 1, 1, bw, 15, 7.5);
    x.fillStyle = '#0B140F'; x.fill(); x.lineWidth = 1; x.strokeStyle = '#FFFFFF'; x.stroke();
    x.fillStyle = '#FFFFFF'; x.direction = 'ltr'; x.fillText(s, r - bw + 1 + bw / 2, 9);
  }
  return x.getImageData(0, 0, c.width, c.height);
}
export const TAG_RATIO = PR;
/** Pixels between the image's bottom edge and the tip, so the tip stands exactly on the spot. */
export const TAG_TIP_GAP = 2;

export type TagLevels = {
  /** lowest zoom at which each spot has its own tag */
  mz: number[];
  /** per zoom: the spot whose tag stands for this one (itself when it is shown) */
  owner: Map<number, Int32Array>;
};
/** Decides which spots get a price tag at each zoom so tags never crowd, and which tag speaks for the rest,
 *  so no ad silently disappears. Earlier spots win. `fixed` are places (projects) the tags should also stay clear of. */
export function tagLevels(pts: { lng: number; lat: number }[], zooms: number[], size: (z: number) => [number, number], fixed: { lng: number; lat: number }[] = []): TagLevels {
  const X = (p: { lng: number }) => (p.lng + 180) / 360;
  const Y = (p: { lat: number }) => { const s = Math.sin((p.lat * Math.PI) / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
  const mx = pts.map(X), my = pts.map(Y), fx = fixed.map(X), fy = fixed.map(Y);
  const mz = pts.map(() => zooms[zooms.length - 1] + 1);
  const owner = new Map<number, Int32Array>();
  for (const z of zooms) {
    const px = 512 * 2 ** z, [W, H] = size(z);
    const cells = new Map<string, number[]>();
    const put = (i: number) => { const k = `${Math.floor((mx[i] * px) / W)},${Math.floor((my[i] * px) / H)}`; const a = cells.get(k); if (a) a.push(i); else cells.set(k, [i]); };
    const near = (i: number, r: number, hit: (j: number, dx: number, dy: number) => boolean) => {
      const cx = Math.floor((mx[i] * px) / W), cy = Math.floor((my[i] * px) / H);
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (const j of cells.get(`${cx + a},${cy + b}`) ?? [])
        if (hit(j, Math.abs(mx[i] - mx[j]) * px, Math.abs(my[i] - my[j]) * px)) return true;
      return false;
    };
    pts.forEach((_, i) => { if (mz[i] < z) put(i); });
    pts.forEach((_, i) => {
      if (mz[i] <= z || near(i, 1, (_j, dx, dy) => dx < W && dy < H)) return;
      if (fixed.some((_f, k) => Math.abs(mx[i] - fx[k]) * px < W && Math.abs(my[i] - fy[k]) * px < H)) return;
      mz[i] = z; put(i);
    });
    const own = new Int32Array(pts.length);
    pts.forEach((_, i) => {
      if (mz[i] <= z) { own[i] = i; return; }
      let best = -1, d = Infinity;
      near(i, 2, (j, dx, dy) => { const e = dx * dx + dy * dy; if (e < d) { d = e; best = j; } return false; });
      if (best < 0) { mz[i] = z; put(i); best = i; } // only a project stood in the way: show it anyway
      own[i] = best;
    });
    owner.set(z, own);
  }
  return { mz, owner };
}

/** White two-line tag for a whole area: the average on top, the district name (or how many it covers) below. */
export function drawArea(top: string, sub: string, dot: string | null): ImageData {
  const c = document.createElement('canvas');
  let x = c.getContext('2d')!;
  const f1 = `700 14px ${FONT}`, f2 = `500 11px ${FONT}`, isAr = (s: string) => /[\u0600-\u06FF]/.test(s), D = dot ? 12 : 0;
  x.font = f1; const w1 = x.measureText(top).width + D; x.font = f2; const w2 = sub ? x.measureText(sub).width : 0;
  const w = Math.max(44, Math.ceil(Math.max(w1, w2)) + 18), h = sub ? 38 : 26, m = M + w / 2, b = 6 + h, q = 10;
  c.width = (w + M * 2) * PR; c.height = (b + TIP + 2) * PR;
  x = c.getContext('2d')!; x.scale(PR, PR);
  x.beginPath(); x.roundRect(M, 6, w, h, q); x.moveTo(m + 5, b); x.lineTo(m, b + TIP - 1); x.lineTo(m - 5, b); x.closePath();
  x.shadowColor = 'rgba(0,0,0,.32)'; x.shadowBlur = 5 * PR; x.shadowOffsetY = PR; x.fillStyle = '#FFFFFF'; x.fill(); x.shadowColor = 'transparent';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = f1; x.fillStyle = '#1C1C1E'; x.direction = isAr(top) ? 'rtl' : 'ltr'; x.fillText(top, m + D / 2, 6 + (sub ? 13 : h / 2 + 1));
  if (dot) { x.beginPath(); x.arc(m - w1 / 2 + 4, 6 + (sub ? 12 : h / 2), 3.5, 0, 7); x.fillStyle = dot; x.fill(); }
  if (sub) { x.font = f2; x.fillStyle = '#5B5B60'; x.direction = isAr(sub) ? 'rtl' : 'ltr'; x.fillText(sub, m, 6 + 28); }
  return x.getImageData(0, 0, c.width, c.height);
}
