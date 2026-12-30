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
/** sitting: how far the body leans back, and how high the hips are above the feet (in the bird's own size) */
const LEAN = 0.62, STAND = 0.092;
export const SCALE = 4.2; // drawn larger than life, so it reads against a city seen from the air

export async function createBird({ U, glb, png }) {
  const [gltf, tex] = await Promise.all([new GLTFLoader().loadAsync(glb), new THREE.TextureLoader().loadAsync(png)]);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide }), wet = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12 });
  body.onBeforeCompile = (s) => withAir(s, U); body.customProgramCacheKey = () => 'bird';
  // the head turns on the neck by itself (uTurn: axis times angle, uShift: how far it stays behind the body), and the wind runs through the coat
  const uTime = { value: 0 }, uTurn = { value: V() }, uShift = { value: V() }, uRuff = { value: 0 }, uMoon = { value: 0 }, MOON = 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.80,.90,1.10)*uMoon*(.30+.70*max(0.,normal.y));', coatM = body.clone(); body.color.setScalar(0.84); coatM.color.setScalar(0.84);
  for (const m of [coatM, wet]) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime, uTurn, uShift, uRuff, uMoon }); withAir(s, U);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uMoon;').replace('#include <emissivemap_fragment>', MOON);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform float uTime,uRuff;uniform vec3 uTurn,uShift;
vec3 turn(vec3 v,float k){float a=length(uTurn)*k;if(a<1e-4)return v;vec3 e=normalize(uTurn);return v*cos(a)+cross(e,v)*sin(a)+e*dot(e,v)*(1.-cos(a));}
float neck(vec3 p){return 1.-smoothstep(-.135,-.078,p.z);}`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat nk=neck(position);objectNormal=turn(objectNormal,nk);')
        .replace('#include <begin_vertex>', `const vec3 PIV=vec3(0.,.012,-.100);vec3 transformed=turn(position-PIV,nk)+PIV+uShift*nk;
transformed+=objectNormal*uRuff*(1.-nk*.7)*(sin(position.z*130.+position.x*60.-uTime*31.)+.6*sin(position.y*170.-position.z*70.+uTime*23.));`);
    };
    m.customProgramCacheKey = () => 'coat';
  }
  const root = new THREE.Group(), pose = new THREE.Group(); root.add(pose); pose.scale.setScalar(SCALE); const part = {};
  gltf.scene.traverse((o) => { if (o.isMesh) part[o.name] = o.geometry; });
  const add = (n, m, to = pose) => { const o = new THREE.Mesh(part[n], m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; to.add(o); return o; };
  add('coat', coatM); add('beak', coatM); add('eyes', wet);

  const uPop = { value: 0 }, fm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true });
  fm.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime, uPop, uMoon }); withAir(s, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT,aD;uniform float uTime,uPop;varying vec4 vT;')
      // aT: look, tone, a number of its own, set curve. aD: bend, twist about the shaft, flutter, how far the wind can lift it
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
float fz=position.z,fs=aT.z*40.,fb=aD.x+aT.w,fp=uPop*aD.w*(.65+.35*sin(uTime*21.+fs)),f1=uTime*58.+fs-fz*5.,f2=uTime*83.+fs*1.7-fz*24.;
objectNormal.z-=2.*fb*fz+fp;objectNormal.x-=aD.y*fz+aD.z*1.6*sin(f2)*fz;`)
      .replace('#include <begin_vertex>', `vec3 transformed=position;vT=aT;
transformed.y+=fb*fz*fz+aD.y*position.x*fz+fp*fz+aD.z*(sin(f1)*fz*fz+1.6*sin(f2)*position.x*fz);`)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=vec2((uv.x*.98+.01+aT.x)*.25,uv.y);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vT;uniform float uMoon;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=vT.y*(vT.x>1.5&&vT.x<2.5?.66:.78);')
      .replace('#include <dithering_fragment>', 'gl_FragColor.rgb*=gl_FragColor.a;')
      // light from behind shows through a feather
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*.05;' + MOON);
  };
  fm.customProgramCacheKey = () => 'feather';
  const long = featherShape(4, 7), short = featherShape(2, 3);
  const set = (g, n, types, own) => { const q = g.clone(); q.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(types.map((t, i) => [t[0], t[1], hash(i, 9.1), t[3]]).flat()), 4)); q.setAttribute('aD', new THREE.InstancedBufferAttribute(new Float32Array(own ? own.flat() : n * 4), 4).setUsage(own ? THREE.StaticDrawUsage : THREE.DynamicDrawUsage)); const m = new THREE.InstancedMesh(q, fm, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; };

  const N1 = 32; // feathers of a wing that move by themselves: 10 primaries, 13 secondaries, 6 tertials, 3 of the thumb
  // every feather of a wing: [kind of place, position along it, length, width, look, height above the bone]
  const L1 = [], L2 = [];
  const tone = (i, k) => 0.90 + 0.14 * hash(i, k);
  for (const under of [0, 1]) {
    const y = under ? -1 : 1;
    if (!under) {
      PRIM.forEach((l, i) => L1.push({ k: 'p', i, u: (i + 0.5) / 10, l, w: mix(0.054, 0.050, i / 9), y: 0.0006 * (10 - i), t: [i < 2 ? 1 : 0, tone(i, 1), 1, 0.05] }));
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
  // the thumb: three stiff feathers on the front of the wrist, shut in fast flight and opened to land
  for (let i = 0; i < 3; i++) L1.push({ k: 'l', i, u: 0, l: 0.056 - 0.009 * i, w: 0.020, y: 0.010 + 0.0012 * i, t: [1, tone(i, 30), 0, 0] });
  // which moving feather each one follows, how much of its bend it takes, and how easily the wind lifts it
  L1.forEach((f) => { const flight = f.k === 'l' || f.t[0] < 1.5; f.s = { p: 0, s: 10, t: 23, l: 29 }[f.k] + f.i; f.g = flight ? 1 : 0.42; f.pop = flight ? 0 : f.t[0] === 2 ? (f.k === 'p' ? 0.35 : 1) : -0.25; });
  // no two feathers quite the same length, so the bars never line up like print
  [...L1, ...L2].forEach((f, i) => { const a = f.t[0] === 0 ? 0.015 : f.t[0] === 1 ? 0.03 : 0.11; f.j = 1 + (hash(i, 3.7) - 0.5) * 2 * a; });
  // each wing has feathers of its own, so the two can differ in a turn or a gust
  const wings = [1, -1].map((side) => {
    const g = new THREE.Group(); g.scale.set(SPAN * side, SPAN, SPAN); g.position.set(SH.x * (1 - SPAN) * side, SH.y * (1 - SPAN), SH.z * (1 - SPAN)); /* grown from the shoulder */ pose.add(g);
    const W1 = set(long, L1.length, L1.map((f) => f.t)), W2 = set(short, L2.length, L2.map((f) => f.t), L2.map((f) => [0, 0, 0.012, f.t[0] === 2 ? (0.15 + 0.85 * f.v) * (f.u < 0.75 ? 1 : 0.4) : -0.12])); g.add(W1, W2);
    return { side, g, W1, W2, D: W1.geometry.attributes.aD, b: new Float32Array(N1 * 4), th: null, thm: 0, arm: 0, hand: 0 };
  });
  // the arm inside the wing: a rounded front edge from the shoulder to the hand, which the small feathers lie on
  const SEC = [-0.16, 0, 0.14, 0.28, 0.42, 0.55, 0.7, 0.85, 1, 1.12, 1.24, 1.36], RING = [[0, 0], [0.12, 0.62], [0.45, 1], [1, 0.62], [1.7, 0.1], [1, -0.30], [0.45, -0.58], [0.12, -0.42]];
  for (const w of wings) { const skinG = w.skin = new THREE.BufferGeometry(), I = [], C = [], n = RING.length; for (let a = 0; a < SEC.length; a++) for (let b = 0; b < n; b++) { const d = b > 0 && b < 4 && hash(a, b) > 0.72 ? 0.35 : 0.84; C.push(d, d * 0.985, d * 0.95); if (a < SEC.length - 1) { const p0 = a * n + b, p1 = a * n + (b + 1) % n; I.push(p0, p1, p0 + n, p1, p1 + n, p0 + n); } }
    skinG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEC.length * n * 3), 3).setUsage(THREE.DynamicDrawUsage)); skinG.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); skinG.setIndex(I); }
  for (const { g, skin } of wings) { const m = new THREE.Mesh(skin, body); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); }

  const TL = []; for (let i = 0; i < 12; i++) TL.push({ a: (i - 5.5) / 5.5, l: 0.196 - 0.016 * Math.abs(i - 5.5) / 5.5, w: 0.045, y: 0.003 - 0.0005 * Math.abs(i - 5.5), z: 0, t: [1, tone(i, 20) * 1.05, 0.25, 0] });
  for (const s of [1, -1]) for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) TL.push({ a: (i - 4) / 4, l: r ? 0.065 : 0.100, w: 0.038, y: s * (0.0045 + r * 0.003), z: -0.012 - r * 0.012, t: [s > 0 ? 2 : 3, tone(i, 21 + r), 0, 0] });
  const tail = set(long, TL.length, TL.map((f) => f.t)), tD = tail.geometry.attributes.aD, tb = new Float32Array(12 * 4); pose.add(tail);

  const legs = [1, -1].map((s) => ({ s, hip: V(0.018 * s, -0.026, 0.045), a: add('thigh', body), b: add('shank', body), f: add('foot', body), foot: V(), knee: V() }));

  const tm = V(), E2 = V(), M = new THREE.Matrix4(), S = SH.clone(), E = V(), W = V(), T = V(), dh = V(), df = V(), dm = V(), c = V(), n = V(), t = V(), p = V(), x = V(), pole = V(0, -0.12, 1), q = new THREE.Quaternion(), DOWN = V(0, -1, 0), sc = V();
  const lay = (mesh, i, at, dir, nn, l, w) => { // length along dir, face along nn
    x.crossVectors(nn, dir).normalize(); const y = J1.crossVectors(dir, x); const e = mesh.instanceMatrix.array, o = i * 16;
    e[o] = x.x * w; e[o + 1] = x.y * w; e[o + 2] = x.z * w; e[o + 3] = 0; e[o + 4] = y.x * l; e[o + 5] = y.y * l; e[o + 6] = y.z * l; e[o + 7] = 0; e[o + 8] = dir.x * l; e[o + 9] = dir.y * l; e[o + 10] = dir.z * l; e[o + 11] = 0; e[o + 12] = at.x; e[o + 13] = at.y; e[o + 14] = at.z; e[o + 15] = 1;
  };
  let ph = 0, s = { sit: 0, flap: 0.6, tuck: 0, brake: 0, legs: 0, bank: 0, air: 0.5 }, time = 0, step = 0.016, roll_ = 0, bank0 = 0, ruff = 0, glance = V(), eye = V(), tGlance = 1;
  const BEND = [], TWIST = [], FREQ = [];
  for (let i = 0; i < N1; i++) { const h = i < 10 ? i / 9 : 0; BEND.push(i < 10 ? mix(0.10, 0.23, h) : i < 23 ? 0.085 : i < 29 ? 0.05 : 0.04); TWIST.push(i < 10 ? mix(0.05, 0.13, h) : i < 23 ? 0.03 : 0.015); FREQ.push(6.2832 * (i < 10 ? mix(15, 9.5, h) : 13) * (0.94 + 0.12 * hash(i, 5))); }
  /** a feather is a springy blade: [bend, its speed, twist, its speed]. The air load pushes it, it swings past and settles */
  function spring(b, i, bend, twist, w, dt) {
    const n = Math.ceil(dt / 0.004), h = dt / n, o = i * 4, z = 0.62 * w, w2 = w * w, y = 0.9 * w, y2 = 1.7 * w2;
    for (let k = 0; k < n; k++) { b[o + 1] += (w2 * (bend - b[o]) - z * b[o + 1]) * h; b[o] += b[o + 1] * h; b[o + 3] += (y2 * (twist - b[o + 2]) - y * b[o + 3]) * h; b[o + 2] += b[o + 3] * h; }
  }
  /** unsteady air, different at each wing */
  const gust = (k) => Math.sin(time * 1.7 + k * 2.1) * 0.5 + Math.sin(time * 3.9 + k * 4.7) * 0.32 + Math.sin(time * 8.3 + k) * 0.18;

  /** flap: strength of the beat; tuck: wings drawn in for the stoop; brake: spread to stop; legs: 0 folded, 1 reaching down; air: how fast the air goes by, 0 to 1 */
  function update(dt, to) {
    dt = clamp(dt, 0.001, 0.1); step = mix(step, dt, 0.08); time += dt; uTime.value = time % 600; uMoon.value = to.moon || 0; for (const k in s) s[k] += ((to[k] ?? (k === 'air' ? 0.5 : 0)) - s[k]) * (1 - Math.exp(-dt * (k === 'legs' ? 3 : k === 'bank' ? 9 : 5)));
    roll_ = mix(roll_, clamp((s.bank - bank0) / dt, -3, 3), 1 - Math.exp(-dt * 10)); bank0 = s.bank;
    // about 3.4 to 4.7 beats a second, as falcons do; slower where the screen could not show each beat
    ph += dt * Math.min(mix(3.4, 4.7, clamp(s.flap, 0, 1)) * (s.flap > 0.05 ? 1 : 0.4), 0.17 / step); ph %= 1;
    // the downstroke takes a little longer than the upstroke
    const psi = ph < 0.55 ? ph / 0.55 * Math.PI : Math.PI * (1 + (ph - 0.55) / 0.45), C = Math.cos(psi), dn = Math.max(0, Math.sin(psi)), up = Math.max(0, -Math.sin(psi)) * clamp(s.flap * 1.5, 0, 1), f = clamp(s.tuck, 0, 1), load = Math.min(1.8, 1 / Math.cos(clamp(s.bank, -0.95, 0.95)));
    for (const w of wings) wing(w, dt, C, psi, dn, up, f, load);
    // the body is lifted by each downstroke and sinks in between; the head does not follow
    const heave = -0.0085 * s.flap * Math.sin(psi - 0.35), nod = 0.035 * s.flap * Math.cos(psi - 0.35); pose.position.y = heave * SCALE; pose.rotation.x = nod;
    if (time > tGlance) { const r = Math.random(); tGlance = time + (s.air < 0.2 ? 0.5 : 1.1) + Math.random() * 2.2; if (r < 0.3) glance.set(0, 0, 0); else glance.set(-(0.05 + 0.35 * Math.random()) * (s.air < 0.2 ? 1 : 0.5), (Math.random() - 0.5) * (s.air < 0.2 ? 1.5 : 0.7), 0); }
    eye.lerp(glance, 1 - Math.exp(-dt * 16)); // a falcon moves its eyes by quick turns of the head, and holds it still between them
    const lv = 1 - 0.85 * f; uTurn.value.set(clamp(-(to.pitch || 0) * 0.8, -0.6, 0.6) - nod + eye.x * lv, eye.y * lv + clamp(s.bank, -0.8, 0.8) * 0.35, -s.bank * 0.8); uShift.value.set(0, clamp(-heave, -0.006, 0.006), 0);
    ruff = mix(ruff, clamp(s.brake * 0.9 + Math.abs(roll_) * 0.12, 0, 1), 1 - Math.exp(-dt * 6)); uRuff.value = 0.00022 + 0.00035 * s.air + 0.0005 * ruff;
    uPop.value = 0.015 + 0.42 * ruff * (0.65 + 0.35 * dn);
    // tail: shut in a glide or a stoop, fanned and pressed down to brake, turned to steer
    const fan = mix(0.15, 0.80, s.brake) * (1 - 0.7 * f) + Math.abs(s.bank) * 0.16 + 0.03 * gust(3), dip = 0.04 + 0.44 * s.brake - 0.10 * nod / 0.035 * s.flap * 0.5 + 0.03 * gust(5), tilt = clamp(-roll_ * 0.16 - s.bank * 0.22, -0.55, 0.55);
    for (let i = 0; i < 12; i++) { const a = (i - 5.5) / 5.5, g = 0.05 + 0.16 * s.brake + 0.05 * gust(i * 0.35 + 7) * (0.3 + s.air) - heave * 9; spring(tb, i, g * (0.7 + 0.5 * Math.abs(a)), 0.05 * a * (0.4 + s.brake), 6.2832 * (9 + 2 * hash(i, 8)), dt); }
    TL.forEach((r, i) => { const a = r.a * fan, k = i < 12 ? i : Math.round((r.a + 1) * 5.5), g = i < 12 ? 1 : 0.4, o = i * 4; tD.array[o] = tb[k * 4] * g; tD.array[o + 1] = tb[k * 4 + 2] * g; tD.array[o + 2] = i < 12 ? 0.004 + 0.012 * s.air + 0.014 * s.brake : 0.006; tD.array[o + 3] = i < 12 ? 0 : r.y > 0 ? 0.3 : -0.2;
      t.set(Math.sin(a), -Math.sin(dip), Math.cos(a) * Math.cos(dip)).normalize(); n.set(-Math.sin(tilt), Math.cos(tilt), 0); t.y += Math.sin(a) * Math.tan(tilt); t.normalize(); n.addScaledVector(t, -n.dot(t)).normalize(); p.set(r.a * 0.013, 0.008, 0.130 + r.z).addScaledVector(n, r.y); lay(tail, i, p, t, n, r.l, r.w); }); tail.instanceMatrix.needsUpdate = tD.needsUpdate = true;
    for (const l of legs) {
      const e = s.legs; l.foot.set(l.hip.x + 0.006 * l.s * e, l.hip.y - mix(0.004, 0.092, e), l.hip.z + mix(0.090, -0.040 + 0.004 * Math.sin(time * 3 + l.s), e)); if (s.sit > 0.01) l.foot.lerp(tm.set(l.hip.x + 0.004 * l.s, l.hip.y - STAND * Math.cos(LEAN), l.hip.z + STAND * Math.sin(LEAN)), s.sit); /* straight down, whatever the body does */ joint(l.knee, l.hip, l.foot, 0.062, 0.046, x.set(0, -0.25, -1));
      const show = clamp(e * 5, 0.001, 1); l.a.scale.set(1, mix(0.55, 1, show), 1); l.b.scale.setScalar(show); l.a.position.copy(l.hip); l.a.position.y += 0.012 * (1 - show); l.a.quaternion.setFromUnitVectors(DOWN, t.subVectors(l.knee, l.hip).normalize()); l.b.position.copy(l.knee); l.b.quaternion.setFromUnitVectors(DOWN, t.subVectors(l.foot, l.knee).normalize());
      l.f.position.copy(l.foot); l.f.quaternion.setFromAxisAngle(x.set(1, 0, 0), mix(mix(-2.7, 0.35, e), -LEAN, s.sit)); l.f.scale.setScalar(mix(0.8, 1.05, e) * show);
    }
  }
  function wing(wg, dt, C, psi, dn, up, f, load) {
    const { side, W1, W2, D, b } = wg, G = gust(side * 1.3 + 10), roll = clamp(roll_ * side, -2, 2), turn = s.bank * side; // turn > 0: this is the outer, upper wing
    const A = (0.02 + 0.62 * s.flap) * (1 + 0.16 * roll), th = mix(0.075 + 0.05 * s.flap + A * C + 0.022 * G - 0.05 * turn, 0.02, f), thm = mix(0.03 + A * 1.5 * Math.cos(psi - 0.62) + 0.035 * G, -0.08, f);
    const reach = mix(0.229 * (1 - 0.27 * up) * (1 + clamp(turn, -1, 0) * 0.07 + clamp(roll, -1, 0) * 0.05), 0.092, f), sweep = mix(0.40 + 0.72 * up - 0.16 * dn * s.flap - 0.12 * s.brake - 0.05 * turn, mix(1.30, 1.62, s.sit), f), tw = mix(0.13 * (dn - 0.8 * up) * s.flap - 0.05 * roll - 0.02 * G, 0.02, f) - 0.32 * s.brake;
    // the wrist leads: forward and down in the downstroke, up and back, half folded, in the upstroke
    W.set(S.x + reach * Math.cos(th), S.y + reach * Math.sin(th) + 0.020 * up, S.z + mix(-0.064 + 0.032 * up - 0.026 * dn * s.flap, 0.020, f)); if (s.sit > 0.01) W.lerp(tm.set(S.x + 0.028, S.y - 0.014, S.z - 0.002), s.sit); /* shut against the flanks */ joint(E, S, W, LH, LF, s.sit > 0.01 ? tm.set(-0.10, mix(pole.y, -0.55, s.sit), 1) : pole);
    dm.set(Math.cos(thm) * Math.cos(sweep), Math.sin(thm) * Math.cos(sweep), Math.sin(sweep)).normalize(); T.copy(W).addScaledVector(dm, LM);
    dh.subVectors(E, S).normalize(); df.subVectors(W, E).normalize();
    // the air load on arm and hand: the bird's weight, more of it in a turn, and the speed of the stroke
    if (wg.th == null) { wg.th = th; wg.thm = thm; } const lag = 1 - Math.exp(-dt * 60), rest = 0.30 * load * (1 - 0.7 * f) + 0.25 * s.brake + 0.16 * G * (0.3 + s.air) + 0.10 * roll;
    wg.arm = mix(wg.arm, rest + clamp((wg.th - th) / dt / 13, -0.9, 1.3), lag); wg.hand = mix(wg.hand, rest + clamp((wg.thm - thm) / dt / 15, -1, 1.5), lag); wg.th = th; wg.thm = thm;
    for (let i = 0; i < N1; i++) { const q = (i < 10 ? wg.hand : wg.arm) * (1 + 0.25 * Math.sin(time * 6.1 + i * 1.9 + side)) * (i < 29 ? 1 : 0.3); spring(b, i, q * BEND[i] * (1 - 0.55 * f), -q * TWIST[i] * (q < 0 ? 2.2 : 1) * (1 - f), FREQ[i], dt); }
    const fl = 0.003 + 0.012 * s.air + 0.016 * s.brake + 0.006 * Math.abs(roll), open = clamp(s.brake * 1.25 + 0.15 * s.flap * dn, 0, 1) * (1 - f);
    const basis = (d) => { c.set(0, Math.sin(tw), Math.cos(tw)); n.crossVectors(c, d).normalize(); if (n.y < 0 && f < 0.5) n.negate(); if (s.sit > 0.01) n.lerp(tm.set(0.74, 0.67, 0), s.sit).normalize(); /* shut, the feathers lie along the flank */ };
    for (let i = 0; i < L1.length; i++) {
      const r = L1[i], o = i * 4, k4 = r.s * 4; D.array[o] = b[k4] * r.g; D.array[o + 1] = b[k4 + 2] * r.g; D.array[o + 2] = fl * (r.g < 1 ? 0.5 : r.k === 'p' ? 0.6 + 0.08 * r.i : 1); D.array[o + 3] = r.pop;
      if (r.k === 'p') { basis(dm); if (n.lengthSq() < 0.5) n.set(0, 1, 0); const a = mix(mix(1.36, 0.04, Math.pow(r.i / 9, 0.66)), mix(0.22, 0.02, r.i / 9), Math.max(f, up * 0.42)) + b[k4] * 0.16 * r.i / 9, v = J2.crossVectors(dm, n).normalize(); if (v.z < 0 && f < 0.6) v.negate(); t.copy(dm).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)); p.copy(W).addScaledVector(dm, LM * r.u); }
      else if (r.k === 's') { basis(df); const k = mix(mix(0.24, -0.12, 1 - r.u), -0.1, f); t.copy(c).addScaledVector(df, k); t.addScaledVector(n, -t.dot(n)).normalize(); p.copy(E).addScaledVector(df, LF * r.u); }
      else if (r.k === 'l') { basis(dm); t.copy(dm).addScaledVector(c, mix(0.30, -0.30 + 0.12 * r.i, open)).addScaledVector(n, 0.16 * open).normalize(); n.addScaledVector(t, -n.dot(t)).normalize(); p.copy(W).addScaledVector(c, -0.010).addScaledVector(dm, 0.006 * r.i); }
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
    const sk = wg.skin.attributes.position; let si = 0;
    for (const g of SEC) { along(g); const u = g <= 0 ? 0.0135 : g < 1 ? mix(0.0105, 0.0075, g) : mix(0.0075, 0.0025, (g - 1) / 0.36); for (const [a, b] of RING) { E2.copy(t).lerp(p, Math.min(a, 1)); if (a > 1) E2.addScaledVector(c, (a - 1) * 0.045); E2.addScaledVector(n, b * u); sk.setXYZ(si++, E2.x, E2.y, E2.z); } }
    sk.needsUpdate = true; wg.skin.computeVertexNormals();
    W1.instanceMatrix.needsUpdate = W2.instanceMatrix.needsUpdate = D.needsUpdate = true;
  }
  update(0.016, s);
  // the falcon is drawn in a layer of its own (post.js); a twin that shows nothing throws its shadow on the city
  const blank = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), all = []; pose.traverse((o) => { if (o.isMesh) all.push(o); });
  // what throws the shadow is a few dots wide on the ground: wings and tail as they are, a plain rounded body, and none of the small feathers
  const ball = new THREE.SphereGeometry(0.5, 14, 10), twins = [];
  for (const o of all) {
    o.castShadow = false; o.layers.set(1); const big = o.geometry.index?.count > 60000; if ((o.isInstancedMesh && o.count > 400)) continue;
    const m = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, blank, o.count) : new THREE.Mesh(big ? ball : o.geometry, blank); if (o.isInstancedMesh) m.instanceMatrix = o.instanceMatrix;
    if (big) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; b.getCenter(m.position); b.getSize(m.scale).multiplyScalar(0.9); }
    m.castShadow = true; m.frustumCulled = false; o.add(m); twins.push(m);
  }
  return { root, pose, update, lean: LEAN, stand: SCALE * (STAND + 0.026 * Math.cos(LEAN) + 0.045 * Math.sin(LEAN)), /** the twin is only there in the frames that draw the shadows */ shade(on) { for (const m of twins) m.visible = on; }, dispose() { ball.dispose(); Object.values(part).forEach((g) => g.dispose()); [long, short, tail.geometry, ...wings.flatMap((w) => [w.W1.geometry, w.W2.geometry, w.skin])].forEach((g) => g.dispose()); [body, coatM, wet, fm, tex, blank].forEach((m) => m.dispose()); } };
}
