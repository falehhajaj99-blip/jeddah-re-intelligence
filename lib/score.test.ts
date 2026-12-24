import assert from 'node:assert/strict';
import { OLD_WEIGHTS, START_WEIGHTS, factorsUsed, scoreOf } from './score';
const d = { p_mom: 80, p_liq: 100, p_act: 60, p_inc: 20, p_loc: 40 };
assert.equal(scoreOf(d, START_WEIGHTS), 60);
assert.equal(scoreOf(d, OLD_WEIGHTS), 80);
assert.equal(scoreOf({ ...d, p_inc: null }, START_WEIGHTS), 70); // left out, not zero
assert.equal(factorsUsed({ ...d, p_inc: null }, START_WEIGHTS), 4);
assert.equal(factorsUsed(d, OLD_WEIGHTS), 3);
assert.equal(scoreOf(d, { m: 0, l: 0, a: 0, i: 0, g: 0 }), 0);
console.log('score ok');
