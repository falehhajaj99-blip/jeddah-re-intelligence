import * as THREE from 'three';
import { toWorld, toLngLat, clamp, mix, ease } from './geo.js';
import { createSky } from './sky.js';
import { createSurfaces } from './pbr.js';
import { createCity } from './city.js';
import { createHomes } from './homes.js';
import { createLandmarks } from './landmarks.js';
import { createBird, SCALE } from './bird.js';
import { createRoads } from './roads.js';
import { createWays } from './ways.js';
import { createPost } from './post.js';
import { createMirror } from './mirror.js';
import { createTrace } from './trace.js';
import { softShadows } from './shade.js';

/** the lamps of the scene also light the falcon's own layer */
const light_ = (sky) => sky.lamps.forEach((l) => { l.layers.enable(1); l.layers.enable(3); });
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), FWD = V(0, 0, -1);

/** The falcon flight over Jeddah. Everything is drawn live: nothing here is a recording. */
export async function createFlight({ host, tags, assets, start, on, ar = false, units = { km: 'km', m: 'm' } }) {
  const phone = matchMedia('(pointer: coarse)').matches || innerWidth < 700, cores = navigator.hardwareConcurrency || 4, hi = !phone && cores > 4;
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.info.autoReset = false; renderer.debug.checkShaderErrors = false; /* asking for the outcome holds the page until the shader is done */ renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; const soft = softShadows(renderer, hi || phone); renderer.shadowMap.autoUpdate = false; host.appendChild(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, 1.2, 26000), sky = createSky(renderer, scene), U = sky.U; U.fine = hi; U.uPbr = { value: createSurfaces(renderer, hi) };
  const post = createPost(renderer, hi || phone);
  const marks = createLandmarks({ scene, U }), homes = createHomes({ scene, mat: marks.mat, plotAt: (lng, lat, lot) => import('./plot.js').then((m) => m.plotAt(assets.plots, lng, lat, 16, lot || 0)) });
  const city = createCity({ renderer, scene, U, hi, marks: { ...marks, covers: (x, z) => marks.covers(x, z) || homes.covers(x, z) }, fileUrl: assets.buildings, onError: (e) => on.error?.(e) });
  const heightAt = (x, z) => Math.max(city.heightAt(x, z), homes.heightAt(x, z)), roofAt = (x, z) => Math.max(city.roofAt(x, z), homes.heightAt(x, z, 0));
  const ways = createWays({ tags, ar, phone, roofAt, toLngLat }), roads = createRoads({ renderer, scene, U, hi, heightAt, roofAt, known: city.known, covers: (x, z) => marks.covers(x, z), groups: marks.palms, ways, url: assets.roads, lanesUrl: assets.lanes }), bird = await createBird({ U, glb: assets.falcon, png: assets.feathers }); scene.add(bird.root); light_(sky);
  const SM = hi ? 2048 : phone ? 1536 : 1024, SR = hi ? 330 : 240, light = sky.sun; light.castShadow = true; light.shadow.mapSize.set(SM, SM); light.shadow.bias = -0.0006; light.shadow.normalBias = 0.35; light.shadow.radius = soft ? SR * 2 : 2.2;
  Object.assign(light.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR, near: 10, far: 2600 }); light.shadow.camera.updateProjectionMatrix();

  /* ----- targets ----- */
  let all = [], near = [], goal = null, aim = null, last = null; const BMAX = 90;
  const beamG = new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1, true).translate(0, 0.5, 0);
  const beamM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, k: { value: 1 } },
    vertexShader: 'attribute vec4 aC;varying vec4 c;varying float h,e;void main(){c=aC;h=position.y;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vec3 v=normalize(w.xyz-cameraPosition),n=normalize(vec3(position.x,0.,position.z));e=abs(dot(v,n));gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: 'varying vec4 c;varying float h,e;uniform float uTime,k;void main(){float a=pow(1.-h,1.6)*e*e*c.a;a*=.8+.2*sin(h*26.-uTime*4.);gl_FragColor=vec4(c.rgb*a*k,1.);}' });
  const beams = new THREE.InstancedMesh(beamG, beamM, BMAX), beamC = new THREE.InstancedBufferAttribute(new Float32Array(BMAX * 4), 4); beamG.setAttribute('aC', beamC); beams.frustumCulled = false; beams.count = 0; beams.renderOrder = 5; let snapped = true; const mirror = createMirror(renderer, scene, U, hi, [beams, bird.root]), trace3 = createTrace(renderer, scene, U, hi, [beams, bird.root]); camera.layers.enable(2); scene.add(beams);
  const fenceM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, k: beamM.uniforms.k, col: { value: new THREE.Color(1, 0.75, 0.3) } },
    vertexShader: 'attribute vec2 q;varying vec2 v;void main(){v=q;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform float uTime,k;uniform vec3 col;void main(){float a=v.y<.0?.10:pow(1.-v.y,2.2)*.75+smoothstep(.07,.0,v.y)*2.;gl_FragColor=vec4(col*a*(.85+.15*sin(uTime*2.5))*k,1.);}' });
  let fence = null;
  /** lights the edge of a plot: a ring of [lng, lat] */
  function setOutline(ring) {
    if (fence) { scene.remove(fence); fence.geometry.dispose(); fence = null; } if (!ring || ring.length < 3) return;
    const p = ring.map(([a, b]) => toWorld(a, b)), P = [], Q = [], I = [], H = 9;
    p.forEach((a, i) => { const b = p[(i + 1) % p.length], k = P.length / 3; P.push(a[0], 0.3, a[1], b[0], 0.3, b[1], b[0], H, b[1], a[0], H, a[1]); Q.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(k, k + 1, k + 2, k, k + 2, k + 3); });
    const k = P.length / 3; p.forEach((a) => { P.push(a[0], 0.35, a[1]); Q.push(0, -1); }); for (const t of THREE.ShapeUtils.triangulateShape(p.map((a) => new THREE.Vector2(a[0], a[1])), [])) I.push(...t.map((i) => i + k));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(Q, 2)); g.setIndex(I); fence = new THREE.Mesh(g, fenceM); fence.frustumCulled = false; fence.renderOrder = 4; scene.add(fence);
  }
  /* Every kind of surface is drawn once, too small to see, behind the loading screen: a graphics card needs up to a second to get ready for a new kind, and the falcon would stand still in the air for it. */
  const warm = new THREE.Group(), warmG = new THREE.BufferGeometry(); let warmed = 0, wake = 0; warm.visible = false; scene.add(warm);
  for (const [n, k] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2]]) warmG.setAttribute(n, new THREE.Float32BufferAttribute(new Float32Array(3 * k).fill(n === 'normal' ? 0.577 : 0), k));
  function warmUp() {
    for (const [m, many, shade_, depth] of [...city.kinds(), ...roads.kinds(), ...marks.kinds(), [beamM, 1], [fenceM, 0]]) {
      const o = many ? new THREE.InstancedMesh(warmG, m, 1) : new THREE.Mesh(warmG, m); if (many) o.setMatrixAt(0, new THREE.Matrix4()); if (many > 1) o.setColorAt(0, new THREE.Color(1, 1, 1));
      o.castShadow = !!shade_; o.receiveShadow = true; o.frustumCulled = false; if (depth) o.customDepthMaterial = depth; warm.add(o);
    }
    const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), was = renderer.getRenderTarget(), go_ = () => { if (!stop && !warmed) { warm.visible = true; warmed = 1; } t.dispose(); };
    renderer.setRenderTarget(t); const p = renderer.compileAsync(warm, camera, scene); renderer.setRenderTarget(was); p.then(go_, go_); // all at once, side by side
  }
  const pool = Array.from({ length: phone ? 5 : 8 }, () => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ftag'; b.hidden = true; b.addEventListener('click', (e) => { e.stopPropagation(); if (b._t) go(b._t.id); }); tags.appendChild(b); return b; });

  // names of real places: the modelled ones, then every other building the open map gives a name. Plain words, two or three at a time, only near by
  const places = marks.list.map((l) => { const [x, z] = marks.middle(l.id); return { ar: l.name, en: l.en, lng: l.lng, lat: l.lat, x, z, rank: 5, from: l.from, size: l.size, top: l.top || 12, shaped: true }; });
  if (assets.names) fetch(assets.names).then((r) => r.json()).then((L) => { for (const [lng, lat, rank, a, e] of L) { const [x, z] = toWorld(lng, lat); if (!marks.covers(x, z)) places.push({ ar: a, en: e || a, lng, lat, x, z, rank, size: 25, shaped: false }); } }).catch(() => {});
  const words = Array.from({ length: phone ? 2 : 3 }, () => { const b = document.createElement('span'); b.className = 'fname'; b.hidden = true; tags.appendChild(b); return b; }); let named = [];
  function nameScan() {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), c = []; if (mode !== 'hold') for (const p of places) { const dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz); if (d > (p.shaped ? 900 + p.size : 340) || d < p.size * 0.6 + 20 || (dx * fx + dz * fz) / d < 0.72) continue; c.push([p.rank * 170 - d - (named.includes(p) ? -90 : 0), p]); }
    if (mode === 'hold' && goal.of) c.push([0, goal.of]); // the name over the building one came to see
    named = c.sort((a, b) => b[0] - a[0]).slice(0, words.length + 2).map(([, p]) => { p.h = (p.shaped ? p.top : Math.max(9, roofAt(p.x, p.z))) + 5; return p; });
  }

  /* ----- flying ----- */
  const pos = V(), vel = V(), q = new THREE.Quaternion(), camP = V(), camL = V(), camU = V(0, 1, 0), input = { x: 0, y: 0, gas: 1 / 3, boost: false }, tmp = V(), tm2 = V(), qa = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
  let yaw = 0, pitch = 0, roll = 0, speed = 34, mode = 'free', holdT = 0, arrivedAt = 0, orbit = 0, flapT = 0, beat = true, power = 0, spd = 34, snap = true, time = 0;
  /** to the starting point; called again when the city has loaded, since the falcon flies on meanwhile */
  const SIT = 6.5; let sitT = 0, stay = false, leap = 0; // seconds on the roof before it leaves by itself; the leap off the edge
  function begin() {
    const p = start.roof && marks.perch(start.roof); if (p) { place(p.x, p.z, p.y, p.yaw); mode = 'perch'; sitT = 0; stay = false; speed = spd = 0; vel.set(0, 0, 0); pos.set(p.x, p.y + bird.stand, p.z); q.setFromEuler(eul.set(pitch = bird.lean, yaw, 0)); return; }
    const [x, z] = toWorld(start.lng, start.lat); place(x, z, start.alt ?? 120, start.yaw ?? 0); }
  function place(x, z, y, dir) { pos.set(x, Math.max(y, heightAt(x, z) + 15), z); yaw = dir; pitch = -0.05; roll = 0; speed = 38; q.setFromEuler(eul.set(pitch, yaw, 0)); snap = true; post.reset(); snapped = true; city.update(x, z, -Math.sin(yaw), -Math.cos(yaw)); }
  /** off the edge of the roof */
  function launch() { if (mode !== 'perch') return; mode = 'free'; leap = time + 1.6; speed = 9; quiet = time + 8; }
  const find = (id) => all.find((t) => t.id === id);
  /** Fly to a target. One far across the city is first brought near, so no one waits out minutes of travel. */
  function go(id) {
    const t = typeof id === 'object' ? (id.type && find(id.id)) || id : find(id); if (!t) return; if (t.x == null) [t.x, t.z] = toWorld(t.lng, t.lat); launch();
    const d = Math.hypot(t.x - pos.x, t.z - pos.z), near_ = t.quick ? 560 : 1300; goal = aim = t; last = null; setOutline(null); on.aim?.(t); on.goal?.(t); resumeFrom();
    if (d > (t.quick ? 1500 : 2300)) { on.jump?.(); setTimeout(() => { if (goal !== t) return; const a = t.look ? Math.atan2(t.look.f[0], t.look.f[1]) : Math.atan2(pos.x - t.x, pos.z - t.z); marks.update(t.x, t.z); place(t.x + Math.sin(a) * near_, t.z + Math.cos(a) * near_, Math.max(110, t.alt ?? 0), a); mode = 'auto'; }, 260); }
    mode = 'auto';
  }
  /** A named building as something to stand in front of: how wide, how tall, and which way it is best seen */
  function lookOf(p, f) { const r = p.size, top = p.shaped ? p.top : Math.max(9, roofAt(p.x, p.z)); return { W: r * (p.shaped ? 1.5 : 2.6), D: r * 1.4, over: p.shaped ? 0 : 20, top, f, c: [p.x, p.z], far: 620, open: true }; }
  /** Fly to a named building and stop in front of it */
  function visit(p) {
    const a = p.from != null ? Math.PI - p.from * Math.PI / 180 : p.shaped ? Math.PI - 215 * Math.PI / 180 : Math.atan2(pos.x - p.x, pos.z - p.z), look = lookOf(p, [Math.sin(a), Math.cos(a)]), b = front(look), u = stand(b), c = Math.cos(b.a), n = Math.sin(b.a);
    const x = p.x + (look.f[0] * c - look.f[1] * n) * u, z = p.z + (look.f[1] * c + look.f[0] * n) * u, [lng, lat] = toLngLat(x, z);
    go({ id: `p:${p.lng},${p.lat}`, kind: 'place', label: ar ? p.ar : p.en, color: '#7FD6A0', lng, lat, x, z, look, of: p, alt: mix(b.mid, b.y, u / b.R), quick: true });
  }
  /** Stop in the air: wings thrown open, at rest within about a second at any speed. It ends as far on as that takes (a quarter of a second's flight), or right here if a building stands there. */
  function halt() { if (mode === 'perch') { stay = true; return; } /* stays on the roof until steered */ if (mode === 'hold' && goal.kind === 'stop') return; let k = mode === 'hold' ? 0 : 1 / STOP; for (const s of [0.5, 1]) if (heightAt(pos.x + vel.x * k * s, pos.z + vel.z * k * s) + 5 > pos.y + Math.min(0, vel.y * k * s)) k = 0; const x = pos.x + vel.x * k, z = pos.z + vel.z * k, [lng, lat] = toLngLat(x, z); arrive({ id: 'stop', kind: 'stop', label: '', color: '#D4AF61', lng, lat, x, z, alt: Math.max(pos.y + Math.max(vel.y, -20) * k, 6) }); }
  function resumeFrom() { if (mode === 'hold') { speed = 20; pitch = 0.25; } holdT = 0; }
  function release() { launch(); if (mode === 'hold') { quiet = time + 6; last = goal ?? aim; setOutline(null); if (!face) yaw = Math.atan2(camera.position.x - pos.x, camera.position.z - pos.z); } /* go on the way one is looking */ resumeFrom(); goal = null; mode = 'free'; on.goal?.(null); }
  /** above the roofs around the spot, so the plot and its street are in view */
  const perch = (t) => Math.max(roofAt(t.x, t.z), heightAt(t.x, t.z), 12);
  /** in front of an ad's building, far enough to see its whole face and high enough to look over what stands between */
  let face = null, faceT = 0, spin = 0, lift = 0, quiet = 0;
  /** how far from the building the falcon waits: always close enough to the eye to be seen */
  const stand = (b) => Math.max(b.R * 0.56, b.R - 42);
  function front(h) {
    const v = Math.tan((W > H ? 50 : 60) * Math.PI / 360), wide = h.open ? Math.max(v * W / H, v * 0.85) * 0.9 : v * W / H * (W > 700 ? 0.5 : 0.86), R = h.D / 2 + clamp(Math.max((h.W * 0.5 + 2) / wide, (h.top * 0.62) / (v * 0.72)), 24, h.far ?? 95), mid = h.top * 0.46; let best = null;
    for (const a of [0.42, -0.42, 0.15, -0.15, 0.75, -0.75]) {
      // the roofs between the eye and the front: from its middle and both ends, at rest and where the eye sways to while the falcon waits; it stays still where swaying would put a neighbour in the way
      const way = (a) => [h.f[0] * Math.cos(a) - h.f[1] * Math.sin(a), h.f[1] * Math.cos(a) + h.f[0] * Math.sin(a)], sway = 0.16 * Math.min(1, 95 / R), roofs = [], L = R - h.D / 2 - 3;
      for (const e of [a - sway, a, a + sway]) for (const u of [-0.45, 0, 0.45]) { const d = way(e); for (let i = 1; i <= 12; i++) { const w = i / 12, q = h.D / 2 + 3 + L * w, k = u * h.W * (1 - w); roofs.push([w, e === a ? 1 : 0, roofAt(h.c[0] + d[0] * q - h.f[1] * k, h.c[1] + d[1] * q + h.f[0] * k)]); } }
      let y = h.over ? h.top + h.over : Math.max(h.top * 0.62, 7, h.open ? (R - 70) * 0.36 : 0);
      for (let k = 0; k < 12; k++, y += 4) {
        let hid = 0, off = 0; for (const [w, rest, r] of roofs) if (r + 1.5 > mix(h.top * 0.25, y, w)) { const n = w > 0.75 ? 2 : 1; if (rest) hid += n; else off += n; } // a roof right under the eye hides the most
        const cost = y + Math.abs(a) * 5 + hid * 3; if (!best || cost < best.cost - 0.5) best = { cost, a, y, R, mid, h, sway: off > hid * 2 ? 0.03 : sway }; if (!hid) break;
      }
    }
    return best;
  }
  function arrive(t) { homes.ready(t); face = null; faceT = spin = lift = 0; mode = 'hold'; goal = aim = t; holdT = 0; arrivedAt = t.kind === 'stop' ? t.alt - 12 : perch(t); orbit = Math.atan2(camera.position.x - t.x, camera.position.z - t.z); on.arrive?.(t); }

  const STOP = 4; let slow_ = 0; // how hard the brake holds, and how far the wings are thrown open for it
  function steer(dt) {
    if (mode === 'perch') { if (started) sitT += dt; if ((sitT > SIT && !stay) || Math.hypot(input.x, input.y) > 0.2 || input.boost) launch(); else return; }
    let tx, ty, want; const k = Math.hypot(input.x, input.y) > 0.45; if (k && mode === 'auto') { mode = 'free'; goal = null; on.goal?.(null); } // a light touch does not break off a flight
    if (mode === 'hold') { const w = input.x * dt * clamp(60 / (face?.R ?? 60), 0.12, 0.9); spin -= w; orbit -= w; lift = clamp(lift + input.y * dt * 0.35 * (face?.R ?? 40), face ? -face.y * 0.6 : -4, (face?.R ?? 40) * 0.9); }
    if (mode === 'hold') {
      // over the plot: slow, wings beating, feet down
      holdT += dt; if (goal.kind !== 'stop') arrivedAt = mix(arrivedAt, perch(goal), ease(1.5, dt)); const e = ease(goal.kind === 'stop' ? STOP : 1.7, dt);
      if (time > faceT) { faceT = time + (face ? 2 : 0.4); // looked at again, as more buildings may have come up in between
        const h = goal.of ? lookOf(goal.of, goal.look.f) : homes.at(goal.id); if (h) face = front(h); }
      if (face) { const { h, y, R, mid } = face, a = face.a + spin + Math.sin(holdT * 0.16) * face.sway, s = face.a > 0 ? -1 : 1, u = stand(face), v = Math.min(h.W * 0.34, 8, (R - u) * Math.tan((W > H ? 25 : 30) * Math.PI / 180) * W / H * (W > 700 ? 0.36 : 0.5)) * s, fx = h.f[0], fz = h.f[1], c = Math.cos(a), n = Math.sin(a), dx = fx * c - fz * n, dz = fz * c + fx * n; tmp.set(h.c[0] + dx * u - dz * v, mix(mid, y + lift, u / R) + (R - u) * (W > H ? 0.19 : 0.11), h.c[1] + dz * u + dx * v); tmp.y = Math.max(tmp.y, heightAt(tmp.x, tmp.z) + 4); tmp.x += Math.sin(time * 0.6) * 0.5; tmp.y += Math.sin(time * 1.1) * 0.4; if (heightAt(pos.x, pos.z) + 3 > pos.y) tmp.set(pos.x, heightAt(pos.x, pos.z) + 6, pos.z); }
      else tmp.set(goal.x + Math.sin(time * 0.6) * 0.7, arrivedAt + 12 + Math.sin(time * 1.1) * 0.5, goal.z + Math.cos(time * 0.5) * 0.7); vel.subVectors(tmp, pos).multiplyScalar(e / Math.max(dt, 1e-3)).clampLength(0, 90); pos.addScaledVector(vel, dt); speed = mix(speed, vel.length(), 0.2);
      yaw += dt * 0.05; pitch = mix(pitch, 0.42, e); roll = mix(roll, Math.sin(time * 0.9) * 0.06, e); q.slerp(qa.setFromEuler(eul.set(pitch, yaw, roll)), ease(5, dt)); return;
    }
    if (mode === 'auto') {
      const dx = goal.x - pos.x, dz = goal.z - pos.z, d = Math.hypot(dx, dz), dir = Math.atan2(-dx, -dz); let dy = dir - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); tx = clamp(-dy * 1.9, -1, 1);
      const alt = Math.max(clamp(d * 0.17 + 16, 20, 150), goal.alt ?? 0); ty = clamp((alt - pos.y) / 45, -0.75, 0.7); want = d > 900 ? 92 : goal.quick ? clamp(d * 0.28 + 14, 16, 92) : clamp(d * 0.17 + 14, 16, 84); if (Math.abs(dy) > 0.9) want = Math.min(want, 34);
      if (d < 600) homes.ready(goal); if (d < 30) { arrive(goal); return; }
    } else { tx = input.x; ty = input.y; want = input.boost ? 92 : 8 + 84 * input.gas; want -= pitch * Math.min(30, want * 0.8); }
    // beside a tall tower, not through it
    if (!(goal && Math.hypot(goal.x - pos.x, goal.z - pos.z) < (goal.look ? 60 : 260))) { const l = Math.hypot(vel.x, vel.z) || 1, a = marks.around(pos.x, pos.z, pos.y, vel.x / l, vel.z / l); if (a) tx = clamp(tx - a * 1.3, -1, 1); }
    // never through a building: look ahead and rise in time
    let top = 0; for (const s of [0, 0.45, 0.9, 1.5]) top = Math.max(top, heightAt(pos.x + vel.x * s, pos.z + vel.z * s) - (s > 1 ? 4 : 0)); const need = top + 7, gap = pos.y - need; if (gap < 14) ty = Math.max(ty, clamp((14 - gap) / 14, 0, 1) * 1.0 - 0.06); if (pos.y > 620) ty = Math.min(ty, -0.1); if (time < leap) ty = 0.22;
    roll = mix(roll, -tx * 0.95, ease(4.8, dt)); yaw += Math.sin(roll) * dt * clamp(62 / Math.max(speed, 20), 0.85, 1.6); pitch = mix(pitch, clamp(ty, -1, 1) * 0.85, ease(3.8, dt)); slow_ = mix(slow_, clamp((speed - want) / 34, 0, 1), ease(6, dt));
    speed = mix(speed, want, ease(want > speed ? 1.4 : mode === 'auto' ? 1.2 : 2.6, dt)); q.slerp(qa.setFromEuler(eul.set(pitch, yaw, roll)), ease(9, dt)); vel.copy(FWD).applyQuaternion(q).multiplyScalar(speed); pos.addScaledVector(vel, dt); if (pos.y < need - 5 && time > leap) pos.y = mix(pos.y, need, ease(4, dt)); pos.y = Math.max(pos.y, 5);
    if (mode === 'free') {
      if (time > quiet && aim && aim !== last && Math.hypot(aim.x - pos.x, aim.z - pos.z) < 38 && pos.y < 95) { arrive(aim); return; }
      if (last && Math.hypot(last.x - pos.x, last.z - pos.z) > 160) last = null;
    }
  }
  const inset = { x: 0, y: 0 }, ins = { x: 0, y: 0 };
  function chase(dt) {
    const land = W > H, D = (land ? 8.2 : 10.2) + speed * 0.045;
    // on the roof: first seen from the street side with the building behind it, then round to look over its shoulder
    if (mode === 'perch') { const k = clamp(sitT / (SIT - 0.6), 0, 1), s = k * k * (3 - 2 * k), a = yaw + mix(-1.87, 0, s), r = mix(land ? 21 : 24, D, s); tmp.set(pos.x + Math.sin(a) * r, pos.y + mix(2.2, land ? 3.9 : 4.3, s), pos.z + Math.cos(a) * r); const u = mix(land ? -5 : -2, 9, s); tm2.set(pos.x - Math.sin(yaw) * u, pos.y + mix(-2.6, 0.9, s), pos.z - Math.cos(yaw) * u); camU.copy(FU); }
    else if (mode === 'hold' && face) { const { h, y, R, mid } = face, a = face.a + spin + Math.sin(holdT * 0.16) * face.sway, c = Math.cos(a), n = Math.sin(a); tmp.set(h.c[0] + (h.f[0] * c - h.f[1] * n) * R, y + lift, h.c[1] + (h.f[1] * c + h.f[0] * n) * R); tm2.set(h.c[0], mid, h.c[1]); camU.lerp(FU, ease(3, dt)); }
    else if (mode === 'hold') { if (goal.kind !== 'stop') orbit += dt * 0.10; const r = land ? 17 : 23; tmp.set(pos.x + Math.sin(orbit) * r, pos.y + (land ? 7.5 : 9) + lift, pos.z + Math.cos(orbit) * r); tm2.set(pos.x, pos.y - 3.5, pos.z); camU.lerp(FU, ease(3, dt)); }
    else { tmp.set(0, 0, 1).applyQuaternion(q); tmp.y = tmp.y * 0.75; tmp.normalize().multiplyScalar(D).add(pos); tmp.y += land ? 3.9 : 4.3; tm2.copy(FWD).applyQuaternion(q).multiplyScalar(9).add(pos); tm2.y += 0.9; tmp3.set(0, 1, 0).applyAxisAngle(V(0, 0, 1).applyAxisAngle(FU, yaw), roll * 0.30); camU.lerp(tmp3, ease(4, dt)).normalize(); }
    if (mode !== 'hold') { camP.addScaledVector(vel, dt * 0.85); camL.addScaledVector(vel, dt * 0.85); } // keep close at any speed, lag only in the turns
    const e = snap ? 1 : ease(mode === 'hold' ? 1.6 : 6, dt); camP.lerp(tmp, e); camL.lerp(tm2, snap ? 1 : ease(mode === 'hold' ? 3 : 9, dt)); snap = false; camP.y = Math.max(camP.y, heightAt(camP.x, camP.z) + 2.5, 3);
    camera.position.copy(camP); camera.up.copy(camU); camera.lookAt(camL); const f = (land ? 50 : 60) + clamp((speed - 36) * 0.22, -3, 13); if (Math.abs(camera.fov - f) > 0.02) camera.fov = mix(camera.fov, f, ease(3, dt));
    ins.x = mix(ins.x, inset.x, ease(4, dt)); ins.y = mix(ins.y, inset.y, ease(4, dt)); if (Math.abs(ins.x) + Math.abs(ins.y) > 1) camera.setViewOffset(W, H, ins.x, ins.y, W, H); else camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
  /* ----- measuring: the picture of the ground from straight above, north up, with nothing standing on it ----- */
  let ruler = null, wasHour = null; const seenBy = camera.layers.mask;
  function above() { const h = ruler.mpp * H / 2 / Math.tan(15 * Math.PI / 180); camera.clearViewOffset(); camera.fov = 30; camera.up.set(0, 0, -1); camera.position.set(ruler.x, h, ruler.z); camera.lookAt(ruler.x, 0, ruler.z); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }
  function setRuler(v) {
    if (v && !ruler) { ruler = v; camera.layers.set(3); bird.root.visible = false; tags.style.display = 'none'; roads.lanes.show(false); city.fine(true); tCity = 0; wasHour = live ? 'now' : asked; live = false; sky.set('day'); fit(); post.reset(); }
    else if (!v && ruler) { ruler = null; camera.layers.mask = seenBy; bird.root.visible = true; tags.style.display = ''; roads.lanes.show(true); city.fine(false); live = wasHour === 'now'; sky.set(wasHour); snap = snapped = true; ins.x = inset.x; ins.y = inset.y; ms.length = 0; fit(); post.reset(); }
    else ruler = v;
  }
  const FU = V(0, 1, 0), tmp3 = V();
  function wings(dt) {
    if (mode === 'perch') { bird.update(dt, { flap: 0, tuck: 1, sit: 1, legs: 1, pitch, air: 0.04, moon: clamp((2 - sky.hour.el) / 6, 0, 1) * 0.12 }); bird.root.position.copy(pos); bird.root.quaternion.copy(q); return; }
    const hold = mode === 'hold', gain = (speed - spd) / Math.max(dt, 1e-3); spd = speed; power = mix(power, hold ? 0 : clamp(vel.y / 14, -1, 1.2) + clamp(gain / 16, -1, 1) + Math.abs(roll) * 0.35, ease(5, dt));
    // beats in bursts with glides between them; without a pause where it climbs, gains speed or turns hard
    flapT -= dt; if (flapT < 0) { beat = !beat; flapT = beat ? (hold ? 1.6 : 1.1) + Math.random() * 1.5 : hold ? 0.35 + Math.random() * 0.5 : 0.9 + Math.random() * 1.9; }
    const dive = clamp((-pitch - 0.30) * 2.2 + (speed - 80) / 50, 0, 1), d = goal && !hold ? Math.hypot(goal.x - pos.x, goal.z - pos.z) : 1e9, brake = hold ? (holdT < 1.4 ? 0.95 : beat ? 0.72 : 0.5) : Math.max(mode === 'free' ? slow_ : 0, clamp(1 - (d - 40) / 170, 0, 0.8));
    const flap = time < leap ? 1 : hold ? (holdT < 1.4 ? 0.95 : beat ? 0.62 : 0.10) : clamp((power > 0.38 ? 0.40 + power * 0.5 : beat && power > -0.25 ? 0.46 : 0.02) + brake * 0.6 - dive * 1.2, 0.02, 1);
    bird.update(dt, { flap, tuck: hold ? 0 : clamp(Math.max(dive * 0.92, flap < 0.1 ? clamp((speed - 34) / 60, 0, 1) * 0.30 : 0), 0, 1) * (1 - brake), brake, legs: hold ? 1 : clamp((brake - 0.35) * 2, 0, 1), bank: clamp(roll, -1, 1), pitch, air: hold ? 0.12 : clamp(speed / 92, 0, 1), moon: clamp((2 - sky.hour.el) / 6, 0, 1) * 0.12 });
    bird.root.position.copy(pos); bird.root.quaternion.copy(q);
  }

  /* ----- what the falcon could aim at ----- */
  function scan() {
    nameScan();
    const f = tmp.copy(FWD).applyQuaternion(q); near = [];
    for (const t of all) { const dx = t.x - pos.x, dz = t.z - pos.z, d = Math.hypot(dx, dz); if (d < 2600) { t.d = d; t.a = d < 1 ? 0 : Math.acos(clamp((dx * f.x + dz * f.z) / d / Math.max(0.2, Math.hypot(f.x, f.z)), -1, 1)); near.push(t); } }
    near.sort((a, b) => a.d - b.d);
    if (mode === 'free') { let best = null, s = Infinity; for (const t of near) if (t !== last && t.a < 0.6 && t.d < 1500) { const v = t.d * (1 + t.a * 3.2) * (t === aim ? 0.72 : 1); if (v < s) { s = v; best = t; } } if (best !== aim) { aim = best; on.aim?.(aim); } }
    // a beam on each, thinned out so they never crowd
    const cells = new Set(), show = []; if (aim) show.push(aim); for (const t of near) { if (show.length >= BMAX) break; if (t === aim) continue; const g = t.d < 500 ? 45 : t.d < 1200 ? 110 : 230, k = `${g}|${Math.round(t.x / g)}|${Math.round(t.z / g)}`; if (cells.has(k)) continue; cells.add(k); show.push(t); }
    show.forEach((t, i) => { const on_ = t === aim, w = mode === 'hold' && (on_ || Math.hypot(t.x - pos.x, t.z - pos.z) < 45) ? 0 : on_ ? 5 : 1.6 + t.d * 0.0016, h = on_ ? 190 : 85; M.compose(tmp3.set(t.x, 0, t.z), I4, tm2.set(w, h, w)); beams.setMatrixAt(i, M); const c = COL.set(t.color || '#D4AF61'); beamC.setXYZW(i, c.r, c.g, c.b, on_ ? 2.6 : 0.8); }); beams.count = show.length; beams.instanceMatrix.needsUpdate = beamC.needsUpdate = true; tagged = show;
  }
  const M = new THREE.Matrix4(), I4 = new THREE.Quaternion(), COL = new THREE.Color(); let tagged = [];
  const onScreen = (x, y, z, out) => { tmp3.set(x, y, z).project(camera); out[0] = tmp3.x; out[1] = tmp3.y; return tmp3.z < 1; };
  function label() {
    const used = []; let n = 0; const r = host.getBoundingClientRect();
    for (const t of tagged) {
      if (n >= pool.length) break; const on_ = t === aim; if (mode === 'hold' && on_) continue; if (!on_ && t.d > 1500) continue; const dd = Math.hypot(t.x - pos.x, t.z - pos.z); if (goal && on_ && dd < 150) continue; // about to land: the label would hide the falcon
      if (mode === 'hold' && dd < 130) continue; // nothing in front of the building looked at
      tmp3.set(t.x, on_ ? clamp(dd * 0.10, 16, 60) : 34, t.z).project(camera); if (tmp3.z > 1 || Math.abs(tmp3.x) > 0.96 || tmp3.y > 0.72 || tmp3.y < -0.72) continue; const x = (tmp3.x * 0.5 + 0.5) * r.width, y = (0.5 - tmp3.y * 0.5) * r.height;
      if (!on_ && (used.some((u) => Math.abs(u[0] - x) < 118 && Math.abs(u[1] - y) < 46) || (Math.abs(x - r.width / 2) < 105 && Math.abs(y - r.height * 0.56) < 60))) continue; used.push([x, y]);
      const b = pool[n++], key = `${t.id}|${on_}`; if (b._k !== key) { b._k = key; b._t = t; b.className = `ftag${on_ ? ' on' : ''}`; b.style.setProperty('--c', t.color || '#D4AF61'); b.replaceChildren(Object.assign(document.createElement('b'), { textContent: t.label }), Object.assign(document.createElement('span'), { textContent: t.sub || '' }), Object.assign(document.createElement('i'), {})); }
      b.lastChild.textContent = on_ ? (dd > 950 ? `${(dd / 1000).toFixed(1)} ${units.km}` : `${Math.round(dd / 10) * 10} ${units.m}`) : ''; b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; b.hidden = false;
    }
    for (let i = n; i < pool.length; i++) pool[i].hidden = true;
    let w = 0; for (const p of named) {
      if (w >= words.length) break; tmp3.set(p.x, p.h, p.z).project(camera); if (tmp3.z > 1 || Math.abs(tmp3.x) > 0.86 || tmp3.y > (p.shaped ? 1.6 : 0.7) || tmp3.y < -0.45) continue; const x = (tmp3.x * 0.5 + 0.5) * r.width, y = (0.5 - Math.min(tmp3.y, 0.62) * 0.5) * r.height;
      if (!(mode === 'hold' && p === goal.of) && (used.some((u) => Math.abs(u[0] - x) < 150 && Math.abs(u[1] - y) < 44) || (Math.abs(x - r.width / 2) < 90 && Math.abs(y - r.height * 0.56) < 60))) continue; used.push([x, y]); const b = words[w++], t = ar ? p.ar : p.en; if (b.textContent !== t) b.textContent = t; b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; b.hidden = false;
    }
    for (; w < words.length; w++) words[w].hidden = true;
    ways.draw(onScreen, r.width, r.height, used, time);
  }

  /* ----- the loop ----- */
  let W = 1, H = 1, shown = Math.min(devicePixelRatio || 1, 2), top = Math.min(shown, phone ? 1.35 : hi ? 1.5 : 1.25), ratio = Math.min(top, hi ? 1.5 : 1), trace = true, shadeEvery = hi ? 1 : 3, stop = false, paused = false, prev = 0, tScan = 0, tCity = 0, tHud = 0, slow = 0, frames = 0, sum = 0, started = false, raf = 0, before = 0, held = 0, wasS = 0, wasW = 0, wasH = 0; const ms = [];
  const low = phone ? 0.85 : hi ? 0.8 : 0.7; // showing at the full size of the screen costs about 2 ms, so that is never given up
  function fit() { W = Math.max(2, host.clientWidth); H = Math.max(2, host.clientHeight); const want = ruler ? Math.min(devicePixelRatio || 1, 2) : shown, s = Math.min(want, Math.max(1, Math.sqrt(4.2e6 / (W * H)))), r = Math.min(ruler ? 1.5 : ratio, s); U.uPx.value = r / s; if (s !== wasS || W !== wasW || H !== wasH) { wasS = s; wasW = W; wasH = H; renderer.setPixelRatio(s); renderer.setSize(W, H); } post.size(Math.round(W * r) & ~1, Math.round(H * r) & ~1, Math.round(W * s), Math.round(H * s)); camera.aspect = W / H; }
  const ro = new ResizeObserver(fit); ro.observe(host);
  function frame(now) {
    if (stop) return; raf = requestAnimationFrame(frame); const raw = (now - prev) / 1000; prev = now; if (paused) return; const dt = clamp(raw, 0.001, 0.06); time += dt; U.uTime.value = time; renderer.info.reset();
    if (ruler) above(); else { steer(dt); chase(dt); wings(dt); } city.step();
    if (time > tCity) { tCity = time + 0.3; marks.update(pos.x, pos.z); homes.update(pos.x, pos.z, hi ? 700 : 520); const l = Math.hypot(vel.x, vel.z) || 1; city.update(pos.x, pos.z, mode === 'hold' ? 0 : vel.x / l, mode === 'hold' ? 0 : vel.z / l); }
    if (time > tScan) { tScan = time + 0.25; scan(); ways.scan(pos, onScreen, camera.position, mode === 'hold' && !!goal && goal.kind !== 'stop' && goal.kind !== 'place'); }
    roads.update(pos.x, pos.z, dt, time);
    const shade = frames % shadeEvery === 0 || frames < 5; // never the shadows and a side of the mirror in one frame: every frame then takes about as long
    U.uStep.value = frames % 16; if (frames > 3 && !ruler && (hi || !shade || snapped)) { if (!trace3.step(pos, dt, city.count, snapped) || snapped) mirror.step(pos, dt, snapped); snapped = false; }
    // the shadow map follows the falcon in whole steps, so shadow edges stay still
    if (light.visible) { const s = SR * 2 / SM * 8, f = tmp.copy(FWD).applyQuaternion(q); const cx = Math.round((pos.x + f.x * SR * 0.55) / s) * s, cz = Math.round((pos.z + f.z * SR * 0.55) / s) * s; light.target.position.set(cx, 0, cz); light.position.copy(sky.dir).multiplyScalar(1300).add(light.target.position); }
    bird.shade(shade); if (shade) renderer.shadowMap.needsUpdate = true;
    if (live && time > tSky) { tSky = time + 240; if (time > 5) sky.set('now'); } // the sun moves a degree in four minutes
    beamM.uniforms.k.value = (0.55 - 0.32 * U.uNight.value) / sky.hour.exposure;
    post.render(scene, camera, { exposure: sky.hour.exposure, sunDir: sky.dir, sunUp: sky.hour.el > -0.3, bird: pos, reach: 0.86 * SCALE, time, trace: trace && !ruler }); if (!ruler) label();
    // hold the frame rate by drawing fewer dots, never by dropping things from the city
    if (raw < 0.5 && !ruler) { ms.push(raw * 1000); sum += raw; if (ms.length > 90) sum -= ms.shift() / 1000; } frames++;
    if (frames % 45 === 0 && ms.length >= 45 && !ruler) { const m = [...ms].sort((a, b) => a - b)[ms.length >> 1]; slow = m; if (before && m > before * 0.93) { ratio = Math.min(top, ratio / 0.86); held = Infinity; before = 0; ms.length = sum = 0; fit(); } // fewer dots did not help (a phone saving power, say): keep the sharp picture and leave it so, as each change is felt
      else if (m > 27 && ratio > low && time > held) { before = m; ratio = Math.max(low, ratio * 0.86); ms.length = 0; fit(); } else if ((before = 0, m < 17.5) && ratio < top && frames % 270 === 0) { ratio = Math.min(top, ratio * 1.1); ms.length = 0; fit(); } }
    if (time > tHud) { tHud = time + 0.2; const [lng, lat] = toLngLat(pos.x, pos.z); on.hud?.({ kmh: Math.round(speed * 3.6), alt: Math.round(pos.y), lng, lat, mode: mode === 'perch' ? 'hold' : mode, dist: goal ? Math.round(Math.hypot(goal.x - pos.x, goal.z - pos.z)) : null, head: ((-yaw * 180 / Math.PI) % 360 + 360) % 360, ...ways.under(pos.x, pos.z, mode === 'hold') }); }
    if (!started) { const s = city.state; if (warmed && shade) warmed++; // seen by the picture and by the shadows
      if ((s.near && s.ready >= s.near * 0.7 && !s.queue && roads.streets.ready && warmed > 3) || now - wake > 25000) { started = true; warm.visible = false; warmed = 9; if (!goal) begin(); on.ready?.(); } }
  }
  let live = (start.hour || 'now') === 'now', asked = start.hour || 'now', tSky = 240; sky.set(start.hour || 'now'); fit(); begin(); warmUp(); wake = prev = performance.now(); raf = requestAnimationFrame(frame);
  renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop = true; on.lost?.(); });
  return {
    homeOf: (id) => homes.of(id), ruler(v) { if (!v) setRuler(null); else { const [x, z] = toWorld(v.lng, v.lat); setRuler({ x, z, mpp: v.mpp }); } }, go, release, setOutline, input, places, visit, halt,
    setTargets(l, every = l) { const put = (t) => { const [x, z] = toWorld(t.lng, t.lat); return { ...t, x, z }; }, map = new Map(every.map((t) => [t.id, put(t)])); all = l.map((t) => map.get(t.id) ?? put(t)); homes.set(every === l ? all : [...map.values()], city.roofAt, city.known); if (mode === 'free') aim = null; tScan = 0; },
    get aim() { return aim; }, next() { const l = near.filter((t) => t !== aim && t !== last && t.d > 60); const t = l.sort((a, b) => a.d * (1 + a.a) - b.d * (1 + b.a))[0]; if (t) go(t.id); else if (all.length) go(all.reduce((a, b) => (Math.hypot(a.x - pos.x, a.z - pos.z) < Math.hypot(b.x - pos.x, b.z - pos.z) && a !== aim ? a : b)).id); },
    setHour(h) { asked = h; if (ruler) { wasHour = h; return; } live = h === 'now'; tSky = time + 240; sky.set(h); post.reset(); snapped = true; }, setInset(x, y) { inset.x = x; inset.y = y; }, pause(v) { paused = v; prev = performance.now(); },
    here() { return toLngLat(pos.x, pos.z); }, landHere() { const [lng, lat] = toLngLat(pos.x, pos.z); const t = { id: `spot:${lng.toFixed(6)},${lat.toFixed(6)}`, kind: 'spot', lng, lat, x: pos.x, z: pos.z, label: '', color: '#D4AF61' }; arrive(t); },
    setTrade: ways.setTrade, stats: () => ({ ms: slow, ratio, shown, trace, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, W, H, ...city.state, pos: pos.toArray(), mode, speed, ...renderer.info.memory }), debug: { ways, roads, camera, scene, renderer, pos, bird, sky, post, mirror, place, SCALE, marks, city, homes, U, targets: () => all },
    dispose() { stop = true; cancelAnimationFrame(raf); ro.disconnect(); city.dispose(); marks.dispose(); homes.dispose(); roads.dispose(); bird.dispose(); post.dispose(); mirror.dispose(); trace3.dispose(); U.uPbr.value.dispose(); sky.dispose(); setOutline(null); scene.remove(warm); warm.children.forEach((o) => o.dispose?.()); warmG.dispose(); beamG.dispose(); beamM.dispose(); fenceM.dispose(); renderer.dispose(); renderer.domElement.remove(); pool.forEach((b) => b.remove()); words.forEach((b) => b.remove()); },
  };
}
