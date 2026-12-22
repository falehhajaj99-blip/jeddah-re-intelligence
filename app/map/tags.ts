/** Price tags for the offers map: a coloured label whose tip stands on the ad's own spot.
 *  Drawn on a canvas, because the map's own text engine does not join Arabic letters. */
export type TagLook = { text: string; bg: string; fg: string; n?: number; sel?: boolean };

const FONT = `'IBM Plex Sans Arabic','IBM Plex Sans',system-ui,sans-serif`;
const PR = 2; // drawn at double density so it stays sharp
const H = 24, TIP = 6, PAD = 8, M = 7; // tag height, tip height, side padding, margin for shadow and count

export function drawTag({ text, bg, fg, n = 1, sel = false }: TagLook, ar: boolean): ImageData {
  const c = document.createElement('canvas');
  let x = c.getContext('2d')!;
  const font = `600 13px ${FONT}`;
  x.font = font;
  const w = Math.max(30, Math.ceil(x.measureText(text).width) + PAD * 2);
  c.width = (w + M * 2) * PR; c.height = (H + TIP + M + 2) * PR;
  x = c.getContext('2d')!; x.scale(PR, PR);
  const l = M, t = M, r = M + w, b = M + H, m = M + w / 2, q = 6;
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
  if (n > 1) { // several ads on the very same spot
    const s = n > 99 ? '99+' : String(n);
    x.font = `600 10px ${FONT}`;
    const bw = Math.max(15, x.measureText(s).width + 7);
    x.beginPath(); x.roundRect(Math.min(r - 6, c.width / PR - bw - .5), 0.5, bw, 14.5, 7.25);
    x.fillStyle = '#0B140F'; x.fill(); x.lineWidth = 1; x.strokeStyle = '#FFFFFF'; x.stroke();
    x.fillStyle = '#FFFFFF'; x.direction = 'ltr'; x.fillText(s, Math.min(r - 6, c.width / PR - bw - .5) + bw / 2, 8.25);
  }
  return x.getImageData(0, 0, c.width, c.height);
}
export const TAG_RATIO = PR;
/** Pixels between the image's bottom edge and the tip, so the tip stands exactly on the spot. */
export const TAG_TIP_GAP = 2;

/** The lowest zoom at which each spot shows its tag without crowding the ones already there (the map hides any rest that touch).
 *  Earlier items win, so pass them in order of importance. */
export function tagZooms(pts: { lng: number; lat: number }[], zooms: number[], wide: (z: number) => number, tall = 36): number[] {
  const out = pts.map(() => zooms[zooms.length - 1] + 1);
  const mx = pts.map((p) => (p.lng + 180) / 360);
  const my = pts.map((p) => { const s = Math.sin((p.lat * Math.PI) / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); });
  for (const z of zooms) {
    const px = 512 * 2 ** z, W = wide(z);
    const cells = new Map<string, number[]>();
    const put = (i: number) => { const k = `${Math.floor((mx[i] * px) / W)},${Math.floor((my[i] * px) / tall)}`; const a = cells.get(k); if (a) a.push(i); else cells.set(k, [i]); };
    pts.forEach((_, i) => { if (out[i] < z) put(i); });
    pts.forEach((_, i) => {
      if (out[i] <= z) return;
      const cx = Math.floor((mx[i] * px) / W), cy = Math.floor((my[i] * px) / tall);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of cells.get(`${cx + a},${cy + b}`) ?? [])
        if (Math.abs(mx[i] - mx[j]) * px < W && Math.abs(my[i] - my[j]) * px < tall) return;
      out[i] = z; put(i);
    });
  }
  return out;
}
