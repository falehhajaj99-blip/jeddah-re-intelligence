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
import { streetHints } from './zoning';
assert.deepEqual(streetHints(['طريق الملك عبدالعزيز']).map((h) => h.zone), ['th1']);
assert.deepEqual(streetHints(['شارع التحلية']).map((h) => h.zone), ['th2']);
assert.equal(streetHints(['شارع الأمل']).length, 0);
console.log('streets: all checks passed');
import { guessZone } from './zoning';
import { axisDistance, offerAxis, plotAxes } from './axes';
// The person's plot on the Corniche (Al Shati): main axis, Table 1, not the apartment zone
const spot = plotAxes(39.11025, 21.60967); assert.equal(spot[0].k, 'cor_t1');
r = plotRules('th1', 20000, 52, 'cor_t1'); assert.deepEqual([r.floors, r.floorsMax, r.coverage, r.far, r.gfa], [10, null, 60, 6, 120000]); assert.ok(r.refs[0].includes('ص 37'));
// 4,780 m² on the same stretch: the table's 3,000 to 5,000 row; 5,000 m² moves to the next row
r = plotRules('th1', 4780, 65, 'cor_t1'); assert.deepEqual([r.floors, r.floorsMax, r.far, r.gfa], [9, null, 5.4, 25812]);
assert.ok(r.notes[0].ar.includes('28,680') && r.notes[0].ar.includes('5.4')); // the Atlas label beside the document's row
r = plotRules('th1', 5000, 65, 'cor_t1'); assert.equal(r.far, 6); assert.ok(!r.notes.some((n) => n.ar.includes('ت ح1 / 10')));
// Table 2/1: other stretches of the North Corniche
assert.equal(offerAxis({ lng: 39.1046, lat: 21.6575, area_m2: 1000 }), 'cor_2f');
r = plotRules('th1', 20000, null, 'cor_2f'); assert.deepEqual([r.floors, r.far, r.gfa], [2, 1.2, 24000]);
r = plotRules('th1', 300, null, 'cor_2f'); assert.deepEqual([r.floors, r.coverage], [2, 60]); // all plot sizes
r = plotRules('th1', 500, null, 'cor_z'); assert.deepEqual([r.floors, r.far, r.floorsMax], [5, 3, 8]);
r = plotRules('th1', 5000, null, 'cor_z'); assert.deepEqual([r.floors, r.far, r.floorsMax], [6, 3.6, 10]);
// Table 2/9: King Abdulaziz Road stops at 7 floors south of Marine Science Sq
r = plotRules('th1', 6000, null, 'ka_7'); assert.deepEqual([r.floors, r.far, r.floorsMax], [7, 4.2, 7]);
r = plotRules('th1', 500, null, 'ka_7'); assert.deepEqual([r.floors, r.far, r.floorsMax], [5, 3, 7]);
assert.equal(plotRules('th1', 900, null, 'cor_gap').ok, false); assert.equal(plotRules('th1', 900, null, 'ka_mid').ok, false);
// the axis counts only with its own zone
assert.equal(plotRules('sa', 900, null, 'cor_t1').floors, 4);
// an ad that says "close to the Corniche" is not on the Corniche
assert.equal(guessZone({ title: 'أرض للبيع', notes: 'قريب من طريق الكورنيش', gx: null }).zone, 'sa');
assert.equal(guessZone({ title: 'أرض للبيع', notes: '', gx: 'cor_t1' }).zone, 'th1');
assert.equal(guessZone({ title: 'أرض للبيع على البحر مباشرة', gx: null }).zone, 'tb');
assert.equal(guessZone({ title: 'أرض للبيع في شارع طريق الكورنيش' }).zone, 'th1'); // no pin: the name is all there is
assert.ok(axisDistance('cor_t1', 39.11025, 21.60967) > 190 && axisDistance('cor_t1', 39.11025, 21.60967) < 240);
assert.equal(plotAxes(39.19, 21.60).some((x) => x.k.startsWith('cor')), false);
assert.equal(offerAxis({ lng: 39.10126, lat: 21.67363, area_m2: 1600 }), null);
assert.equal(offerAxis({ lng: 39.10126, lat: 21.67363, area_m2: 1600, title: 'أرض للبيع في شارع طريق الكورنيش, حي المرجان' }), 'cor_gap');
console.log('axes: all checks passed');

// Local Plan Atlas zones (lib/atlasGrid.ts)
import { atlasReader } from './atlasGrid';
import { atlasCode, atlasZone } from './atlasZones';
const at = atlasReader(), z0 = (lng: number, lat: number) => atlasZone(at(lng, lat, 12));
assert.equal(z0(39.112, 21.656), 'th1'); // on King Abdulaziz Road: the strip's blurred edge is not a local street
assert.equal(at(39.187, 21.4838, 12).area, 25); // historic Al Balad
assert.equal(at(50, 10, 12).area, null); // outside the maps
assert.equal(guessZone({ gx: null, ga: 1 }).zone, 'sf'); assert.equal(guessZone({ gx: null, ga: 8 }).zone, 'other');
assert.equal(guessZone({ gx: null, ga: (4 << 5) | 1 }).zone, 'th1'); assert.equal(guessZone({ gx: null, ga: 1, title: 'أرض تجارية للبيع' }).zone, 'tr_sf');
assert.equal(guessZone({ gx: 'cor_t1', ga: 1 }).zone, 'th1'); assert.equal(guessZone({ gx: null }).zone, 'sa');
assert.equal(atlasCode({ area: 3, strip: 6, near: null }), 6 * 32 + 3);
assert.equal(guessZone({ gx: null, ga: 20, notes: 'منطقة عماير 6 ادوار' }).zone, 'sa'); // subdivided after the Atlas
{ const g = guessZone({ gx: null, ga: 1, notes: 'حي عماير' }); assert.equal(g.zone, 'sf'); assert.equal(g.alt, 'sa'); }
assert.equal(guessZone({ notes: 'حي النهضه منطقة فلل' }).zone, 'sf'); assert.equal(guessZone({ gx: null, ga: 1, notes: 'مقابل مخطط عماير' }).alt, undefined);
console.log('atlas: all checks passed');
