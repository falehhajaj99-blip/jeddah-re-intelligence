import assert from 'node:assert/strict';
import { THREE_WEIGHTS, START_WEIGHTS, factorsUsed, rankRanges, scoreOf, WAYS } from './score';
const d = { p_mom: 80, p_liq: 100, p_act: 60, p_inc: 20, p_loc: 40 };
assert.equal(scoreOf(d, START_WEIGHTS), 60);
assert.equal(scoreOf(d, THREE_WEIGHTS), 80);
assert.equal(scoreOf({ ...d, p_inc: null }, START_WEIGHTS), 66); // (80+100+60+40+50)/5: a missing yield counts as 50, it does not help
assert.equal(scoreOf({ p_mom: 10, p_liq: 20, p_act: 30, p_inc: null, p_loc: 20 }, START_WEIGHTS), 20); // and does not lift a weak district
assert.equal(factorsUsed({ ...d, p_inc: null }, START_WEIGHTS), 4);
assert.equal(factorsUsed(d, THREE_WEIGHTS), 3);
assert.equal(scoreOf(d, { m: 0, l: 0, a: 0, i: 0, g: 0 }), 0);
assert.equal(WAYS.length, 11);
const rr = rankRanges([{ id: 1, p_mom: 90, p_liq: 90, p_act: 90, p_inc: 90, p_loc: 90 }, { id: 2, p_mom: 100, p_liq: 0, p_act: 40, p_inc: 40, p_loc: 40 }, { id: 3, p_mom: 0, p_liq: 100, p_act: 41, p_inc: 41, p_loc: 41 }]);
assert.deepEqual(rr.get(1), { lo: 1, hi: 1 }); // first whatever the weights
assert.deepEqual(rr.get(2), { lo: 2, hi: 3 }); // changes place with the weights
console.log('score ok');
