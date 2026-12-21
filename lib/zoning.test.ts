// Run with: npx tsx lib/zoning.test.ts
import assert from 'node:assert/strict';
import { plotRules } from './zoning';

// Table 1: main axis 1,500 m² -> 8 floors, FAR 4.8, up to 12 floors
let r = plotRules('th1', 1500, null); assert.equal(r.floors, 8); assert.equal(r.far, 4.8); assert.equal(r.floorsMax, 12); assert.equal(r.gfa, 7200);
r = plotRules('th2', 1500, null); assert.equal(r.floors, 7); assert.equal(r.far, 4.2);
r = plotRules('th1', 6000, null); assert.equal(r.floors, 10); assert.equal(r.far, 6); assert.equal(r.floorsMax, null);
r = plotRules('th1', 500, null); assert.equal(r.floors, 5); assert.equal(r.far, 3); assert.equal(r.floorsMax, 5);
// Table 4: main commercial street
r = plotRules('tr1', 3500, null); assert.equal(r.ok, false);
r = plotRules('tr1', 3500, 40); assert.equal(r.floors, 6); assert.equal(r.far, 3.6); assert.equal(r.floorsMax, 12);
r = plotRules('tr1', 3500, 60); assert.equal(r.floors, 7); assert.equal(r.floorsMax, null);
r = plotRules('tr1', 2500, null); assert.equal(r.floorsMax, 9);
// Small holdings
r = plotRules('sa', 150, null); assert.equal(r.floors, 2); assert.equal(r.coverage, 90); assert.equal(r.far, 1.8);
r = plotRules('sa', 300, null); assert.equal(r.floors, 3); assert.equal(r.far, 2.1); assert.equal(r.gfa, 630);
// Villas, seafront, villa commercial street
r = plotRules('sf', 600, null); assert.equal(r.floors, 2); assert.equal(r.coverage, 75);
r = plotRules('tb', 1000, null); assert.equal(r.far, 0.6); assert.equal(r.gfa, 600);
r = plotRules('tr_sf', 800, null); assert.equal(r.far, 1.2);
r = plotRules('tr_sa', 6000, 55); assert.equal(r.floors, 6); assert.equal(r.floorsMax, 7);
// Neighbour setback for 8 floors is 3 m
assert.ok(plotRules('th1', 1500, null).setbacks.some((s) => s.en.includes('3 m for a building of 8 floors')));
console.log('zoning: all checks passed');
import { streetHints, polygonArea } from './zoning';
// a 30 m × 40 m rectangle in Jeddah ≈ 1,200 m²
{ const lat = 21.55, lng = 39.17, dLat = 40 / 111195, dLng = 30 / (111195 * Math.cos(lat * Math.PI / 180));
  const a = polygonArea([[lng, lat], [lng + dLng, lat], [lng + dLng, lat + dLat], [lng, lat + dLat]]);
  assert.ok(Math.abs(a - 1200) < 2, `area ${a}`); }
assert.deepEqual(streetHints(['طريق الملك عبدالعزيز']).map((h) => h.zone), ['th1']);
assert.deepEqual(streetHints(['شارع التحلية']).map((h) => h.zone), ['th2']);
assert.equal(streetHints(['شارع الأمل']).length, 0);
console.log('streets and area: all checks passed');
