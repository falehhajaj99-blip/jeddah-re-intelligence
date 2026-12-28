import assert from 'node:assert/strict';
import { figure, groupOf, pointsOf, totalOf } from './score';
// Al Zahra, Oct 2025 - Sep 2026
const z = { price_mom: 0.083, deals_adj: 441, deals_prev_adj: 378, gross_yield: 0.053, apt_n: 200, sea_km: 2.7, road_km: 1, hospital_km: 0.6, mall_km: 1.3 };
assert.deepEqual([figure(z, 'price'), figure(z, 'deals'), figure(z, 'demand'), figure(z, 'rent'), figure(z, 'place')], [8.3, 37, 17, 5.3, 4]);
assert.equal(totalOf(z), 9);
assert.equal(groupOf(9), 'strong');
// the points follow from the rounded figure on the page: 357 deals a year show as 30 a month
assert.equal(pointsOf({ ...z, deals_adj: 357 }, 'deals'), 2);
assert.equal(pointsOf({ ...z, deals_adj: 180 }, 'deals'), 1); // 15 a month
assert.equal(pointsOf({ ...z, deals_adj: 168 }, 'deals'), 0); // 14
// limits
assert.equal(pointsOf({ ...z, price_mom: 0.05 }, 'price'), 2); assert.equal(pointsOf({ ...z, price_mom: 0.049 }, 'price'), 1); assert.equal(pointsOf({ ...z, price_mom: -0.05 }, 'price'), 0);
assert.equal(pointsOf({ ...z, gross_yield: 0.05 }, 'rent'), 1); assert.equal(pointsOf({ ...z, gross_yield: 0.049 }, 'rent'), 0); assert.equal(pointsOf({ ...z, gross_yield: 0.06 }, 'rent'), 2);
// no reliable figure: the middle point, never 0 and never 2
assert.equal(figure({ ...z, apt_n: 40 }, 'rent'), null); assert.equal(pointsOf({ ...z, apt_n: 40 }, 'rent'), 1); assert.equal(pointsOf({ ...z, sea_km: null }, 'place'), 1);
// only some questions: Al Zahra on price and rent = 2 + 1 of 4
assert.equal(totalOf(z, ['price', 'rent']), 3); assert.equal(groupOf(3, 4), 'good');
assert.deepEqual([10, 8, 7, 6, 5, 4, 3, 0].map((p) => groupOf(p)), ['strong', 'strong', 'good', 'good', 'mid', 'mid', 'weak', 'weak']);
console.log('score ok');
