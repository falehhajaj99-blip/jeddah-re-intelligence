// Run with: npx tsx lib/feasibility.test.ts
import assert from 'node:assert/strict';
import { appraise, DEFAULTS, withScenario, irr } from './feasibility';

const near = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);
const base = appraise(DEFAULTS);
near(base.gdv / 1e6, 115.2, 0.05);            // 10,000 m2 x 2.4 FAR x 80% x SAR 6,000
near(base.landC / 1e6, 27.3, 0.05);           // land plus 5% RETT
near(base.eirr! * 100, 14.9, 0.1);
near(appraise(withScenario(DEFAULTS, 'conservative')).eirr! * 100, -0.9, 0.1);
assert.equal(irr([-100, -100]), null);         // no sign change, no IRR
near(irr([-100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 110])! * 100, 10, 0.01);
console.log('feasibility tests passed');
