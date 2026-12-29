import * as THREE from 'three';
import { toWorld, hash } from './geo.js';
import { withAir } from './sky.js';
import { withRelief } from './pbr.js';
import { LANE_PARS, FILM } from './lanes.js';

/** The main roads of Jeddah built as roads: carriageways with their lanes, the strip between them, service roads, flyovers and their ramps.
    Lines, lanes, directions and bridges are OpenStreetMap's (public/geo/jeddah-roads.json); where it gives no number of lanes, the usual number for that kind of road
    stands in. Heights of flyovers and the look of the strips are estimates. */
export const CELL = 1600;
const FLAT = 0.35;
export function createStreets({ scene, U, hi, url }) {
  const lines = [], cells = new Map(), built = new Map(), FAR = hi ? 4600 : 2800; let ready = false;
  const cellOf = (x, z) => { const k = `${Math.floor(x / CELL)}/${Math.floor(z / CELL)}`; let c = cells.get(k); if (!c) cells.set(k, c = { k, x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL, seg: [], disc: [] }); return c; };
  if (url) fetch(url).then((r) => r.json()).then(async (J) => {
    let n = 0; for (const [c, f, lanes, w, X, Y, H, F, L, R] of J.r) {
      const p = [], h = [], d = [0]; let x = 0, y = 0, e = 0; for (let i = 0; i < X.length; i++) { x += X[i]; y += Y[i]; if (H) e += H[i]; p.push(toWorld(x / 1e6, y / 1e6)); h.push(H ? e / 10 : 0); if (i) d.push(d[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); }
      const dir = p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
      const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of p) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }
      const l = { c, link: !!(f & 1), one: !!(f & 2), lanes, w: w / 10, p, h, d, dir, L, R, b, len: d[d.length - 1], fly: new Set(F || []), id: hash(p[0][0], p[0][1]) }; lines.push(l);
      for (let i = 0; i + 1 < p.length; i++) cellOf((p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2).seg.push([l, i]);
      if (++n % 600 === 0) await new Promise((r) => setTimeout(r)); // a little at a time, so that the flight never stops for it
    }
    for (let i = 0; i < J.j.length; i += 3) { const [x, z] = toWorld(J.j[i] / 1e6, J.j[i + 1] / 1e6); cellOf(x, z).disc.push([x, z, J.j[i + 2] / 10]); }
    ready = true;
  }).catch(() => {});

  const mk = (up) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9, side: up ? THREE.DoubleSide : THREE.FrontSide, depthWrite: up, polygonOffset: !up, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uPx = U.uPx; Object.assign(s.uniforms, U.lane); withAir(s, U); withRelief(s, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aR;attribute float aK;varying vec4 vR;varying float vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=aR;vK=aK;');
      s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\n#define STREET\n#define TRACED\n#define MIRK wet_\n#define MIRR 170.\n${LANE_PARS}\nuniform float uPx;varying vec4 vR;varying float vK;
        float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
        float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
        /* a painted line w wide at distance d: fades instead of flickering when it is thinner than a dot */
        float paint(float d,float w,float px){return clamp((w*.5-abs(d))/px+.5,0.,1.)*min(1.,w/px);}`)
        .replace('#include <color_fragment>', /* glsl */`
        float a_=vR.x,v_=vR.y,hw_=vR.z,n_=abs(vR.w),D_=length(vWP-cameraPosition),px_=max(fwidth(a_),.004),pv_=max(fwidth(v_),.004),near_=1.-smoothstep(150.,520.,D_);vec3 c_;float ro_=.9,wet_=0.;float pp_=max(length(fwidth(vWP.xz))*uPx*.7,.004);
        float big_=nn(vWP.xz*.045),mid_=nn(vWP.xz*.37);
        if(vK<.5||vK>4.5){ /* asphalt, bleached by the sun, darker where the tyres run */
          float dm_;c_=tarmac(vWP.xz,vK<.5?hw_-abs(a_):6.,0.,pp_,dm_,ro_)*1.08;wet_=(.35+.65*dm_)*(1.-smoothstep(500.,900.,D_));
          if(vK<.5){float lw_=(hw_*2.-1.)/n_,l_=(a_+hw_-.5)/lw_,t_=abs(fract(l_)-.5)*lw_;c_*=1.-.13*exp(-pow((t_-.82)/.30,2.))*(.4+.6*near_);
            float seam_=step(.55,hh(vec2(floor(v_/7.),floor(l_))))*step(.93,hh(vec2(floor(v_/21.),floor(l_)+3.)));c_*=1.-.16*seam_*near_;
            float e_=paint(hw_-.45-abs(a_),.16,px_),k_=clamp(floor(l_+.5),1.,n_-1.),d_=(l_-k_)*lw_,dash_=mix(smoothstep(-pv_,pv_,3.-mod(v_,9.)),.33,smoothstep(2.,6.,pv_));
            float worn_=.62+.38*nn(vWP.xz*1.7);bool two_=vR.w<0.;float c2_=0.;
            if(two_){float m_=paint(abs(a_)-.14,.13,px_);c2_=m_;if(abs(k_-n_*.5)<.1)d_=9.;}
            float white_=(n_>1.5?paint(d_,.14,px_)*dash_:0.)+(a_>0.||two_?e_:0.);float yel_=(!two_&&a_<0.?e_:0.)+c2_;
            c_=mix(c_,vec3(.70,.69,.66),clamp(white_*worn_,0.,1.)*.9);c_=mix(c_,vec3(.66,.44,.07),clamp(yel_*worn_,0.,1.)*.9);}
        }else if(vK<2.5){ /* the strip between two carriageways (1) or the pavement (2): kerb first */
          float kerb_=1.-smoothstep(.34-px_,.34+px_,a_);vec2 g_=abs(fract(vWP.xz*mat2(.8,.6,-.6,.8)/.42)-.5);vec3 pave_=vec3(.40,.35,.29)*(.86+.2*big_)*(1.-.22*near_*smoothstep(.45,.49,max(g_.x,g_.y))*step(px_,.12));
          c_=pave_;if(vK<1.5&&hw_>.9){float in_=smoothstep(.62-px_,.62+px_,a_);float pl_=smoothstep(.36,.60,nn(vWP.xz*.06+9.));vec3 earth_=vec3(.36,.27,.18)*(.8+.35*mid_),grass_=mix(vec3(.075,.115,.035),vec3(.13,.16,.05),mid_)*(.7+.6*nn(vWP.xz*2.1));c_=mix(pave_,mix(earth_,grass_,pl_),in_);}
          c_=mix(c_,vec3(.50,.48,.44)*(.9+.2*mid_),kerb_);
          /* a side street comes in: the pavement opens for it */
          if(vK>1.5){vec4 ln_=lane(vWP.xz);float o_=smoothstep(-.05-pp_,.05+pp_,ln_.x)*(1.-ln_.w)*laneIn(vWP.xz);if(o_>.001){float dm_,r2_;vec3 t_=tarmac(vWP.xz,max(ln_.x,0.),0.,pp_,dm_,r2_);c_=mix(c_,t_,o_);ro_=mix(ro_,r2_,o_);wet_=o_*(.35+.65*dm_);}}
        }else{ /* concrete of a flyover, stained from its joints down */
          c_=vec3(.46,.43,.38)*(.82+.26*nn(vec2(v_*.35,vWP.y*.12)))*(1.-.35*step(.985,fract(v_/12.))*near_)*(.9+.14*mid_);}
        diffuseColor.rgb=c_;Relief r_=relief(vWP.xz/1.7,2.);float am_=(1.-smoothstep(90.,320.,D_));vec2 slope_=r_.n*(1.-.86*wet_)*(vK<.5?.42:.6)*am_*(vK>2.5&&vK<4.5?0.:1.);float open_=mix(1.,r_.o,am_*.8);diffuseColor.rgb*=mix(1.,.62+.42*r_.o,am_);`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${FILM}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(ro_+r_.r*(wet_>.01?.06:.2)*am_,.12,1.);');
    };
    m.customProgramCacheKey = () => `street${up ? 1 : 0}`; return m;
  };
  const flatM = mk(false), upM = mk(true);

  class Bag { constructor() { this.P = []; this.N = []; this.R = []; this.K = []; this.I = []; }
    v(x, y, z, nx, ny, nz, a, v, hw, w, k) { this.P.push(x, y, z); this.N.push(nx, ny, nz); this.R.push(a, v, hw, w); this.K.push(k); return this.K.length - 1; }
    quad(a, b, c, d) { this.I.push(a, b, c, a, c, d); }
    mesh(m, order, up) { if (!this.I.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(this.R, 4)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.K, 1)); g.setIndex(this.I); const o = new THREE.Mesh(g, m); o.renderOrder = order; o.receiveShadow = true; o.castShadow = up; scene.add(o); return o; } }
  /** a band along one piece of a line between two distances from its middle (right is positive) */
  function band(B, l, i, a0, a1, b0, b1, y0, y1, hw, ln, k, from) {
    const p = l.p[i], q = l.p[i + 1], u = l.dir[i], w = l.dir[i + 1], X = (o, e, a) => [o[0] - e[1] * a, o[1] + e[0] * a], s = [X(p, u, a0), X(p, u, a1), X(q, w, b1), X(q, w, b0)], A = from == null ? [a0, a1, b1, b0] : from, V = [l.d[i], l.d[i], l.d[i + 1], l.d[i + 1]], Y = [y0, y0, y1, y1];
    const id = s.map((t, j) => B.v(t[0], Y[j], t[1], 0, 1, 0, A[j], V[j], hw[j > 1 ? 1 : 0], ln, k)); if (a1 > a0 || b1 > b0) B.quad(...id); // seen from above
  }
  /** an upright face along a piece of a line */
  function wall(B, l, i, a, b0, b1, t0, t1, side) {
    const p = l.p[i], q = l.p[i + 1], u = l.dir[i], w = l.dir[i + 1], x0 = p[0] - u[1] * a, z0 = p[1] + u[0] * a, x1 = q[0] - w[1] * a, z1 = q[1] + w[0] * a, n = [-u[1] * side, 0, u[0] * side], f = (x, y, z, v) => B.v(x, y, z, ...n, 0, v, 1, 1, 3);
    const v = [f(x0, b0, z0, l.d[i]), f(x1, b1, z1, l.d[i + 1]), f(x1, t1, z1, l.d[i + 1]), f(x0, t0, z0, l.d[i])]; B.quad(...(side > 0 ? v : v.reverse()));
  }
  function build(c) {
    const S = new Bag(), A = new Bag(), J = new Bag(), E = new Bag(), seg = [...c.seg].sort((a, b) => a[0].c - b[0].c || b[0].link - a[0].link);
    for (const [l, i] of seg) {
      const hw = l.w / 2, h0 = l.h[i], h1 = l.h[i + 1], up = Math.max(h0, h1) > FLAT, ln = (l.one ? 1 : -1) * l.lanes, L0 = l.L[i] / 10, L1 = l.L[i + 1] / 10, R0 = l.R[i] / 10, R1 = l.R[i + 1] / 10;
      if (!up) {
        const g = (x) => (x > 0.4 && x < 25 ? x / 2 + 0.15 : 0), a = g(L0), b = g(L1); if (a && b && l.one) band(S, l, i, -hw - a, -hw, -hw - b, -hw, 0.1, 0.1, [a, b], 1, 1, [a, 0, 0, b]);
        const e = g(R0) || (l.link ? 0 : 2.6), f = g(R1) || (l.link ? 0 : 2.6); if (e && f && !l.link) band(S, l, i, hw, hw + e, hw, hw + f, 0.08, 0.08, [e, f], 1, R0 && R1 ? 1 : 2, [0, e, f, 0]);
        if (!l.one) band(S, l, i, -hw - 2.6, -hw, -hw - 2.6, -hw, 0.08, 0.08, [2.6, 2.6], 1, 2, [2.6, 0, 0, 2.6]);
        band(A, l, i, -hw, hw, -hw, hw, 0.12 + h0, 0.12 + h1, [hw, hw], ln, 0);
      } else {
        const fly = l.fly.has(i), y0 = h0 + 0.12, y1 = h1 + 0.12, o = hw + 0.35; band(E, l, i, -hw, hw, -hw, hw, y0, y1, [hw, hw], ln, 0);
        for (const s of [-1, 1]) { // parapet inside, on top and outside, then the side of the deck or the wall of the ramp
          const lo0 = fly ? y0 - 1.3 : 0, lo1 = fly ? y1 - 1.3 : 0, r0 = Math.min(0.95, h0), r1 = Math.min(0.95, h1);
          if (s < 0 && L0 && L1) { const m = 0.92; band(E, l, i, -hw - L0 / 2 - 0.05, -hw, -hw - L1 / 2 - 0.05, -hw, y0 + 0.12, y1 + 0.12, [1, 1], 1, 3); wall(E, l, i, -hw - L0 / 2 + 0.25, y0, y1, y0 + m, y1 + m, 1); band(E, l, i, -hw - L0 / 2 - 0.05, -hw - L0 / 2 + 0.25, -hw - L1 / 2 - 0.05, -hw - L1 / 2 + 0.25, y0 + m, y1 + m, [1, 1], 1, 3); wall(E, l, i, -hw, y0, y1, y0 + 0.12, y1 + 0.12, 1); continue; } // two decks side by side share one strip and one barrier
          wall(E, l, i, s * hw, y0, y1, y0 + r0, y1 + r1, -s); wall(E, l, i, s * o, lo0, lo1, y0 + r0, y1 + r1, s); band(E, l, i, Math.min(s * hw, s * o), Math.max(s * hw, s * o), Math.min(s * hw, s * o), Math.max(s * hw, s * o), y0 + r0, y1 + r1, [1, 1], 1, 3);
        }
        if (fly) { band(E, l, i, -o, o, -o, o, y0 - 1.3, y1 - 1.3, [1, 1], 1, 3); piers(E, l, i, c); }
      }
    }
    for (const [x, z, r] of c.disc) { const n = 14, m = J.v(x, 0.13, z, 0, 1, 0, 0, 0, 1, 1, 5); for (let i = 0; i < n; i++) { const a = i / n * 6.2832; J.v(x + Math.cos(a) * r, 0.13, z + Math.sin(a) * r, 0, 1, 0, 0, 0, 1, 1, 5); } for (let i = 0; i < n; i++) J.I.push(m, m + 1 + (i + 1) % n, m + 1 + i); }
    return [S.mesh(flatM, -3, false), A.mesh(flatM, -2.8, false), J.mesh(flatM, -2.6, false), E.mesh(upM, 0, true)].filter(Boolean);
  }
  /** legs under a flyover, every 28 m, never standing in the road below */
  function piers(B, l, i, c) {
    for (let u = Math.ceil(l.d[i] / 28) * 28; u < l.d[i + 1]; u += 28) {
      const t = (u - l.d[i]) / (l.d[i + 1] - l.d[i]), x = l.p[i][0] + (l.p[i + 1][0] - l.p[i][0]) * t, z = l.p[i][1] + (l.p[i + 1][1] - l.p[i][1]) * t, y = l.h[i] + (l.h[i + 1] - l.h[i]) * t - 1.15; if (y < 2.5) continue;
      const [dx, dz] = l.dir[i], W = Math.min(l.w * 0.3, 3.2), T = 0.8; if (c.seg.some(([m, j]) => m !== l && Math.max(m.h[j], m.h[j + 1]) < y - 2 && dist(x, z, m.p[j], m.p[j + 1]) < m.w / 2 + 1.2)) continue;
      const box = (hx, hz, a, b) => { const q = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([s, f]) => [x - dz * s + dx * f, z + dx * s + dz * f]); for (let k = 0; k < 4; k++) { const e = q[k], g = q[(k + 1) % 4], nx = (e[0] + g[0]) / 2 - x, nz = (e[1] + g[1]) / 2 - z, n = Math.hypot(nx, nz) || 1, f = (p, yy) => B.v(p[0], yy, p[1], nx / n, 0, nz / n, 0, k * 3, 1, 1, 3); B.quad(f(e, a), f(g, a), f(g, b), f(e, b)); } };
      box(W, T, 0, y - 1); box(l.w * 0.42, T * 1.15, y - 1, y + 0.1);
    }
  }
  const dist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], n = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / n)); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); };

  /** where lamps and palms stand in a cell: [x, z, direction, height of the ground] */
  function planting(c) {
    const lamp = [], palm = [];
    for (const [l, i] of c.seg) {
      if (l.c < 1 || l.link) continue; const hw = l.w / 2, up = Math.max(l.h[i], l.h[i + 1]) > FLAT;
      for (let u = Math.ceil(l.d[i] / 13) * 13, e; u < l.d[i + 1]; u += 13) {
        const k = Math.round(u / 13), t = (u - l.d[i]) / (l.d[i + 1] - l.d[i]), [dx, dz] = l.dir[i], x = l.p[i][0] + (l.p[i + 1][0] - l.p[i][0]) * t, z = l.p[i][1] + (l.p[i + 1][1] - l.p[i][1]) * t, y = l.h[i] + (l.h[i + 1] - l.h[i]) * t, L = l.L[i] / 10, R = l.R[i] / 10, at = (a) => [x - dz * a, z + dx * a], mid = l.one && L > 1.2 && L < 25;
        // the arm of a lamp points along +x turned by its angle: to the right from the middle strip, to the left from the pavement
        if (k % 3 === 0) { const s = up ? (l.one && L ? -hw - L / 2 : hw + 0.2) : mid ? -(hw + Math.min(L / 2, 2.5)) : (l.one || k % 2 ? 1 : -1) * (hw + 0.9), o = at(s), g = s < 0 ? 1 : -1; lamp.push([o[0], o[1], Math.atan2(-dx * g, -dz * g), y]); }
        else if (!up) { if (mid && L > 2 && dx + 0.31 * dz > 0 && hash(k, l.id) > 0.25) { e = at(-(hw + L / 2)); palm.push([e[0], e[1], 0, 0]); } else if (R > 2.4 && hash(k, l.id, 2) > 0.45) { e = at(hw + R / 2); palm.push([e[0], e[1], 0, 0]); } else if (!R && hash(k, l.id, 3) > 0.86) { e = at(hw + 1.7); palm.push([e[0], e[1], 0, 0]); } }
      }
    }
    return { lamp, palm };
  }
  let look = 0;
  return {
    lines, cells, planting, kinds: () => [[flatM, 0], [upM, 0, true]], get ready() { return ready; },
    /** cells within reach are built one at a time, the nearest first */
    update(x, z, time) {
      if (!ready || time < look) return; look = time + 0.12; let best = null, bd = FAR;
      for (const c of cells.values()) { const d = Math.max(0, Math.hypot(c.x - x, c.z - z) - CELL * 0.7), b = built.get(c.k); if (b) { if (d > FAR + 500) { b.forEach((o) => { scene.remove(o); o.geometry.dispose(); }); built.delete(c.k); } } else if (d < bd) { bd = d; best = c; } }
      if (best) built.set(best.k, build(best));
    },
    dispose() { for (const b of built.values()) b.forEach((o) => { scene.remove(o); o.geometry.dispose(); }); built.clear(); flatM.dispose(); upM.dispose(); },
  };
}
