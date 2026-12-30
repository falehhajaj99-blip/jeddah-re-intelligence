import assert from 'node:assert/strict';
import { distance, area, sides, corners, crosses, type LL } from './measure';
const near = (a: number, b: number, tol: number, m: string) => assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} instead of ${b}`);
// published check: Flinders Peak to Buninyong (Geoscience Australia, 54,972.271 m, azimuth 306°52'05.37")
{ const d = distance([144 + 25 / 60 + 29.5244 / 3600, -(37 + 57 / 60 + 3.7203 / 3600)], [143 + 55 / 60 + 35.3839 / 3600, -(37 + 39 / 60 + 10.1561 / 3600)]);
  near(d.m, 54972.271, 0.002, 'Flinders Peak'); near(d.heading, 306.868158, 0.0001, 'heading'); }
// a quarter of the equator, and the whole ellipsoid's area from eight equal pieces
near(distance([0, 0], [90, 0]).m, 10018754.171, 0.01, 'equator');
near(area([[0, 0], [90, 0], [90, 90], [0, 90]]) * 8, 510065621724089, 1e6, 'surface of the earth');
// a 30 × 40 m plot in Jeddah, built with the ellipsoid's own radii
{ const lat = 21.55, lng = 39.17, e2 = 0.00669437999014, s = Math.sin(lat * Math.PI / 180), w = 1 - e2 * s * s;
  const N = 6378137 / Math.sqrt(w), M = N * (1 - e2) / w, dx = 30 / (N * Math.cos(lat * Math.PI / 180)) * 180 / Math.PI, dy = 40 / M * 180 / Math.PI;
  const p: LL[] = [[lng, lat], [lng + dx, lat], [lng + dx, lat + dy], [lng, lat + dy]];
  near(area(p), 1200, 0.02, 'plot area'); near(area([...p].reverse()), 1200, 0.02, 'other direction');
  const sd = sides(p, true); assert.equal(sd.length, 4); [30, 40, 30, 40].forEach((v, i) => near(sd[i], v, 0.001, `side ${i}`));
  assert.equal(sides(p, false).length, 3); near(distance(p[0], p[1]).heading, 90, 0.01, 'east'); near(distance(p[0], p[3]).heading, 0, 0.01, 'north');
  // points along a straight side go, real corners stay
  const mid: LL[] = [p[0], [lng + dx / 2, lat], p[1], p[2], [lng + dx / 3, lat + dy + 0.3 / 111000], p[3]];
  assert.deepEqual(corners(mid), p); assert.deepEqual(corners(p), p);
  const L6: LL[] = [p[0], p[1], [lng + dx, lat + dy / 2], [lng + dx / 2, lat + dy / 2], [lng + dx / 2, lat + dy], p[3]]; assert.equal(corners(L6).length, 6);
  assert.equal(crosses(p), false); assert.equal(crosses([p[0], p[2], p[1], p[3]]), true); }
assert.equal(area([[1, 1], [2, 2]]), 0); assert.equal(distance([1, 1], [1, 1]).m, 0);
console.log('measure: all checks passed');
