import assert from 'node:assert/strict';
import { offerAxis } from './axes';
import { buildLand, compareWith, startPrice, type Pos } from './landPrices';
import { positionOf, seaDistance } from './position';

const pin = (x: object) => ({ ptype: 'land', title: 'أرض للبيع', lng: 39.13, lat: 21.6, loc_kind: 'pin', area_m2: 600, street_w: 20, ...x });
// the 5,492 m² plot on the Corniche in Al Shati, and the user's own spot
assert.equal(positionOf(pin({ lng: 39.10822, lat: 21.58932, area_m2: 5492 })), 's');
// 3,648 m² plot 63 m from the road's middle faces it; a 2,607 m² plot 94 m away, "behind the Corniche", does not
assert.equal(positionOf(pin({ lng: 39.1075, lat: 21.625, area_m2: 3648 })), 's');
assert.equal(positionOf(pin({ lng: 39.11096, lat: 21.57425, area_m2: 2607 })), 'b');
// a storm channel mapped as sea water is not the seafront (Al Falah, 4 km inland)
assert.equal(positionOf(pin({ lng: 39.17498, lat: 21.77587 })), 'i');
assert.equal(positionOf(pin({})), 'i');
assert.equal(positionOf(pin({ street_w: 52 })), 'm');
assert.equal(positionOf(pin({ street_w: 36 })), 'i');
assert.equal(positionOf(pin({ street_w: null, feat: { w: 60 } })), 'm');
assert.equal(positionOf(pin({ land_use: 'تجاري' })), 'c');
assert.equal(positionOf(pin({ loc_kind: 'district' })), null);
assert.equal(positionOf(pin({ ptype: 'apartment', street_w: 60 })), null);
assert.equal(seaDistance(39.13, 21.6), Infinity);
assert.equal(offerAxis(pin({})), null);

assert.deepEqual(compareWith({ ptype: 'land', gp: 'b', district_id: 1 }, 6870, null), { kind: 'front', med: null });

const o = (gp: Pos | null, ppm: number, x: object = {}) => ({ ptype: 'land', kind: 'sale', status: 'open', price_sar: ppm * 1000, area_m2: 1000, district_id: 1, map_district_id: 1, gp, ...x });
const inland = [7000, 7500, 7600, 7700, 8000].map((v) => o('i', v));
const deals = [1, 2, 3].map((id) => ({ district_id: id, band: 'land' as const, n: id === 3 ? 3 : 68, p25: 5000, med: 6400, p75: 7200, area: 600, n_prev: 60, med_prev: 6000 }));
const x = buildLand([...inland, o('s', 19000), o('s', 22800), o('s', 99999, { status: 'closed' }), o('s', 99999, { area_bad: true }), o(null, 50000), ...inland.map((v) => ({ ...v, map_district_id: 2 })), o('s', 1, { ptype: 'apartment', map_district_id: 2 })], deals);
assert.deepEqual([x.d[1].i?.med, x.d[1].s?.n, x.d[1].s?.lo, x.d[1].s?.hi, x.d[1].s?.med], [7600, 2, 19000, 22800, null]);
assert.equal(x.d[2].sea, true); assert.equal(x.d[2].s, undefined);
assert.deepEqual(x.d[1].s?.ads?.map((a) => a.ppm), [22800, 19000], 'a frontage figure lists its ads');
assert.equal(startPrice(x, 1), 6400); assert.equal(startPrice(x, 3), null);
assert.equal(JSON.stringify(Object.keys(x)), '["d"]', 'no ratios, no estimates');
assert.deepEqual(compareWith(o('s', 1), 6870, x), { kind: 'front', med: null });
assert.deepEqual(compareWith(o('i', 1), 6870, x), { kind: 'land', med: 6400 });
assert.deepEqual(compareWith(o('i', 1, { map_district_id: 3 }), 6870, x), { kind: 'all', med: 6870 });
assert.deepEqual(compareWith(o('i', 1, { ptype: 'villa' }), 6870, x), { kind: 'all', med: 6870 });
console.log('landPrices: ok');
