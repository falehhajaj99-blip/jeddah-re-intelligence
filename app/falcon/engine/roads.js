import * as THREE from 'three';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { tileSize, tileX, tileZ, tileOf, hash } from './geo.js';
import { withAir } from './sky.js';
import { withSurface } from './pbr.js';
import { createStreets, CELL as WIDE } from './streets.js';
import { createLanes } from './lanes.js';

/** Moving cars, street lamps and palms along the real main roads (OpenStreetMap). The roads are real; what stands or drives on them is decoration. */
export function createRoads({ renderer, scene, U, hi, heightAt, roofAt, known, covers, groups = [], ways, url: roadsUrl, lanesUrl }) {
  const streets = createStreets({ scene, U, hi, url: roadsUrl }), groves = new Map(); // lamps and palms, by cell of the road network
  const tiles = new Map(), MAX = hi ? 340 : 150; let url = null; const got = fetch('https://tiles.openfreemap.org/planet').then((r) => r.json()).then((j) => { url = j.tiles[0]; }); got.catch(() => {});
  const mat = (o, key, fs) => { const m = key === 'car' ? new THREE.MeshPhysicalMaterial(o) : new THREE.MeshStandardMaterial(o); m.onBeforeCompile = (s) => { s.uniforms.uNight = U.uNight; withAir(s, U); if (key === 'palm') withSurface(s, U, 4, 1.1, 1.6); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aL;varying float vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=aL;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vL;uniform float uNight;').replace('#include <emissivemap_fragment>', fs); }; m.customProgramCacheKey = () => key; return m; };
  // a saloon car drawn over ten ribs, each from sill to shoulder to roof: 0 paint, 1 glass, tyres and trim, 2 headlights, 3 tail lights
  const carG = (() => {
    const P = [], N = [], C = [], L = [], white = [1, 1, 1], dark = [0.03, 0.035, 0.04], trim = [0.09, 0.09, 0.095];
    const tri = (v, n, c, l) => { for (const k of [0, 1, 2, 0, 2, 3]) { P.push(...v[k]); N.push(...n[k]); C.push(...c); L.push(l); } };
    const nor = (a, b, c) => { const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; return n.map((v) => v / l); };
    const flat = (v, c, l) => { const n = nor(v[0], v[1], v[2]); tri(v, [n, n, n, n], c, l); };
    // along the car: height of the shoulder, of the top, half width, half width of the top
    const R = [[-2.30, 0.60, 0.62, 0.68, 0.58], [-2.16, 0.72, 0.75, 0.80, 0.70], [-1.5, 0.80, 0.87, 0.88, 0.74], [-0.98, 0.86, 0.94, 0.90, 0.74], [-0.22, 0.90, 1.38, 0.905, 0.63], [0.5, 0.91, 1.45, 0.905, 0.63], [1.12, 0.93, 1.39, 0.90, 0.62], [1.78, 0.95, 1.05, 0.88, 0.70], [2.17, 0.93, 0.98, 0.84, 0.70], [2.30, 0.62, 0.66, 0.76, 0.62]];
    const rib = ([z, b, t, w, r]) => [[w - 0.05, 0.22, z], [w, 0.46, z], [w, b - 0.07, z], [w - 0.035, b, z], [r + 0.035, t - 0.05, z], [r - 0.07, t, z], [0, t + 0.025, z]], G = R.map(rib);
    for (const s of [1, -1]) {
      const at = (i, j) => { const [x, y, z] = G[i][j]; return [x * s, y, z]; }, face = (i, j) => { const n = nor(at(i, j), at(i, j + 1), at(i + 1, j)); return n.map((v) => v * s); };
      for (let j = 0; j < 6; j++) for (let i = 0; i < 9; i++) {
        const mid = (a, b) => { const n = a.map((v, k) => v + b[k]), l = Math.hypot(...n) || 1; return n.map((v) => v / l); }, f = face(i, j), n0 = i ? mid(f, face(i - 1, j)) : f, n1 = i < 8 ? mid(f, face(i + 1, j)) : f;
        const glass = (j === 3 && i > 2 && i < 7) || (j > 3 && (i === 3 || i === 6)), v = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)], n = [n0, n0, n1, n1]; if (s < 0) { v.reverse(); n.reverse(); }
        tri(v, n, glass ? dark : j === 0 ? trim : white, glass || j === 0 ? 1 : 0);
      }
      for (const [i, z, d] of [[0, -2.301, 1], [9, 2.301, -1]]) for (let j = 0; j < 6; j++) { const a = G[i][j], b = G[i][j + 1], v = [[0, a[1], z], [a[0] * s, a[1], z], [b[0] * s, b[1], z], [0, b[1], z]]; if (s * d > 0) v.reverse(); flat(v, j === 0 ? trim : white, j === 0 ? 1 : 0); }
      // the pillar between the two side windows
      { const x = (t) => 0.905 - 0.035 - 0.21 * t + 0.006, v = [[x(0) * s, 0.90, 0.40], [x(0) * s, 0.90, 0.50], [x(1) * s, 1.38, 0.50], [x(1) * s, 1.38, 0.40]]; if (s > 0) v.reverse(); flat(v, trim, 1); }
      for (const z of [-1.40, 1.38]) { // the arch, the tyre, its rim
        const disc = (r, x, c, m, low) => { for (let k = 0; k < m; k++) { const a = k / m * 6.2832, b = (k + 1) / m * 6.2832, p = (t) => [s * x, Math.max(low, 0.33 + Math.sin(t) * r), z + Math.cos(t) * r], v = [[s * x, 0.33, z], p(a), p(b), p(b)]; if (s > 0) v.reverse(); const n = [s, 0, 0]; tri(v, [n, n, n, n], c, 1); } };
        disc(0.41, 0.909, [0.012, 0.012, 0.013], 9, 0.23); disc(0.325, 0.915, dark, 10, 0.005); disc(0.20, 0.921, [0.42, 0.43, 0.44], 7, 0);
        for (let k = 0; k < 6; k++) { const a = -k / 6 * 3.1416, b = -(k + 1) / 6 * 3.1416, p = (t, x) => [s * x, 0.33 + Math.sin(t) * 0.325, z + Math.cos(t) * 0.325]; flat([p(a, 0.70), p(b, 0.70), p(b, 0.915), p(a, 0.915)], dark, 1); }
      }
      const lamp = (x0, x1, y0, y1, z, c, l) => { const v = [[x0 * s, y0, z], [x1 * s, y0, z], [x1 * s, y1, z], [x0 * s, y1, z]]; if ((s > 0) === (z < 0)) v.reverse(); flat(v, c, l); };
      lamp(0.36, 0.66, 0.48, 0.58, -2.306, white, 2); lamp(0.36, 0.72, 0.48, 0.60, 2.306, [0.4, 0.02, 0.01], 3); lamp(0, 0.32, 0.36, 0.54, -2.305, dark, 1);
      { const v = [[0.86 * s, 0.92, -0.72], [1.02 * s, 0.93, -0.70], [1.02 * s, 1.05, -0.70], [0.86 * s, 1.04, -0.72]]; flat(v, white, 0); } // mirror
    }
    const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['aL', L, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g;
  })();
  const carM = mat({ vertexColors: true, roughness: 0.42, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide } /* metal flake under clear lacquer */, 'car', 'if(vL>2.5)totalEmissiveRadiance+=vec3(1.,.03,.01)*(.25+uNight*5.);else if(vL>1.5)totalEmissiveRadiance+=vec3(1.,.9,.7)*uNight*9.;');
  const cars = new THREE.InstancedMesh(carG, carM, MAX); cars.castShadow = true; cars.layers.set(2); cars.frustumCulled = false; cars.count = 0; cars.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(cars);
  const PAINT = [[0.8, 0.8, 0.79], [0.75, 0.75, 0.74], [0.45, 0.46, 0.47], [0.06, 0.06, 0.07], [0.25, 0.26, 0.28], [0.35, 0.05, 0.04], [0.55, 0.47, 0.36], [0.07, 0.12, 0.25]].map((c) => new THREE.Color(...c));
  for (let i = 0; i < MAX; i++) cars.setColorAt(i, PAINT[Math.floor(hash(i, 3) ** 1.5 * PAINT.length)]);
  const merge = (list) => { const P = [], N = [], C = [], L = []; for (const [g0, c, l] of list) { const g = g0.index ? g0.toNonIndexed() : g0, a = g.attributes.position; P.push(...a.array); N.push(...g.attributes.normal.array); for (let i = 0; i < a.count; i++) { C.push(...c); L.push(l); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(L, 1)); return g; };
  const grey = [0.30, 0.30, 0.29];
  const lampG = merge([[new THREE.CylinderGeometry(0.07, 0.12, 10, 5).translate(0, 5, 0), grey, 0], [new THREE.BoxGeometry(2.4, 0.09, 0.1).translate(1.1, 10, 0), grey, 0], [new THREE.BoxGeometry(0.9, 0.12, 0.34).translate(2.3, 9.94, 0), [1, 0.9, 0.7], 1]]);
  const lampM = mat({ vertexColors: true, roughness: 0.6, metalness: 0.4 }, 'lamp', 'totalEmissiveRadiance+=step(.5,vL)*vec3(1.,.68,.34)*uNight*16.;');
  const palm = (far) => { // trunk and arching fronds; from afar fewer, wider and simpler ones
    const n = far ? 8 : 15, S = far ? 2 : 4, wide = far ? 0.72 : 0.42, l = [[new THREE.CylinderGeometry(0.16, 0.24, 7, far ? 3 : 6, 1, far).translate(0, 3.5, 0), [0.20, 0.145, 0.095], 0], [new THREE.SphereGeometry(0.42, far ? 3 : 6, far ? 2 : 5).translate(0, 7, 0), [0.17, 0.12, 0.06], 0]];
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 * 2.0 + (i % 3) * 0.2, el = i < n / 3 ? 1.0 : i < n / 1.5 ? 0.55 : 0.1, P = []; const at = (t, w) => { const r = 3.1 * (Math.cos(el) * t), y = 7.1 + 3.1 * (Math.sin(el) * t - 0.62 * t * t); return [r * Math.cos(a) - w * Math.sin(a), y - Math.abs(w) * 0.55, r * Math.sin(a) + w * Math.cos(a)]; };
      for (let j = 0; j < S; j++) { const t0 = j / S, t1 = (j + 1) / S, w0 = wide * Math.sin(Math.PI * Math.min(1, t0 + 0.18)), w1 = j === S - 1 ? 0.02 : wide * Math.sin(Math.PI * Math.min(1, t1 + 0.18)); for (const s of [1, -1]) P.push(...at(t0, 0), ...at(t1, 0), ...at(t1, s * w1), ...at(t0, 0), ...at(t1, s * w1), ...at(t0, s * w0)); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); l.push([g, i < n / 1.5 ? [0.075, 0.115, 0.035] : [0.13, 0.125, 0.05], 0]); }
    return merge(l);
  }, palmG = palm(false), palmFarG = palm(true), CELL = 150, NEAR = hi ? 260 : 170;
  const palmM = mat({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }, 'palm', '');
  const poolG = new THREE.PlaneGeometry(36, 36).rotateX(-Math.PI / 2);
  const poolM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: U.uNight }, vertexShader: 'varying vec2 q;varying float d;void main(){q=uv*2.-1.;vec4 p=viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);d=-p.z;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 q;varying float d;uniform float uNight;void main(){float r=dot(q,q);gl_FragColor=vec4(vec3(1.,.70,.40)*exp(-r*5.5)*(1.-r)*step(r,1.)*uNight*.15*exp(-d*.0006),1.);}' });

  const lanes = createLanes({ renderer, scene, U, hi, url: lanesUrl, roofAt, known, covers, kit: { carG, carM, lampG, lampM, poolG, poolM, PAINT } });

  // the light each lamp throws, seen in the dusty air
  const coneG = new THREE.CylinderGeometry(0.22, 4.6, 9.7, 14, 1, true).translate(2.3, 5.05, 0);
  const coneM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uNight: U.uNight }, vertexShader: 'varying vec3 n,w;varying float h;void main(){h=position.y/9.9;vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);w=p.xyz;n=normalize(mat3(instanceMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}', fragmentShader: 'varying vec3 n,w;varying float h;uniform float uNight;void main(){vec3 v=normalize(cameraPosition-w);float e=abs(dot(normalize(n),v)),d=length(cameraPosition-w);gl_FragColor=vec4(vec3(1.,.66,.33)*e*e*(.10+.9*pow(clamp(h,0.,1.),3.))*uNight*.085*smoothstep(700.,250.,d),1.);}' });

  /** the names of streets, from the open map's tiles */
  async function load(k, X, Y) {
    const t = {}; tiles.set(k, t);
    try {
      await got; const b = await (await fetch(url.replace('{z}', 14).replace('{x}', X).replace('{y}', Y))).arrayBuffer(); if (tiles.get(k) !== t) return;
      const l = new VectorTile(new PbfReader(new Uint8Array(b))).layers.transportation_name; if (l) ways?.add(k, l, tileX(X, 14), tileZ(Y, 14), tileSize(14));
    } catch { setTimeout(() => { if (tiles.get(k) === t) tiles.delete(k); }, 8000); }
  }
  /** x, z, direction, height and slope at a distance along a line, a set distance to the right of it */
  function at(l, u, off) { let i = 1, j = l.d.length - 1; while (i < j) { const m = (i + j) >> 1; if (l.d[m] < u) i = m + 1; else j = m; } const a = l.p[i - 1], b = l.p[i], n = l.d[i] - l.d[i - 1] || 1, t = Math.max(0, Math.min(1, (u - l.d[i - 1]) / n)), dx = (b[0] - a[0]) / n, dz = (b[1] - a[1]) / n, e = l.h[i] - l.h[i - 1]; return [a[0] + (b[0] - a[0]) * t - dz * off, a[1] + (b[1] - a[1]) * t + dx * off, dx, dz, l.h[i - 1] + e * t, e / n]; }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), Z = new THREE.Vector3(1, 1, 1);
  function* plant(c) { // one kind of thing a frame
    const t = { set: [], cells: [], glow: [] }, { lamp, palm } = streets.planting(c); groves.set(c.k, t); yield; if (groves.get(c.k) !== t) return;
    const mk = (l, g, m, sc, shadow) => { const o = new THREE.InstancedMesh(g, m, l.length); l.forEach(([x, z, a, y = 0], i) => { const s = sc ? sc(x, z) : 1; Q.setFromAxisAngle(UP, a); o.setMatrixAt(i, M.compose(P.set(x, y, z), Q, Z.set(s, s, s))); }); o.castShadow = shadow; o.layers.set(2); o.computeBoundingSphere(); scene.add(o); t.set.push(o); return o; };
    const free = (l) => l.filter(([x, z]) => heightAt(x, z) < 3 || hash(x, z) > 0.75);
    if (lamp.length) { mk(lamp, lampG, lampM, null, false); yield; if (groves.get(c.k) !== t) return; const p = mk(lamp.map(([x, z, a, y]) => [x + Math.cos(a) * 2.3, z - Math.sin(a) * 2.3, 0, y]), poolG, poolM, null, false); p.position.y = 0.3; p.renderOrder = 2; const q = mk(lamp, coneG, coneM, null, false); q.renderOrder = 3; t.glow.push(p, q); p.visible = q.visible = U.uNight.value > 0.02; yield; }
    const f = free(palm); const by = new Map(), size = (x, z) => 0.8 + 0.5 * hash(x, z, 2); for (const q of f) { const k = `${Math.floor(q[0] / CELL)}/${Math.floor(q[1] / CELL)}`; if (!by.has(k)) by.set(k, []); by.get(k).push(q); }
    for (const [k, l] of by) { if (groves.get(c.k) !== t) return; const [i, j] = k.split('/').map(Number), a = mk(l, palmG, palmM, size, true), b = mk(l, palmFarG, palmM, size, false); a.visible = false; t.cells.push({ a, b, x: (i + 0.5) * CELL, z: (j + 0.5) * CELL }); yield; }
  }
  const own = groups.map((g) => { const [a, b] = [palmG, palmFarG].map((geo) => { const o = new THREE.InstancedMesh(geo, palmM, g.list.length); g.list.forEach(([x, z, s, y = 0], i) => { Q.setFromAxisAngle(UP, hash(x, z) * 6.28); o.setMatrixAt(i, M.compose(P.set(x, y, z), Q, Z.set(s, s, s))); }); o.castShadow = geo === palmG; o.layers.set(2); o.computeBoundingSphere(); o.visible = false; scene.add(o); return o; }); return { ...g, a, b }; });
  const drop = (k) => { tiles.delete(k); ways?.drop(k); }, clear = (k, t) => { t.set.forEach((o) => { scene.remove(o); o.dispose(); }); groves.delete(k); };
  const EU = new THREE.Euler(), spot = (c, time) => { let u = (c.h * c.l.len + time * c.v) % c.l.len; if (c.dir < 0) u = c.l.len - u; return at(c.l, u, c.off * c.dir); };
  const run = []; let look = 0, job = null;
  return {
    streets, lanes, kinds: () => [[carM, 2, true], [lampM, 1], [palmM, 1, true], [poolM, 1], [coneM, 1], ...streets.kinds()],
    update(x, z, dt, time) {
      lanes.step(x, z, time);
      if (job) { if (job.next().done) job = null; } else streets.update(x, z, time);
      if (time > look) {
        look = time + 0.7; const [X, Y] = tileOf(x, z, 14), s = tileSize(14), keep = new Set();
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const dx = Math.max(tileX(X + i, 14) - x, 0, x - tileX(X + i + 1, 14)), dz = Math.max(tileZ(Y + j, 14) - z, 0, z - tileZ(Y + j + 1, 14)); if (Math.hypot(dx, dz) > (hi ? 1300 : 800)) continue; const k = `${X + i}/${Y + j}`; keep.add(k); if (!tiles.has(k)) load(k, X + i, Y + j); }
        for (const k of [...tiles.keys()]) if (!keep.has(k)) drop(k);
        if (streets.ready) { let one = false; for (const c of streets.cells.values()) { const d = Math.hypot(Math.max(0, Math.abs(c.x - x) - WIDE / 2), Math.max(0, Math.abs(c.z - z) - WIDE / 2)), t = groves.get(c.k); if (t) { if (d > (hi ? 1500 : 1000)) clear(c.k, t); } else if (!one && !job && d < (hi ? 1200 : 750)) { job = plant(c); one = true; } } }
        const lit = U.uNight.value > 0.02; for (const t of groves.values()) for (const o of t.glow) o.visible = lit; // lamps give no light by day, so nothing is drawn for it
        for (const t of groves.values()) for (const c of t.cells) { c.a.visible = Math.hypot(c.x - x, c.z - z) < NEAR + CELL * 0.71; c.b.visible = !c.a.visible; }
        for (const g of own) { const d = Math.hypot(g.x - x, g.z - z); g.a.visible = d < NEAR + 240; g.b.visible = !g.a.visible && d < 1200; }
        // which cars are near enough to draw
        run.length = 0; const R = hi ? 950 : 600;
        for (const l of streets.lines) {
          if (l.b[0] > x + R || l.b[2] < x - R || l.b[1] > z + R || l.b[3] < z - R || l.len < 25) continue;
          const all = l.one ? l.lanes : l.lanes / 2, wide = (l.w - 1) / l.lanes; // so many a kilometre, each keeping to its lane
          for (let c = 0, n = Math.max(1, Math.floor(l.len / 46) * (l.one ? l.lanes : Math.max(2, l.lanes))); c < n && run.length < 4000; c++) { const h = hash(l.id * 100, c), dir = l.one || c % 2 ? 1 : -1, lane = Math.floor(hash(l.id * 100, c, 2) * all), r = { l, h, dir, off: l.one ? (lane - (l.lanes - 1) / 2) * wide : (lane + 0.5) * wide, v: (l.c > 2 ? 15 : 10) + 9 * hash(l.id * 100, c, 4) }, q = spot(r, time); r.d = Math.hypot(q[0] - x, q[1] - z); if (r.d < R) run.push(r); }
        }
        run.sort((a, b) => a.d - b.d); run.length = Math.min(run.length, MAX);
      }
      run.forEach((c, i) => { const q = spot(c, time); Q.setFromEuler(EU.set(Math.atan(q[5] * c.dir), Math.atan2(-q[2] * c.dir, -q[3] * c.dir), 0, 'YXZ')); cars.setMatrixAt(i, M.compose(P.set(q[0], 0.14 + q[4], q[1]), Q, Z.set(1, 1, 1))); }); cars.count = run.length; cars.instanceMatrix.needsUpdate = true;
    },
    dispose() { [...tiles.keys()].forEach(drop); [...groves].forEach(([k, t]) => clear(k, t)); streets.dispose(); lanes.dispose(); own.forEach((g) => { scene.remove(g.a, g.b); g.a.dispose(); g.b.dispose(); }); cars.dispose(); [carG, lampG, palmG, palmFarG, poolG, coneG, coneM, carM, lampM, palmM, poolM].forEach((o) => o.dispose()); },
  };
}
