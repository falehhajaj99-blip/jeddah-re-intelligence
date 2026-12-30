import assert from 'node:assert/strict';
import { SO_FAR, BEFORE, BUSIEST, minus, average } from './quarterSoFar';
// homes are what is left after commercial
const homes = minus(SO_FAR.all, SO_FAR.commercial);
assert.equal(homes.deals, 3217);
assert.equal(average(homes), 2812);
assert.equal(average(SO_FAR.commercial), 3541);
// the quarter before is averaged the same way
assert.equal(average(BEFORE.residential), 2137);
assert.equal(average(BEFORE.commercial), 1980);
// the busiest districts cannot add up to more than the city
assert.ok(BUSIEST.reduce((s, d) => s + d.now.deals, 0) < SO_FAR.all.deals);
console.log('quarterSoFar ok');
