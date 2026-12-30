/** Metres around a fixed point of Jeddah: x east, y up, z south. */
const LAT0 = 21.55, LNG0 = 39.17;
export const WORLD = 40075016.686 * Math.cos(LAT0 * Math.PI / 180);
const mx = (lng) => (lng + 180) / 360, my = (lat) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2;
export const OX = mx(LNG0), OY = my(LAT0);
export const toWorld = (lng, lat) => [(mx(lng) - OX) * WORLD, (my(lat) - OY) * WORLD];
export const toLngLat = (x, z) => [(x / WORLD + OX) * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * (z / WORLD + OY)))) * 180 / Math.PI];
/** size of a map tile in metres, and the world position of its north-west corner */
export const tileSize = (z) => WORLD / 2 ** z;
export const tileX = (x, z) => (x / 2 ** z - OX) * WORLD, tileZ = (y, z) => (y / 2 ** z - OY) * WORLD;
export const tileOf = (x, zz, z) => [Math.floor((x / WORLD + OX) * 2 ** z), Math.floor((zz / WORLD + OY) * 2 ** z)];
export const hash = (a, b = 0, c = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return v - Math.floor(v); };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const mix = (a, b, t) => a + (b - a) * t;
/** the same smoothing at any frame rate */
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
