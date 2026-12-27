import assert from 'node:assert/strict';
import { areaBand, dealClasses, dealsFrom, metres, nearbyAds, NEAR_ADS } from './nearby';

const at: [number, number] = [39.11, 21.6];
const ad = (id: string, x: object = {}) => ({ id, ptype: 'land', kind: 'sale', status: 'open', price_sar: 1_000_000, area_m2: 500, lng: 39.11, lat: 21.6, gp: 's' as const, ...x });

assert.ok(Math.abs(metres(at, [39.11, 21.61]) - 1107) < 2);
// frontage is compared with frontage only, and the nearest comes first
assert.deepEqual(nearbyAds([ad('far', { lat: 21.62 }), ad('in', { gp: 'i' }), ad('nopin', { gp: null }), ad('near', { lat: 21.601 })], at, 's').same.map((x) => x.id), ['near', 'far']);
// the figure is the ad's own price over its own area
assert.equal(nearbyAds([ad('a')], at, 's').same[0].ppm, 2000);
// closed ads, rent or investment, flats, doubtful figures and ads beyond 5 km are left out
assert.equal(nearbyAds([ad('a', { status: 'closed' }), ad('b', { kind: 'investment' }), ad('c', { ptype: 'apartment' }), ad('d', { area_bad: true }), ad('e', { price_bad: true }), ad('f', { price_sar: null }), ad('g', { lat: 21.7 })], at, 's').same.length, 0);
assert.equal(nearbyAds(Array.from({ length: 9 }, (_, i) => ad(String(i), { area_m2: 500 + i })), at, 's').same.length, NEAR_ADS);
assert.equal(nearbyAds([ad('a'), ad('twin', { lat: 21.6001 })], at, 's').same.length, 1);
// a plot on a named road is listed with that road's ads; other named roads come apart, unnamed wide streets not at all
const rd = (o: { id: string }) => ({ k: 'King', k2: 'King', o: 'Other' } as Record<string, string>)[o.id] ?? null;
const mix = ['k', 'o', 'w'].map((id) => ad(id, { gp: 'm' })).concat([ad('k2', { gp: 'm', lat: 21.67 }), ad('in', { gp: 'i' }), ad('back', { gp: 'b' })]);
const got = nearbyAds(mix, at, 'm', 'King', rd);
assert.deepEqual([got.same.map((x) => x.id), got.other.map((x) => x.id)], [['k', 'k2'], ['o']]);
assert.deepEqual(nearbyAds(mix, at, 'm', null, rd).same.map((x) => x.id), ['w']);
assert.deepEqual([dealClasses('m'), dealClasses('c'), dealClasses('i'), dealClasses('b')], [['commercial'], ['commercial'], ['residential'], []]);
assert.deepEqual(areaBand(20000), [10000, 30000]);
assert.equal(dealsFrom('2026-09-30'), '2024-09-30');
console.log('nearby ok');
