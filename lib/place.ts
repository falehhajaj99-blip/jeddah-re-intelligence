/** Reading a place the way people have it at hand: a Google Maps link, coordinates, or a Saudi National Address. */
export type LatLng = { lat: number; lng: number };
export type District = { id: number; ar: string; en: string };
export type Place = LatLng & { label: string; district: District | null };
export type PlaceError = 'unreadable' | 'link_no_point' | 'outside' | 'not_found' | 'spl_key' | 'spl_badkey' | 'spl_limit' | 'spl_down' | 'busy';
export type PlaceAnswer = { places: Place[] } | { error: PlaceError };

export const latin = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').replace(/،/g, ',');

const point = (a: string, b: string): LatLng | null => {
  const lat = Number(a), lng = Number(b);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
};
const N = '(-?\\d{1,3}(?:\\.\\d+)?)';
const PAIR = new RegExp(`^\\(?\\s*${N}\\s*[,;\\s]\\s*\\+?${N}\\s*\\)?$`);
const DMS = /(\d{1,2})°\s*(\d{1,2})['′]\s*([\d.]+)["″]\s*N[\s,+]*(\d{1,3})°\s*(\d{1,2})['′]\s*([\d.]+)["″]\s*E/i;

/** "21.5433, 39.1728", as copied from Google Maps, or 21°32'35.9"N 39°10'22.1"E */
export function parseCoords(s: string): LatLng | null {
  const t = latin(s).trim(), m = t.match(PAIR);
  if (m && /\./.test(m[1]) && /\./.test(m[2])) return point(m[1], m[2]);
  const d = t.match(DMS);
  return d ? { lat: +d[1] + +d[2] / 60 + +d[3] / 3600, lng: +d[4] + +d[5] / 60 + +d[6] / 3600 } : null;
}

const MAPS = /^(?:maps\.app\.goo\.gl|goo\.gl|(?:www\.|maps\.)?google\.(?:com|com\.sa|sa))$/;
/** Only Google's own map addresses are ever opened by the server. */
export function mapsUrl(s: string): URL | null {
  const raw = s.match(/(?:https?:\/\/)?(?:maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.|maps\.)?google\.(?:com\.sa|com|sa))\/?\S*/i)?.[0];
  if (!raw) return null;
  try {
    const u = new URL(/^https?:/i.test(raw) ? raw : `https://${raw}`); u.protocol = 'https:';
    if (!MAPS.test(u.hostname) || u.port || u.username || u.password) return null;
    if (u.hostname === 'goo.gl' && !u.pathname.startsWith('/maps')) return null;
    return u;
  } catch { return null; }
}
export const isShort = (u: URL) => u.hostname.endsWith('goo.gl');

/** The pinned point in a full Google Maps link. The "@lat,lng" part is only the middle of the screen, so it is not used. */
export function pointInUrl(u: URL): LatLng | null {
  let href = u.href; try { href = decodeURIComponent(u.href); } catch { /* keep it as it is */ }
  const pins = [...href.matchAll(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/g)].pop(); // the last one is the place itself
  if (pins) return point(pins[1], pins[2]);
  for (const k of ['q', 'query', 'll', 'destination', 'daddr']) {
    const v = u.searchParams.get(k)?.replace(/^loc:/, ''), p = v ? parseCoords(v) : null; if (p) return p;
  }
  const seg = href.match(/\/maps\/(?:search|place)\/([^/@?]+)/)?.[1];
  return seg ? parseCoords(seg.replace(/\+/g, ' ')) : null;
}

/** A short national address: four letters and four digits, e.g. RAAA2919 */
export const shortAddress = (s: string) => latin(s).trim().toUpperCase().replace(/[\s-]+/g, '').match(/^[A-Z]{4}\d{4}$/)?.[0] ?? null;

/** The short national address Google puts first in the name of a shared address, e.g. ?q=RAAA2919، 2919 … */
export const shortInUrl = (u: URL) => {
  let seg = u.pathname.match(/\/maps\/(?:search|place)\/([^/@]+)/)?.[1] ?? ''; try { seg = decodeURIComponent(seg); } catch { /* keep it */ }
  return (u.searchParams.get('q') ?? seg).trim().match(/^[A-Z]{4}\d{4}(?!\d)/)?.[0] ?? null;
};

/** Anything that names a spot by itself, so a general search box can recognise it. */
export const looksLikePlace = (s: string) => !!(parseCoords(s) || mapsUrl(s) || shortAddress(s));

export const inJeddah = (p: LatLng) => p.lat > 20.9 && p.lat < 22.4 && p.lng > 38.7 && p.lng < 39.9;

/** metres between two points close to each other */
export function metres(a: LatLng, b: LatLng) {
  const k = Math.PI / 180, x = (b.lng - a.lng) * k * Math.cos(((a.lat + b.lat) / 2) * k), y = (b.lat - a.lat) * k;
  return Math.hypot(x, y) * 6371008.8;
}

type Geo = { type: string; coordinates: unknown };
export function inside(p: LatLng, g: Geo): boolean {
  const polys = (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) as number[][][][];
  const ring = (r: number[][]) => {
    let hit = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j];
      if (yi > p.lat !== yj > p.lat && p.lng < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  return polys.some((rs) => ring(rs[0]) && !rs.slice(1).some(ring));
}

/* ---- SPL National Address answers (documented at api.address.gov.sa) ---- */
export type SplRow = {
  BuildingNumber?: string | null; Street?: string | null; District?: string | null; City?: string | null; PostCode?: string | null; AdditionalNumber?: string | null;
  ObjLatLng?: string | null; Latitude?: string | null; Longitude?: string | null;
};
/** ObjLatLng is "id longitude latitude …": longitude comes first. */
export function splPoint(r: SplRow): LatLng | null {
  if (r.Latitude && r.Longitude) return point(r.Latitude, r.Longitude);
  const [, lng, lat] = (r.ObjLatLng ?? '').trim().split(/\s+/);
  return lat && lng ? point(lat, lng) : null;
}
export const splLabel = (r: SplRow) => [[r.BuildingNumber, r.Street].filter(Boolean).join(' '), r.District, r.City, [r.PostCode, r.AdditionalNumber].filter(Boolean).join('-')].map((x) => x?.trim()).filter(Boolean).join('، ');
