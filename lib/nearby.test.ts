import assert from 'node:assert/strict';
import { areaBand, dealsFrom, metres, nearbyAds, NEAR_ADS } from './nearby';

const at: [number, number] = [39.11, 21.6];
const ad = (id: string, x: object = {}) => ({ id, ptype: 'land', kind: 'sale', status: 'open', price_sar: 1_000_000, area_m2: 500, lng: 39.11, lat: 21.6, gp: 's' as const, ...x });

assert.ok(Math.abs(metres(at, [39.11, 21.61]) - 1107) < 2);
// frontage is compared with frontage only, and the nearest comes first
assert.deepEqual(nearbyAds([ad('far', { lat: 21.62 }), ad('in', { gp: 'i' }), ad('nopin', { gp: null }), ad('near', { lat: 21.601 })], at, 's').map((x) => x.id), ['near', 'far']);
// the figure is the ad's own price over its own area
assert.equal(nearbyAds([ad('a')], at, 's')[0].ppm, 2000);
// closed ads, rent or investment, flats, doubtful figures and ads beyond 5 km are left out
assert.equal(nearbyAds([ad('a', { status: 'closed' }), ad('b', { kind: 'investment' }), ad('c', { ptype: 'apartment' }), ad('d', { area_bad: true }), ad('e', { price_bad: true }), ad('f', { price_sar: null }), ad('g', { lat: 21.7 })], at, 's').length, 0);
assert.equal(nearbyAds(Array.from({ length: 9 }, (_, i) => ad(String(i))), at, 's').length, NEAR_ADS);
assert.deepEqual(areaBand(20000), [10000, 30000]);
assert.equal(dealsFrom('2026-09-30'), '2024-09-30');
console.log('nearby ok');
