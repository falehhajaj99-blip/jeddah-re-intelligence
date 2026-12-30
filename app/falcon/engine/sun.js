/** Where the sun and the moon stand over Jeddah at a moment: [height, compass direction] in degrees. Short forms of the usual almanac formulas, good to well under a degree. */
const D = Math.PI / 180, LAT = 21.55 * D, LNG = 39.17;
function seen(ra, dec, days) {
  const h = ((280.46062 + 360.98564737 * days + LNG) % 360) * D - ra, el = Math.asin(Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(h));
  return [el / D, (Math.atan2(-Math.cos(dec) * Math.sin(h), Math.sin(dec) * Math.cos(LAT) - Math.cos(dec) * Math.sin(LAT) * Math.cos(h)) / D + 360) % 360];
}
const place = (lon, lat, days) => { const e = 23.439 * D, x = Math.cos(lat) * Math.cos(lon), y = Math.cos(e) * Math.cos(lat) * Math.sin(lon) - Math.sin(e) * Math.sin(lat), z = Math.sin(e) * Math.cos(lat) * Math.sin(lon) + Math.cos(e) * Math.sin(lat); return seen(Math.atan2(y, x), Math.asin(z), days); };
export function heavens(ms = Date.now()) {
  const d = ms / 86400000 - 10957.5, g = (357.529 + 0.98560028 * d) * D, sun = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D;
  const L = 218.316 + 13.176396 * d, m = (134.963 + 13.064993 * d) * D, f = (93.272 + 13.22935 * d) * D, e = (L - (280.459 + 0.98564736 * d)) * D;
  const moon = (L + 6.289 * Math.sin(m) + 1.274 * Math.sin(2 * e - m) + 0.658 * Math.sin(2 * e) - 0.186 * Math.sin(g)) * D, up = 5.128 * Math.sin(f) * D;
  return { sun: place(sun, 0, d), moon: place(moon, up, d), full: (1 - Math.cos(moon - sun) * Math.cos(up)) / 2 };
}
