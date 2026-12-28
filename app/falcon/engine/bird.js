import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { hash, mix, clamp } from './geo.js';
import { withAir } from './sky.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Inverse kinematics for two bones: where the elbow (or knee) must be for the end to reach its target. */
function joint(out, a, b, la, lb, pole) {
  const d = J1.subVectors(b, a); let l = d.length(); const m = (la + lb) * 0.999; if (l > m) { d.multiplyScalar(m / l); b.copy(a).add(d); l = m; } l = Math.max(l, Math.abs(la - lb) + 1e-3); d.normalize();
  const x = (la * la - lb * lb + l * l) / (2 * l), h = Math.sqrt(Math.max(0, la * la - x * x)), p = J2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
  return out.copy(a).addScaledVector(d, x).addScaledVector(p, h);
}
const J1 = V(), J2 = V();

/** a feather: 1 long (z), 1 wide (x), slightly arched */
function featherShape(nx, nz) {
  const P = [], T = [], I = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = i / nx - 0.5, z = j / nz; P.push(x, 0.10 * (0.25 - x * x) * (1 - z * 0.4) - 0.035 * z * z, z); T.push(1 - i / nx, z); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; I.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// a white gyrfalcon: long arm, broad wing narrowing to a dark, blunt point
const SH = V(0.040, 0.016, -0.080), LH = 0.112, LF = 0.136, LM = 0.082;
const PRIM = [0.150, 0.157, 0.166, 0.178, 0.194, 0.212, 0.231, 0.248, 0.256, 0.238];
const SPAN = 1.42; // wings longer and broader than the bird's own, as asked, so that they read from behind
export const SCALE = 4.2; // drawn larger than life, so it reads against a city seen from the air

export async function createBird({ U, glb, png }) {
  const [gltf, tex] = await Promise.all([new GLTFLoader().loadAsync(glb), new THREE.TextureLoader().loadAsync(png)]);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide }), wet = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12 });
  for (const m of [body, wet]) { m.onBeforeCompile = (s) => withAir(s, U); m.customProgramCacheKey = () => 'bird'; }
  const root = new THREE.Group(), pose = new THREE.Group(); root.add(pose); pose.scale.setScalar(SCALE); const part = {};
  gltf.scene.traverse((o) => { if (o.isMesh) part[o.name] = o.geometry; });
  const add = (n, m, to = pose) => { const o = new THREE.Mesh(part[n], m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; to.add(o); return o; };
  add('coat', body); add('beak', body); add('eyes', wet);

  const uBend = { value: 0 }, fm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true });
  fm.onBeforeCompile = (s) => {
    s.uniforms.uBend = uBend; withAir(s, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT;uniform float uBend;varying vec4 vT;')
      .replace('#include <begin_vertex>', 'vec3 transformed=position;transformed.y+=(uBend*aT.z+aT.w)*position.z*position.z;vT=aT;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=vec2((uv.x*.98+.01+aT.x)*.25,uv.y);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vT;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=vT.y*(vT.x>1.5&&vT.x<2.5?.80:.92);')
      .replace('#include <dithering_fragment>', 'gl_FragColor.rgb*=gl_FragColor.a;')
      // light from behind shows through a feather
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*.05;');
  };
  fm.customProgramCacheKey = () => 'feather';
  const long = featherShape(4, 7), short = featherShape(2, 3);
  const set = (g, n, types) => { const q = g.clone(); q.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(types.flat()), 4)); const m = new THREE.InstancedMesh(q, fm, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; };

  // every feather of a wing: [kind of place, position along it, length, width, look, height above the bone]
  const L1 = [], L2 = [];
  const tone = (i, k) => 0.90 + 0.14 * hash(i, k);
  for (const under of [0, 1]) {
    const y = under ? -1 : 1;
    if (!under) {
      PRIM.forEach((l, i) => L1.push({ k: 'p', i, u: (i + 0.5) / 10, l, w: mix(0.054, 0.050, i / 9), y: 0.0006 * (10 - i), t: [0, tone(i, 1), 1, 0.05] }));
      for (let i = 0; i < 13; i++) L1.push({ k: 's', i, u: 1 - (i + 0.4) / 13, l: mix(0.150, 0.142, i / 12), w: 0.048, y: 0.0066 + 0.0006 * i, t: [1, tone(i, 2), 0.7, 0] });
      for (let i = 0; i < 6; i++) L1.push({ k: 't', i, u: 1 - (i + 0.3) / 6, l: mix(0.140, 0.105, i / 5), w: 0.052, y: 0.0146 + 0.0006 * i, t: [1, tone(i, 3), 0.4, 0] });
    }
    // coverts lie over the roots of the flight feathers, above and below
    for (const [f, dy, fw] of [[0.50, 0.0035, 0.92], [0.30, 0.0065, 0.86]]) {
      PRIM.forEach((l, i) => L1.push({ k: 'p', i, u: (i + 0.5) / 10, l: l * f * (i > 6 ? 0.86 : 1), w: 0.044 * fw, y: y * dy + (under ? -0.002 : 0.004), t: [under ? 3 : 2, tone(i, 4 + dy), 0.4, 0] }));
      for (let i = 0; i < 13; i++) L1.push({ k: 's', i, u: 1 - (i + 0.4) / 13, l: 0.146 * f, w: 0.043 * fw, y: y * dy + (under ? 0.002 : 0.0135), t: [under ? 3 : 2, tone(i, 5 + dy), 0.3, 0] });
      for (let i = 0; i < 6; i++) L1.push({ k: 't', i, u: 1 - (i + 0.3) / 6, l: 0.128 * f, w: 0.046 * fw, y: y * dy + (under ? 0.004 : 0.0175), t: [under ? 3 : 2, tone(i, 6 + dy), 0.2, 0] });
    }
    // the small feathers: ten close rows of forty, each row over the roots of the one behind it
    const UP = [0.0160, 0.0155, 0.0146, 0.0131, 0.0110, 0.0080, 0.0032], DN = [0.0085, 0.0082, 0.0075, 0.0066, 0.0054, 0.0038, 0.0012], R = 10, N = 40, lift = (l, q) => { const x = Math.min(5.999, q * 6), a = Math.floor(x); return mix(l[a], l[a + 1], x - a); };
    for (let r = 0; r < R; r++) for (let i = 0; i < N; i++) { const q = r / (R - 1); L2.push({ k: 'a', u: (i + 0.5 * (r % 2) + 0.35 * hash(i, r) + 0.1) / N, v: 1 - q, l: mix(0.040, 0.013, q), w: mix(0.021, 0.0145, q), y: under ? -lift(DN, q) : lift(UP, q), t: [under ? 3 : 2, tone(i, 7 + r), 0, 0] }); }
  }
  // no two feathers quite the same length, so the bars never line up like print
  [...L1, ...L2].forEach((f, i) => { const a = f.t[0] === 0 ? 0.015 : f.t[0] === 1 ? 0.03 : 0.11; f.j = 1 + (hash(i, 3.7) - 0.5) * 2 * a; });
  const W1 = set(long, L1.length, L1.map((f) => f.t)), W2 = set(short, L2.length, L2.map((f) => f.t));
  const right = new THREE.Group(), left = new THREE.Group(); right.scale.setScalar(SPAN); left.scale.set(-SPAN, SPAN, SPAN); for (const [g, k] of [[right, 1], [left, -1]]) g.position.set(SH.x * (1 - SPAN) * k, SH.y * (1 - SPAN), SH.z * (1 - SPAN)); /* grown from the shoulder */ right.add(W1, W2); pose.add(right, left);
  for (const w of [W1, W2]) { const m = new THREE.InstancedMesh(w.geometry, fm, w.count); m.instanceMatrix = w.instanceMatrix; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; left.add(m); }
  // the arm inside the wing: a rounded front edge from the shoulder to the hand, which the small feathers lie on
  const SEC = [-0.16, 0, 0.14, 0.28, 0.42, 0.55, 0.7, 0.85, 1, 1.12, 1.24, 1.36], RING = [[0, 0], [0.12, 0.62], [0.45, 1], [1, 0.62], [1.7, 0.1], [1, -0.30], [0.45, -0.58], [0.12, -0.42]], skinG = new THREE.BufferGeometry();
  { const I = [], C = [], n = RING.length; for (let a = 0; a < SEC.length; a++) for (let b = 0; b < n; b++) { const d = b > 0 && b < 4 && hash(a, b) > 0.72 ? 0.35 : 0.84; C.push(d, d * 0.985, d * 0.95); if (a < SEC.length - 1) { const p0 = a * n + b, p1 = a * n + (b + 1) % n; I.push(p0, p1, p0 + n, p1, p1 + n, p0 + n); } }
    skinG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEC.length * n * 3), 3).setUsage(THREE.DynamicDrawUsage)); skinG.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); skinG.setIndex(I); }
  for (const g of [right, left]) { const m = new THREE.Mesh(skinG, body); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); }

  const TL = []; for (let i = 0; i < 12; i++) TL.push({ a: (i - 5.5) / 5.5, l: 0.196 - 0.016 * Math.abs(i - 5.5) / 5.5, w: 0.045, y: 0.003 - 0.0005 * Math.abs(i - 5.5), z: 0, t: [1, tone(i, 20) * 1.05, 0.25, 0] });
  for (const s of [1, -1]) for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) TL.push({ a: (i - 4) / 4, l: r ? 0.065 : 0.100, w: 0.038, y: s * (0.0045 + r * 0.003), z: -0.012 - r * 0.012, t: [s > 0 ? 2 : 3, tone(i, 21 + r), 0, 0] });
  const tail = set(long, TL.length, TL.map((f) => f.t)); pose.add(tail);

  const legs = [1, -1].map((s) => ({ s, hip: V(0.018 * s, -0.026, 0.045), a: add('thigh', body), b: add('shank', body), f: add('foot', body), foot: V(), knee: V() }));

  const E2 = V(), M = new THREE.Matrix4(), S = SH.clone(), E = V(), W = V(), T = V(), dh = V(), df = V(), dm = V(), c = V(), n = V(), t = V(), p = V(), x = V(), pole = V(0, -0.12, 1), q = new THREE.Quaternion(), DOWN = V(0, -1, 0), sc = V();
  const lay = (mesh, i, at, dir, nn, l, w) => { // length along dir, face along nn
    x.crossVectors(nn, dir).normalize(); const y = J1.crossVectors(dir, x); const e = mesh.instanceMatrix.array, o = i * 16;
    e[o] = x.x * w; e[o + 1] = x.y * w; e[o + 2] = x.z * w; e[o + 3] = 0; e[o + 4] = y.x * l; e[o + 5] = y.y * l; e[o + 6] = y.z * l; e[o + 7] = 0; e[o + 8] = dir.x * l; e[o + 9] = dir.y * l; e[o + 10] = dir.z * l; e[o + 11] = 0; e[o + 12] = at.x; e[o + 13] = at.y; e[o + 14] = at.z; e[o + 15] = 1;
  };
  let ph = 0, s = { flap: 0.6, tuck: 0, brake: 0, legs: 0 }, time = 0;
  /** flap: strength of the beat; tuck: wings drawn in for the stoop; brake: spread to stop; legs: 0 folded, 1 reaching down */
  function update(dt, to) {
    time += dt; for (const k in s) s[k] += (to[k] - s[k]) * (1 - Math.exp(-dt * (k === 'legs' ? 3 : 4.5)));
    ph += dt * mix(7, 15, clamp(s.flap, 0, 1)) * (s.flap > 0.04 ? 1 : 0.35);
    const A = 0.05 + 0.50 * s.flap, sn = Math.sin(ph), up = Math.max(0, Math.cos(ph)) * s.flap, f = clamp(s.tuck, 0, 1), th = mix(0.085 + A * sn, 0.02, f), thm = mix(0.05 + A * 1.35 * Math.sin(ph - 0.85), -0.08, f);
    const reach = mix(0.226 * (1 - 0.20 * up), 0.092, f), sweep = mix(0.44 + 0.55 * up - 0.12 * s.brake, 1.30, f), tw = mix(-0.10 * Math.cos(ph) * s.flap, 0.02, f) - 0.32 * s.brake;
    W.set(S.x + reach * Math.cos(th), S.y + reach * Math.sin(th), S.z + mix(-0.064 + 0.03 * up, 0.020, f)); joint(E, S, W, LH, LF, pole);
    dm.set(Math.cos(thm) * Math.cos(sweep), Math.sin(thm) * Math.cos(sweep), Math.sin(sweep)).normalize(); T.copy(W).addScaledVector(dm, LM);
    dh.subVectors(E, S).normalize(); df.subVectors(W, E).normalize();
    uBend.value = mix(0.10 - 0.24 * Math.cos(ph - 0.6) * s.flap * -1, 0, f);
    const basis = (d) => { c.set(0, Math.sin(tw), Math.cos(tw)); n.crossVectors(c, d).normalize(); if (n.y < 0 && f < 0.5) n.negate(); };
    for (let i = 0; i < L1.length; i++) {
      const r = L1[i];
      if (r.k === 'p') { basis(dm); if (n.lengthSq() < 0.5) n.set(0, 1, 0); const a = mix(mix(1.36, 0.04, Math.pow(r.i / 9, 0.66)), mix(0.22, 0.02, r.i / 9), Math.max(f, up * 0.35)), b = J2.crossVectors(dm, n).normalize(); if (b.z < 0 && f < 0.6) b.negate(); t.copy(dm).multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a)); p.copy(W).addScaledVector(dm, LM * r.u); }
      else if (r.k === 's') { basis(df); const k = mix(mix(0.24, -0.12, 1 - r.u), -0.1, f); t.copy(c).addScaledVector(df, k); t.addScaledVector(n, -t.dot(n)).normalize(); p.copy(E).addScaledVector(df, LF * r.u); }
      else { basis(dh); t.copy(c).addScaledVector(dh, -0.18); t.addScaledVector(n, -t.dot(n)).normalize(); p.copy(S).addScaledVector(dh, LH * r.u); }
      p.addScaledVector(n, r.y); lay(W1, i, p, t, n, r.l * r.j, r.w);
    }
    // the front edge of the wing (t) and the bone behind it (p) at a place g along the arm
    const along = (g) => {
      if (g <= 0) { t.copy(S); p.copy(S); t.x += g * 0.16; p.x = t.x; t.z -= 0.014 - g * 0.05; basis(dh); }
      else if (g < 1) { t.lerpVectors(S, W, g); t.z -= 0.014 + 0.016 * Math.sin(g * Math.PI); if (g > 0.5) p.lerpVectors(E, W, g * 2 - 1); else p.lerpVectors(S, E, g * 2); t.y = p.y; basis(x.lerpVectors(dh, df, g).normalize()); }
      else { const h = (g - 1) / 0.36; t.lerpVectors(W, T, h); t.z -= 0.014 * (1 - 0.6 * h); p.lerpVectors(W, T, h); basis(dm); }
    };
    for (let i = 0; i < L2.length; i++) {
      const r = L2[i], g = r.u * 1.36; along(g);
      p.lerpVectors(p, t, 1 - r.v).addScaledVector(n, r.y * (g > 1 ? 1 - 0.45 * (g - 1) / 0.36 : 1)); t.copy(c); if (g > 1) t.addScaledVector(dm, 0.55 + (g - 1)); t.addScaledVector(n, -t.dot(n)).normalize(); t.addScaledVector(n, Math.max(0, 0.45 - r.v) * (r.y > 0 ? 0.95 : -0.55)).normalize(); E2.crossVectors(t, x.crossVectors(n, t)).normalize(); lay(W2, i, p, t, E2, r.l * r.j, r.w);
    }
    const sk = skinG.attributes.position; let si = 0;
    for (const g of SEC) { along(g); const u = g <= 0 ? 0.0135 : g < 1 ? mix(0.0105, 0.0075, g) : mix(0.0075, 0.0025, (g - 1) / 0.36); for (const [a, b] of RING) { E2.copy(t).lerp(p, Math.min(a, 1)); if (a > 1) E2.addScaledVector(c, (a - 1) * 0.045); E2.addScaledVector(n, b * u); sk.setXYZ(si++, E2.x, E2.y, E2.z); } }
    sk.needsUpdate = true; skinG.computeVertexNormals();
    W1.instanceMatrix.needsUpdate = W2.instanceMatrix.needsUpdate = true;
    left.rotation.z = -(to.bank || 0) * 0.10; right.rotation.z = -(to.bank || 0) * 0.10;
    // tail: shut in a glide or a stoop, fanned to brake or turn
    const fan = mix(0.16, 0.62, s.brake) * (1 - 0.6 * f) + Math.abs(to.bank || 0) * 0.12, dip = 0.05 + 0.42 * s.brake + 0.05 * sn * s.flap;
    TL.forEach((r, i) => { const a = r.a * fan; t.set(Math.sin(a), -Math.sin(dip), Math.cos(a) * Math.cos(dip)).normalize(); n.set(-(to.bank || 0) * 0.25, 1, 0); n.addScaledVector(t, -n.dot(t)).normalize(); p.set(r.a * 0.013, 0.008, 0.130 + r.z).addScaledVector(n, r.y); lay(tail, i, p, t, n, r.l, r.w); }); tail.instanceMatrix.needsUpdate = true;
    for (const l of legs) {
      const e = s.legs; l.foot.set(l.hip.x + 0.006 * l.s * e, l.hip.y - mix(0.004, 0.092, e), l.hip.z + mix(0.090, -0.040 + 0.004 * Math.sin(time * 3 + l.s), e)); joint(l.knee, l.hip, l.foot, 0.062, 0.046, x.set(0, -0.25, -1));
      const show = clamp(e * 5, 0.001, 1); l.a.scale.set(1, mix(0.55, 1, show), 1); l.b.scale.setScalar(show); l.a.position.copy(l.hip); l.a.position.y += 0.012 * (1 - show); l.a.quaternion.setFromUnitVectors(DOWN, t.subVectors(l.knee, l.hip).normalize()); l.b.position.copy(l.knee); l.b.quaternion.setFromUnitVectors(DOWN, t.subVectors(l.foot, l.knee).normalize());
      l.f.position.copy(l.foot); l.f.quaternion.setFromAxisAngle(x.set(1, 0, 0), mix(-2.7, 0.35, e)); l.f.scale.setScalar(mix(0.8, 1.05, e) * show);
    }
  }
  update(0.016, s);
  // the falcon is drawn in a layer of its own (post.js); a twin that shows nothing throws its shadow on the city
  const blank = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), all = []; pose.traverse((o) => { if (o.isMesh) all.push(o); });
  for (const o of all) { const m = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, blank, o.count) : new THREE.Mesh(o.geometry, blank); if (o.isInstancedMesh) m.instanceMatrix = o.instanceMatrix; m.castShadow = true; m.frustumCulled = false; o.castShadow = false; o.layers.set(1); o.add(m); }
  return { root, pose, update, dispose() { Object.values(part).forEach((g) => g.dispose()); [long, short, W1.geometry, W2.geometry, tail.geometry, skinG].forEach((g) => g.dispose()); [body, wet, fm, tex, blank].forEach((m) => m.dispose()); } };
}
