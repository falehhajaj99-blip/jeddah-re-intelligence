import * as THREE from 'three';
import { toWorld, hash, clamp } from './geo.js';

/**
 * Every street of the neighbourhoods. Their courses are OpenStreetMap's (public/geo/jeddah-lanes.bin). It gives no widths, so those are estimates from the room between the houses;
 * the surface, the pavements, the parked cars and the small lamps are typical of the city, not a survey of one street.
 * The streets around the falcon are drawn as a map of distances to the nearest kerb. The ground reads that map and lays asphalt, kerb and paving by it, so junctions join by themselves.
 */
export const laneUniforms = () => ({ uLane: { value: null }, uLaneAt: { value: new THREE.Vector4(0, 0, 1, 0) }, uTurn: { value: 0 } });

/** lane(): x metres inside the kerb (below 0: outside), y half the width of the carriageway, z 1 beside a street with pavements, w 1 on a way for walking.
    tarmac(): asphalt bleached by the sun, with its patches, tar lines, oil, covers and drifts of sand. damp: how much of a mirror it is. */
export const LANE_PARS = /* glsl */`uniform sampler2D uLane;uniform vec4 uLaneAt;uniform float uTurn;
float sq2(float x){return x*x;}
float th(vec2 p){vec3 q=fract(mod(p,4096.).xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float tn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(th(i),th(i+vec2(1,0)),f.x),mix(th(i+vec2(0,1)),th(i+vec2(1,1)),f.x),f.y);}
vec4 lane(vec2 p){vec2 q=(p-uLaneAt.xy)/uLaneAt.z+.5;vec2 e=abs(q-.5);if(uLaneAt.w<.5||max(e.x,e.y)>.495)return vec4(-64.,0.,0.,0.);return textureLod(uLane,q,0.);}
float laneIn(vec2 p){vec2 e=abs(p-uLaneAt.xy)/uLaneAt.z;return uLaneAt.w*smoothstep(.49,.42,max(e.x,e.y));}
vec3 tarmac(vec2 p,float d,float hw,float px,out float damp,out float ro){
  float fine=1.-smoothstep(.012,.06,px),big=tn(p*.043),mid=tn(p*.31+7.),sm=tn(p*1.9+3.);
  vec3 c=vec3(.150,.147,.142)*(.76+.38*big)*(.86+.26*mid)*(.93+.14*sm);
  if(fine>.0)c*=1.+fine*(th(floor(p*42.))-.5)*.55;                                             /* the stones in it */
  float w_=max(px*.18,.004),pt=tn(p*.115+31.)*.72+tn(p*.47+11.)*.28,pat=smoothstep(.635-w_,.635+w_,pt);c=mix(c,vec3(.082,.082,.084)*(.85+.3*sm),pat*.72);      /* a trench filled in, a newer piece */
  if(px<.25){vec2 q=p+(vec2(tn(p*.8),tn(p*.8+9.))-.5)*1.7;float cr=min(abs(tn(q*.33+50.)-.5),abs(tn(q*.55+80.)-.47)+.012*step(.5,big));c*=1.-.62*smoothstep(.0085+px*.03,.002,cr)*(1.-smoothstep(.04,.25,px))*smoothstep(.35,.6,big);} /* cracks closed with tar */
  float t=max(hw-d,0.),trk=hw>.5?exp(-sq2((abs(t-hw*.48)-.78)/.34)):0.;c*=1.-.17*trk;c*=1.-.14*exp(-sq2((t-hw*.48)/.35))*step(.5,hw)*sm;
  float oil=smoothstep(.70,.86,tn(p*.9+17.))*smoothstep(.55,.8,tn(p*.21+61.));c*=1.-.45*oil;
  vec2 g=p/31.,i=floor(g);vec2 m=(fract(g)-.2-.6*vec2(th(i+3.),th(i+8.)))*31.;float r=length(m);if(px<.2&&d>.9){float disc=smoothstep(.36,.33,r);c=mix(c,vec3(.085,.08,.075)*(.75+.5*step(.5,fract(m.x*9.))*step(.5,fract(m.y*9.))),disc);c*=1.-.6*smoothstep(.05,.02,abs(r-.38));}
  float sand=d<1.5?smoothstep(1.5,.0,d)*smoothstep(.25,.75,tn(p*.42+5.)*.7+sm*.3):0.;c=mix(c,vec3(.33,.265,.19)*(.85+.3*sm),sand*.62);
  damp=clamp(smoothstep(.40,.62,tn(p*.062+3.)*.60+tn(p*.27+21.)*.30+sm*.10)+.34*trk+.25*oil+.18*pat,0.,1.)*(1.-sand*.8);
  c*=1.-.34*damp;ro=mix(.46,.075,smoothstep(.1,.95,damp))+.03*sm+.3*sand;return c;}
/* paving stones: three common patterns, one to a stretch of street */
vec3 paving(vec2 p,float px){float k=th(floor(p/83.)+2.);float s=k<.4?.4:.24;vec2 q=mat2(.95,.31,-.31,.95)*p/vec2(s,s*(k<.4?1.:.5));q.x+=.5*mod(floor(q.y),2.);vec2 f=abs(fract(q)-.5);
  float far=smoothstep(.05,.2,px),j=smoothstep(.46,.49,max(f.x,f.y))*(1.-far),one=mix(th(floor(q)),.5,far);vec3 a=k<.4?vec3(.40,.375,.335):k<.7?vec3(.36,.30,.245):vec3(.33,.225,.18),b=k<.4?vec3(.34,.325,.30):vec3(.42,.385,.33);
  vec3 c=mix(a,b,step(.72,one)*(1.-far)+.28*far)*(.86+.24*one)*(1.-.45*j);return c*(.76+.34*tn(p*.23))*(.88+.22*tn(p*1.7));}`;

/** a reflected ray leaves a rough street a little to either side, another way in every frame: laid over each other they give the long soft streaks of real asphalt */
export const GLINT = /* glsl */`{vec2 g_=gl_FragCoord.xy+uTurn*5.588238;float a_=fract(52.9829189*fract(dot(g_,vec2(.06711056,.00583715))))*6.2831853,b_=th(g_+uTurn*1.7);r_m=normalize(r_m+vec3(cos(a_),.0,sin(a_))*sqrt(b_)*roughnessFactor*roughnessFactor*.55);r_m.y=max(r_m.y,.006);}`;

/** a film of damp and polish mirrors more than the stones under it */
export const FILM = 'material.specularColor=mix(material.specularColor,vec3(.13),wet_*wet_);';

const CELL = 200, REACH = 52;
export function createLanes({ renderer, scene, U, hi, url, roofAt, known, covers = () => false, kit }) {
  const N = hi ? 2048 : 1024, SIZE = hi ? 1500 : 1000, T = U.lane, cells = new Map(), set = new Map(); let ready = false, at = null;
  const rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const cell = (i, j) => { const k = `${i}/${j}`; let c = cells.get(k); if (!c) cells.set(k, c = { k, i, j, seg: [] }); return c; };
  if (url) fetch(url).then((r) => r.arrayBuffer()).then(async (b) => {
    const d = new DataView(b); let o = 4; const n = d.getUint32(0, true);
    for (let w = 0; w < n; w++) {
      const c = d.getUint8(o), k = d.getUint8(o + 1), hw = d.getUint8(o + 2) / 20; let x = d.getInt32(o + 4, true), y = d.getInt32(o + 8, true), p = toWorld(x / 1e6, y / 1e6), len = 0; o += 12;
      for (let i = 1; i < c; i++, o += 4) { x += d.getInt16(o, true); y += d.getInt16(o + 2, true); const q = toWorld(x / 1e6, y / 1e6), l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > 0.05) { cell(Math.floor((p[0] + q[0]) / 2 / CELL), Math.floor((p[1] + q[1]) / 2 / CELL)).seg.push([p[0], p[1], q[0], q[1], hw, k, w, len]); len += l; } p = q; }
      if (w % 700 === 699) await new Promise((r) => setTimeout(r)); // a little at a time, so that the flight never stops for it
    }
    ready = true;
  }).catch(() => {});

  /* ----- the map of distances ----- */
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  let room = 4096, ab = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4), wk = new THREE.InstancedBufferAttribute(new Float32Array(room * 2), 2); const hang = () => { ab.setUsage(THREE.DynamicDrawUsage); wk.setUsage(THREE.DynamicDrawUsage); g.setAttribute('ab', ab); g.setAttribute('wk', wk); }; hang();
  const m = new THREE.ShaderMaterial({ uniforms: { at: { value: new THREE.Vector3() } }, depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `attribute vec4 ab;attribute vec2 wk;uniform vec3 at;varying vec2 p;varying float L;varying vec2 k;void main(){vec2 d=ab.zw-ab.xy;L=length(d);d/=L;float r=wk.x+${REACH.toFixed(1)};p=vec2(position.x>0.?L+r:-r,position.y*r);k=wk;vec2 w=ab.xy+d*p.x+vec2(-d.y,d.x)*p.y;gl_Position=vec4((w-at.xy)/at.z*2.,0.,1.);}`,
    fragmentShader: `varying vec2 p;varying float L;varying vec2 k;void main(){float e=k.x-length(vec2(max(max(-p.x,p.x-L),0.),p.y));gl_FragColor=vec4(e,k.x*step(-2.,e),step(k.y,.5)*step(-5.,e),step(2.5,k.y)*step(-2.,e));}` });
  const mesh = new THREE.Mesh(g, m), own = new THREE.Scene(), cam = new THREE.Camera(); mesh.frustumCulled = false; own.add(mesh);
  function draw(x, z) {
    const R = SIZE / 2 + REACH + 60, near = []; for (let j = Math.floor((z - R) / CELL); j <= Math.floor((z + R) / CELL); j++) for (let i = Math.floor((x - R) / CELL); i <= Math.floor((x + R) / CELL); i++) { const c = cells.get(`${i}/${j}`); if (c) near.push(...c.seg); }
    if (near.length > room) { room = near.length * 1.5 | 0; g.dispose(); ab = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4); wk = new THREE.InstancedBufferAttribute(new Float32Array(room * 2), 2); hang(); }
    near.forEach((s, i) => { ab.array.set(s.slice(0, 4), i * 4); wk.array[i * 2] = s[4]; wk.array[i * 2 + 1] = s[5]; }); ab.needsUpdate = wk.needsUpdate = true; g.instanceCount = near.length;
    m.uniforms.at.value.set(x, z, SIZE); const was = renderer.getRenderTarget(), nu = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false; const auto = renderer.autoClear, gl = renderer.getContext(); renderer.autoClear = false; renderer.setRenderTarget(rt); renderer.state.buffers.color.setMask(true); gl.clearBufferfv(gl.COLOR, 0, [-64, 0, 0, 0]); renderer.render(own, cam); renderer.setRenderTarget(was); renderer.autoClear = auto; renderer.shadowMap.needsUpdate = nu;
    T.uLane.value = rt.texture; T.uLaneAt.value.set(x, z, SIZE, 1);
  }

  /* ----- what stands beside the kerb: decoration, set out from the course of the street ----- */
  const MAX = hi ? 460 : 200, LAMPS = hi ? 180 : 100, R = hi ? 340 : 220, P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
  const stillG = kit.carG.clone(), l0 = stillG.attributes.aL.array; for (let i = 0; i < l0.length; i++) if (l0[i] > 1.5) l0[i] = 0; // no lights on a parked car
  const mk = (geo, mat, n, shadow, order) => { const o = new THREE.InstancedMesh(geo, mat, n); o.count = 0; o.castShadow = shadow; o.layers.set(2); o.frustumCulled = false; if (order) o.renderOrder = order; scene.add(o); return o; };
  const cars = mk(stillG, kit.carM, MAX, true), lamps = mk(kit.lampG, kit.lampM, LAMPS, false), pools = mk(kit.poolG, kit.poolM, LAMPS, false, 2); for (let i = 0; i < MAX; i++) cars.setColorAt(i, kit.PAINT[0]);
  const off = (x, z, s) => { const dx = s[2] - s[0], dz = s[3] - s[1], t = clamp(((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(s[0] + dx * t - x, s[1] + dz * t - z) - s[4]; };
  function* furnish(c) { // stops after every piece of street, so that it can be spread over many frames
    const car = [], lamp = [], all = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const n = cells.get(`${c.i + i}/${c.j + j}`); if (n) all.push(...n.seg); }
    for (const s of c.seg) {
      if (s[5] > 1) continue; yield; const L = Math.hypot(s[2] - s[0], s[3] - s[1]), dx = (s[2] - s[0]) / L, dz = (s[3] - s[1]) / L, a = Math.atan2(-dx, -dz), mx = (s[0] + s[2]) / 2, mz = (s[1] + s[3]) / 2, by = all.filter((q) => q[6] !== s[6] && Math.hypot((q[0] + q[2]) / 2 - mx, (q[1] + q[3]) / 2 - mz) < (L + Math.hypot(q[2] - q[0], q[3] - q[1])) / 2 + 18 + s[4] + q[4]);
      const free = (x, z, gap) => !by.some((q) => off(x, z, q) < gap) && roofAt(x, z) < 1 && !covers(x, z);
      if (s[5] === 1) { // the aisle of a car park: cars stand nose in on both sides, where there is open ground beside it
        for (let u = Math.ceil(s[7] / 2.7) * 2.7; u < s[7] + L; u += 2.7) for (const e of [-1, 1]) { const n = Math.round(u / 2.7); if (hash(s[6], Math.floor(n / 9), e) < 0.35 || hash(s[6] + 0.7, n, e) < 0.5) continue; const w = e * (s[4] + 2.7), t = u - s[7], x = s[0] + dx * t - dz * w, z = s[1] + dz * t + dx * w; if (free(x, z, 2) && roofAt(x - dz * e * 2.6, z + dx * e * 2.6) < 1) car.push([x, z, a + e * Math.PI / 2 + (hash(n, e) < 0.3 ? Math.PI : 0) + (hash(n, s[6], 5) - 0.5) * 0.06, hash(n * 3.1, s[6], e)]); }
        continue;
      }
      for (let u = Math.ceil(s[7] / 6.4) * 6.4; u < s[7] + L; u += 6.4) for (const e of s[4] > 3.4 ? [-1, 1] : [1]) { // cars stand in twos and threes, with gaps between
        const n = Math.round(u / 6.4); if (hash(s[6], Math.floor(n / 3), e) < 0.42 || hash(s[6] + 0.3, n, e) < 0.25) continue; const w = e * (s[4] - 1.05 - 0.2 * hash(n, s[6])), t = u - s[7] + 0.8 * hash(n, e, s[6]), x = s[0] + dx * t - dz * w, z = s[1] + dz * t + dx * w;
        if (free(x, z, 4)) car.push([x, z, a + (e > 0 ? 0 : Math.PI) + (hash(n, s[6], 5) - 0.5) * 0.05, hash(n * 3.1, s[6], e)]);
      }
      for (let u = Math.ceil(s[7] / 30) * 30; u < s[7] + L; u += 30) { const e = Math.round(u / 30) % 2 ? 1 : -1, w = e * (s[4] + 0.5), t = u - s[7], x = s[0] + dx * t - dz * w, z = s[1] + dz * t + dx * w; if (free(x, z, 0.8)) lamp.push([x, z, Math.atan2(dx * e, dz * e) + Math.PI / 2 + Math.PI / 2, 0]); }
    }
    set.set(c.k, { car, lamp });
  }
  let look = 0, job = null;
  return {
    get ready() { return ready; }, cells,
    /** drawn again only once the falcon has moved on */
    step(x, z, time) {
      if (!ready) return; if (!at || Math.hypot(at[0] - x, at[1] - z) > SIZE * 0.08) { const s = SIZE / N; at = [Math.round(x / s) * s, Math.round(z / s) * s]; draw(...at); return; }
      if (job) { const t = performance.now(); while (job && performance.now() - t < 1.5) if (job.next().done) { job = null; look = 0; } }
      if (time < look) return; look = time + 0.35; const i0 = Math.floor(x / CELL), j0 = Math.floor(z / CELL), k = Math.ceil(R / CELL); const C = [], L = [];
      for (let j = j0 - k; j <= j0 + k; j++) for (let i = i0 - k; i <= i0 + k; i++) { const c = cells.get(`${i}/${j}`); if (!c) continue; let f = set.get(c.k); if (!f) { if (!job && known(i * CELL + 100, j * CELL + 100)) job = furnish(c); continue; }
        for (const q of f.car) { const d = Math.hypot(q[0] - x, q[1] - z); if (d < R) C.push([d, q]); } for (const q of f.lamp) { const d = Math.hypot(q[0] - x, q[1] - z); if (d < R * 1.3) L.push([d, q]); } }
      if (set.size > 160) for (const k of [...set.keys()].slice(0, 60)) set.delete(k);
      C.sort((a, b) => a[0] - b[0]); L.sort((a, b) => a[0] - b[0]); C.length = Math.min(C.length, MAX); L.length = Math.min(L.length, LAMPS);
      C.forEach(([, [cx, cz, a, h]], i) => { const w = 0.94 + 0.12 * h; Q.setFromAxisAngle(UP, a); cars.setMatrixAt(i, M.compose(P.set(cx, 0.04, cz), Q, S.set(w, 0.95 + 0.32 * (h > 0.6 ? h - 0.4 : 0.1), w))); cars.setColorAt(i, kit.PAINT[Math.floor(((h * 7.31) % 1) ** 1.5 * kit.PAINT.length)]); }); cars.count = C.length; cars.instanceMatrix.needsUpdate = cars.instanceColor.needsUpdate = true;
      L.forEach(([, [cx, cz, a]], i) => { Q.setFromAxisAngle(UP, a); lamps.setMatrixAt(i, M.compose(P.set(cx, 0, cz), Q, S.set(0.62, 0.68, 0.62))); pools.setMatrixAt(i, M.compose(P.set(cx + Math.cos(a) * 1.4, 0.3, cz - Math.sin(a) * 1.4), Q, S.set(0.85, 1, 0.85))); }); lamps.count = L.length; pools.count = U.uNight.value > 0.02 ? L.length : 0; lamps.instanceMatrix.needsUpdate = pools.instanceMatrix.needsUpdate = true;
    },
    /** measuring is done on the plain picture from above */
    show(v) { if (at) T.uLaneAt.value.w = v ? 1 : 0; cars.visible = lamps.visible = pools.visible = v; },
    dispose() { rt.dispose(); m.dispose(); g.dispose(); [cars, lamps, pools].forEach((o) => { scene.remove(o); o.dispose(); }); stillG.dispose(); },
  };
}
