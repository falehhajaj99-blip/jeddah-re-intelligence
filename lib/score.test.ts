import assert from 'node:assert/strict';
import { THREE_WEIGHTS, START_WEIGHTS, factorsUsed, scoreOf } from './score';
const d = { p_mom: 80, p_liq: 100, p_act: 60, p_inc: 20, p_loc: 40 };
assert.equal(scoreOf(d, START_WEIGHTS), 60);
assert.equal(scoreOf(d, THREE_WEIGHTS), 80);
assert.equal(scoreOf({ ...d, p_inc: null }, START_WEIGHTS), 66); // (80+100+60+40+50)/5: a missing yield counts as 50, it does not help
assert.equal(scoreOf({ p_mom: 10, p_liq: 20, p_act: 30, p_inc: null, p_loc: 20 }, START_WEIGHTS), 20); // and does not lift a weak district
assert.equal(factorsUsed({ ...d, p_inc: null }, START_WEIGHTS), 4);
assert.equal(factorsUsed(d, THREE_WEIGHTS), 3);
assert.equal(scoreOf(d, { m: 0, l: 0, a: 0, i: 0, g: 0 }), 0);
console.log('score ok');
