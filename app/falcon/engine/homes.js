import * as THREE from 'three';
import { clamp, hash, toLngLat, toWorld } from './geo.js';
import { K, shape } from './shape.js';

/** Buildings for the ads whose plot is empty in the map's own building list. The ones in SEEN follow the front shown in
    the ad's photo; every other one is an estimate, chosen by the kind of property and the size of its plot. */

const TAN = 17, SLATE = 18, TRAV = 19, WOOD = 20, GREEN = 21, GOLD = 22, BLUE = 23, WARM = 24, UMBER = 25, SANDY = 26, PALEWOOD = 27, KHAKI = 28, LEAF = 29, LAMP = K.LAMP;
const P = K.PANEL, R = K.RIB;

/* A front is a row of columns: [what stands in it, how wide, the wall it has]. A list in place of one name changes from floor to floor.
   w window, W wide window, n two slim windows, x wall, d dark strip of slats, c fluted wall with a window, p pier that stands forward,
   b balcony with a solid front, g balcony with a glass front, r balcony with black bars, f window in a frame that stands forward,
   k window deep in a concrete coffer, K the same behind upright wooden fins, A arched balcony, u wide balcony with plants, o small balcony with a solid front and a light,
   j window in a white surround with bars and lamps, J the same without bars, m window under a moulded hood, i small window, l pierced dark screen, v tall window washed with light, z window with a dark grille below.
   `frames` are big frames that stand forward round whole columns: c the first and last column, j the first and last floor, k its colour */
const STYLES = {
  // the ones copied from the photos in the ads
  riva: { fl: 4, door: 1, fh: 3.5, gh: 3.8, wall: P(TAN), trim: P(TAN), base: 'garage', bands: 0.16, front: [['b', 1.25], ['W', 1.1], ['t', 2.1], ['W', 1.1], ['b', 1.25]], side: [['x', 0.6], ['w', 1], ['w', 1], ['x', 0.6], ['w', 1], ['w', 1]] },
  waha: { fl: 5, fh: 3.4, gh: 4.3, wall: P(WARM), trim: P(1), base: 'park', col: P(3), cornice: 1, led: 1, front: [['f', 0.8], ['d', 0.75], ['w', 0.85], ['c', 1.5], ['w', 0.85], ['d', 0.75], ['w', 0.9], ['f', 1.2]], side: [['f', 1.2], ['c', 1.2], ['w', 1], ['d', 0.7], ['w', 1], ['w', 1]] },
  sawari: { fl: 4, W: 44, D: 34, fh: 3.7, gh: 4.2, wall: P(9), trim: P(WARM), base: 'park', col: P(3), cornice: 1, led: 1, bandEvery: 1, front: [['f', 1.2], ['d', 0.45], ['w', 0.9], ['w', 0.9], ['g', 0.9], ['d', 1.3], ['w', 0.9], ['w', 0.9], ['d', 0.45], ['f', 1.2]], side: [['f', 1.2], ['d', 0.45], ['w', 0.9], ['w', 0.9], ['d', 1.3], ['g', 0.9], ['w', 0.9], ['d', 0.45], ['f', 1.2]] },
  hukumi: { fl: 5, W: 30, D: 24, fh: 3.5, gh: 4.4, wall: P(GREEN), trim: R(GOLD), base: 'lobby', bands: 0.3, front: [['gG', 1.5], ['gG', 1.05], ['gG', 1.05], ['gG', 1.05], ['gG', 1.5]], box: P(GOLD), side: [['w', 1], ['w', 1], ['x', 0.6], ['w', 1], ['w', 1]] },
  mirikh: { fl: 5, W: 24, D: 18, fh: 3.4, gh: 3.6, wall: P(1), trim: P(1), base: 'park', col: P(1), cornice: 1, led: 1, bandEvery: 1, front: [['f', 1.3], ['w', 0.7], ['d', 0.6], ['x', 1.9], ['d', 0.6], ['w', 0.7], ['f', 0.9]], side: [['f', 1.3], ['w', 0.9], ['f', 1], ['w', 0.9], ['w', 0.9]] },
  naeem2: { fl: 4, n: 2, fh: 3.6, gh: 3.9, wall: P(SLATE), trim: P(SLATE), base: 'park', col: P(2), front: [['x', 0.5, P(1)], ['W', 1.5], ['p', 0.5, P(TRAV)], ['W', 1.4], ['p', 0.75, P(TRAV)], ['w', 0.6], ['p', 0.35, P(TRAV)], ['w', 0.6], ['p', 0.75, P(TRAV)], ['W', 1.5], ['x', 0.45, P(1)]], side: [['x', 0.7, P(TRAV)], ['w', 1, P(1)], ['w', 1, P(1)], ['w', 1, P(1)], ['x', 0.6, P(TRAV)]] },
  naeem1: { fl: 5, W: 27, D: 18, fh: 3.4, gh: 3.9, wall: P(9), trim: P(3), base: 'park', col: P(9), front: [['w', 1.1], [['x', 'n'], 0.8], ['w', 0.9, P(SLATE)], ['r', 1.7], ['w', 0.9, P(SLATE)], [['n', 'x'], 0.8], ['w', 1]], side: [['w', 1.1], ['n', 0.8], ['w', 0.7, P(SLATE)], ['w', 1], ['r', 1.4], ['w', 1]] },
  fayha: { fl: 5, W: 27, D: 18, fh: 3.4, gh: 3.6, wall: P(BLUE), trim: P(BLUE), base: 'solid', front: [['gW', 1.25], ['w', 0.95], ['w', 0.95], ['gW', 1.35], ['w', 0.95], ['w', 0.95], ['gW', 1.25]], box: P(WOOD), side: [['w', 1], ['x', 0.5], ['w', 1], ['w', 1], ['x', 0.5], ['w', 1]] },
  marwa: { fl: 5, W: 27, D: 20, fh: 3.4, gh: 3.8, wall: P(SLATE), trim: P(WARM), base: 'park', col: P(3), led: 1, setback: 1, front: [[['F', 'F', 'W'], 1.3], ['w', 0.9], [['W', 'F', 'W', 'F'], 1.6], [['W', 'F', 'W', 'F'], 1.6], ['w', 0.9], [['F', 'W'], 1.3]], side: [[['F', 'W'], 1.3], ['w', 0.9], [['W', 'F'], 1.4], ['w', 0.9], ['g', 1]] },
  shati: { fl: 2, fh: 3.9, gh: 0, wall: P(WARM), trim: P(1), base: 'none', tiles: 1, villa: 1, front: [['b', 1.5], ['x', 0.5], ['a', 1.8], ['x', 0.5], ['b', 1.5]], side: [['w', 1], ['x', 0.7], ['w', 1], ['w', 1]] },
  yaqut: { fl: 4, n: 1, W: 22, D: 24, fh: 3.5, gh: 4, wall: P(WARM), trim: P(3), base: 'park', col: P(UMBER), led: 1, crown: P(3), front: [['k', 1], ['K', 1], ['K', 1], ['k', 1.05, P(TRAV)], ['k', 1]], side: [['K', 1], ['k', 1], ['K', 1], ['k', 1]] },
  rifai: { fl: 4, n: 1, fh: 3.4, gh: 3.6, wall: P(UMBER), trim: P(WARM), base: 'park', col: P(WARM), front: [['x', 0.35, P(WARM)], ['W', 1], ['p', 0.35, P(WARM)], ['W', 1.05], ['x', 0.12], ['W', 1.5], ['x', 0.12], ['W', 0.95], ['x', 0.4, P(WARM)]], frames: [0, 1, 2, 3].map((j) => ({ c: [4, 6], j: [j, j], k: P(WARM), t: 0.5, u: 0.5, o: [[0, 0], [0.3, 0.5], [0.1, -0.3], [0, -0.5]][j] })), side: [['w', 1, P(WARM)], ['x', 0.6, P(WARM)], ['w', 1, P(WARM)]] },
  ruwais: { fl: 6, n: 1, W: 23, D: 24, fh: 3.35, gh: 4, wall: P(WARM), trim: P(UMBER), base: 'park', col: P(WARM), towers: [1, 5], front: [['w', 1], ['u', 1.6, P(UMBER)], ['o', 1.05], ['o', 0.6, P(UMBER)], ['o', 1.05], ['u', 1.6, P(UMBER)], ['w', 1]], side: [['w', 1], ['l', 0.6], ['w', 1], ['w', 1]] },
  andalus: { fl: 4, n: 1, W: 25, D: 22, fh: 3.6, gh: 4, wall: P(SANDY), trim: P(SANDY), base: 'park', col: P(SANDY), towers: [2, 2], front: [['u', 1.1], ['s', 0.6], ['A', 1.6], ['s', 0.6], ['u', 1.25], ['s', 0.65]], side: [['i', 0.7], ['w', 1], ['i', 0.7], ['w', 1]] },
  hukumi2: { fl: 4, fh: 3.4, gh: 3.8, wall: P(1), trim: P(WOOD), base: 'park', col: P(3), front: [['x', 0.25, P(PALEWOOD)], ['W', 1], ['x', 0.2], ['W', 1], ['x', 0.3, P(PALEWOOD)], ['W', 1.2], ['i', 0.5, P(WARM)]], frames: [{ c: [5, 5], j: [0, 3], k: P(WOOD), t: 0.4, u: 1, led: 1 }], side: [['w', 1], ['x', 0.5], ['w', 1], ['w', 1]] },
  faisal: { fl: 5, n: 1, W: 21, D: 18, fh: 3.35, gh: 3.8, wall: P(WARM), trim: P(3), base: 'park', col: P(WARM), front: [['x', 0.85, [P(GOLD), P(GOLD), P(GOLD), P(GOLD), P(3)]], ['w', 0.8], ['x', 0.15], ['w', 0.8], ['x', 0.3, P(3)], ['w', 0.8], ['x', 0.15], ['w', 0.8]], frames: [{ c: [0, 0], j: [0, 3], k: P(3), t: 0.55, u: 0.3, led: 1 }], side: [['w', 0.8, P(3)], ['r', 1.2], ['x', 0.3], ['i', 0.6], ['w', 1]] },
  rahman: { fl: 2, n: 1, W: 21, D: 22, fh: 3.7, gh: 4.2, wall: P(1), trim: P(1), base: 'park', col: P(WARM), towers: [2, 3], front: [['x', 0.1], ['z', 1, P(PALEWOOD)], ['z', 1.1], ['z', 1.1], ['z', 1, P(PALEWOOD)], ['x', 0.1]], frames: [0, 1].map((j) => ({ c: [2, 3], j: [j, j], k: P(1), t: 0.35, u: 0.6 })), side: [['z', 1], ['x', 0.4], ['z', 1], ['z', 1]] },
  saliha: { fl: 2, n: 1, W: 21, D: 24, fh: 3.9, gh: 3.9, wall: P(WARM), trim: P(WARM), base: 'park', col: P(WARM), front: [['v', 1], ['v', 1], ['v', 1.1], ['v', 1.2]], side: [['v', 1], ['v', 1], ['v', 1], ['v', 1]] },
  karam: { fl: 4, n: 1, W: 23, D: 20, fh: 3.4, gh: 3.8, wall: P(SANDY), trim: P(TRAV), base: 'park', col: P(23), front: [['m', 0.95], ['i', 0.6], ['m', 0.9], ['m', 0.9], ['i', 0.75], ['m', 1.35]], bandEvery: 0, side: [['m', 1], ['i', 0.6], ['m', 1]] },
  falah: { fl: 2, n: 1, fh: 3.8, gh: 4, wall: P(1), trim: P(1), base: 'park', col: P(1), cornice: 1, front: [['J', 1], ['J', 1.1], ['l', 0.65], ['J', 1], ['J', 1]], side: [['J', 1], ['x', 0.4], ['J', 1], ['J', 1]] },
  ajaweed: { fl: 4, n: 1, W: 20, D: 20, fh: 3.3, gh: 3.5, wall: P(KHAKI), trim: P(1), base: 'solid', low: 1, front: [['x', 0.12, P(1)], ['j', 1], ['j', 1], ['j', 0.9], ['j', 1.1], ['x', 0.12, P(1)]], side: [['x', 0.12, P(1)], ['w', 1], ['w', 1], ['w', 1], ['x', 0.12, P(1)]] },
  // estimates, in the ways Jeddah builds now
  flatA: { fl: 5, fh: 3.35, gh: 3.6, wall: P(9), trim: P(1), base: 'park', col: P(2), cornice: 1, front: [['f', 1.1], ['d', 0.5], ['w', 0.9], ['g', 1.3], ['w', 0.9], ['d', 0.5], ['f', 1.1]], side: [['w', 1], ['w', 1], ['x', 0.5], ['w', 1], ['w', 1]] },
  flatB: { fl: 5, fh: 3.35, gh: 3.6, wall: P(WARM), trim: P(TRAV), base: 'park', col: P(TRAV), front: [['p', 0.5, P(TRAV)], ['W', 1.3], ['p', 0.4, P(TRAV)], ['g', 1.3], ['p', 0.4, P(TRAV)], ['W', 1.3], ['p', 0.5, P(TRAV)]], side: [['w', 1], ['x', 0.5], ['w', 1], ['w', 1], ['x', 0.5]] },
  flatC: { fl: 5, fh: 3.35, gh: 3.6, wall: P(1), trim: P(2), base: 'park', col: P(3), front: [['w', 1], ['n', 0.8], ['r', 1.5], ['x', 0.5, P(SLATE)], ['r', 1.5], ['n', 0.8], ['w', 1]], side: [['w', 1], ['w', 1], ['x', 0.5, P(SLATE)], ['w', 1], ['w', 1]] },
  villaA: { fl: 2, fh: 3.8, gh: 0, wall: P(1), trim: P(TRAV), base: 'none', villa: 1, annex: 1, front: [['x', 0.5, P(TRAV)], ['W', 1.4], ['e', 1.1, P(TRAV)], ['W', 1.4], ['x', 0.4]], side: [['w', 1], ['x', 0.7], ['w', 1], ['w', 1]] },
  villaB: { fl: 2, fh: 3.8, gh: 0, wall: P(9), trim: P(SLATE), base: 'none', villa: 1, annex: 1, front: [['w', 1], ['e', 1.2, P(SLATE)], ['g', 1.5], ['x', 0.5, P(SLATE)]], side: [['w', 1], ['w', 1], ['x', 0.6], ['w', 1]] },
  shop: { fl: 3, fh: 3.8, gh: 4.8, wall: P(2), trim: P(3), base: 'shop', front: [['W', 1], ['W', 1], ['p', 0.3, P(1)], ['W', 1], ['W', 1]], side: [['w', 1], ['w', 1], ['x', 0.5], ['w', 1]] },
  rest: { fl: 1, fh: 4, gh: 0, wall: P(9), trim: P(TRAV), base: 'none', villa: 1, front: [['w', 1], ['e', 1.1, P(TRAV)], ['w', 1]], side: [['w', 1], ['x', 0.7], ['w', 1]] },
};
/** what the fronts in the ads belong to: the style, the place of the ad and, where the plot lines do not fit the building there, its own outline */
const SEEN = [
  ['riva', 39.108372, 21.593344], ['waha', 39.246037, 21.566897], ['sawari', 39.101302, 21.785864], ['hukumi', 39.143507, 21.824462], ['mirikh', 39.287275, 21.536314],
  ['naeem1', 39.147116, 21.619322], ['naeem2', 39.14205, 21.613816, [[39.1419102, 21.6140771], [39.1420291, 21.6136959], [39.1418389, 21.6136447], [39.14172, 21.6140258]]], ['fayha', 39.234501, 21.501299], ['marwa', 39.209857, 21.607981], ['shati', 39.120184, 21.597212],
  ['yaqut', 39.071039, 21.775556], ['rifai', 39.165299, 21.610284], ['ruwais', 39.16355, 21.511316], ['andalus', 39.169838, 21.55239], ['hukumi2', 39.145269, 21.826368],
  ['faisal', 39.187483, 21.563307], ['rahman', 39.212779, 21.806153, [[39.2126818, 21.8060791], [39.2129043, 21.8061548], [39.2128233, 21.8063627], [39.2126009, 21.806287]]], ['saliha', 39.215078, 21.769057], ['karam', 39.166763, 21.569028], ['falah', 39.203159, 21.772154], ['ajaweed', 39.29406, 21.410845],
];

/** plots whose plain block is replaced */
const CLEAR = [...SEEN.filter((s) => s[3]).map((s) => s[3]), [[39.120053, 21.59735], [39.120319, 21.597348], [39.120319, 21.597163], [39.120053, 21.597163]],
  [[39.15118, 21.586626], [39.151247, 21.586424], [39.150995, 21.586354], [39.150928, 21.586556]]].map((r) => r.map(([a, b]) => toWorld(a, b)));

/** A building W wide and D deep, its front to the south, on a plot that reaches further by the margins in m */
function build(st, W, D, m, seed) {
  const o = shape(), rnd = (n) => hash(seed, n), top = st.gh + st.fl * st.fh; let count = 0;
  // the four faces: s along the face from its left as one looks at it, u out of the wall
  const face = [(s, h, u) => [-W / 2 + s, h, -D / 2 - u], (s, h, u) => [W / 2 + u, h, -D / 2 + s], (s, h, u) => [W / 2 - s, h, D / 2 + u], (s, h, u) => [-W / 2 - u, h, D / 2 - s]];
  let ceil = null; // under a line of light the wall is lit from the top of its storey down
  const q = (f, s0, s1, h0, h1, u, kind) => { if (s1 - s0 <= 0.01 || h1 - h0 <= 0.01) return; const w = ceil !== null && kind >= 100 && kind < 300; o.quad(f(s0, h0, u), f(s1, h0, u), f(s1, h1, u), f(s0, h1, u), w ? K.WASH(kind) : kind, s1 - s0, w ? h0 - ceil + 100 : h0, w ? h1 - ceil + 100 : h1, s0); };
  const box = (f, s0, s1, h0, h1, u0, u1, kind) => {
    q(f, s0, s1, h0, h1, u1, kind); const w = u1 - u0;
    o.quad(f(s0, h0, u0), f(s0, h0, u1), f(s0, h1, u1), f(s0, h1, u0), kind, w, h0, h1); o.quad(f(s1, h0, u1), f(s1, h0, u0), f(s1, h1, u0), f(s1, h1, u1), kind, w, h0, h1);
    o.quad(f(s0, h1, u1), f(s1, h1, u1), f(s1, h1, u0), f(s0, h1, u0), kind, s1 - s0, 0, w); o.quad(f(s0, h0, u0), f(s1, h0, u0), f(s1, h0, u1), f(s0, h0, u1), kind, s1 - s0, 0, w);
  };
  // glass in a black frame; each room keeps its own light
  const glass = (f, s0, s1, h0, h1, u) => { const n = Math.max(1, Math.round((s1 - s0) / 1.15)), k = Math.floor(rnd(++count) * 40); o.quad(f(s0, h0, u), f(s1, h0, u), f(s1, h1, u), f(s0, h1, u), K.HOME, n * 2.6, k * 2.4, k * 2.4 + 2.4, Math.floor(rnd(count + 0.5) * 40) * 7.8); };
  /** an opening in a wall: the wall round it, its sides, and what stands `deep` behind */
  const hole = (f, s0, s1, h0, h1, a0, a1, b0, b1, deep, wall, inner = wall) => {
    q(f, s0, s1, h0, b0, 0, wall); q(f, s0, s1, b1, h1, 0, wall); q(f, s0, a0, b0, b1, 0, wall); q(f, a1, s1, b0, b1, 0, wall);
    o.quad(f(a0, b0, 0), f(a0, b0, -deep), f(a0, b1, -deep), f(a0, b1, 0), inner, deep, b0, b1); o.quad(f(a1, b0, -deep), f(a1, b0, 0), f(a1, b1, 0), f(a1, b1, -deep), inner, deep, b0, b1);
    o.quad(f(a0, b0, 0), f(a1, b0, 0), f(a1, b0, -deep), f(a0, b0, -deep), inner, a1 - a0, 0, deep); o.quad(f(a0, b1, -deep), f(a1, b1, -deep), f(a1, b1, 0), f(a0, b1, 0), inner, a1 - a0, 0, deep);
  };
  const bars = (f, s0, s1, h0, h1, u) => { box(f, s0, s1, h1 - 0.05, h1, u, u + 0.05, P(3)); box(f, s0, s1, h0 + 0.06, h0 + 0.1, u, u + 0.04, P(3)); const n = Math.max(2, Math.round((s1 - s0) / 0.2)); for (let i = 0; i <= n; i++) { const x = s0 + (s1 - s0) * i / n; q(f, x - 0.014, x + 0.014, h0 + 0.1, h1 - 0.05, u + 0.03, P(3)); } };
  // low shrubs in a trough: short uneven boxes, never a flat green strip
  const plant = (f, s0, s1, h, u0, u1) => { const n = Math.max(2, Math.round((s1 - s0) / 0.28)); for (let i = 0; i < n; i++) { const x = s0 + (s1 - s0) * (i + 0.5) / n, a = 0.13 + rnd(++count) * 0.1, y = h + 0.3 + rnd(count + 0.3) * 0.4, m = (u0 + u1) / 2 + (rnd(count + 0.6) - 0.5) * 0.12, [X, , Z] = f(x, h, m); o.turn(X, Z, [[a * 0.7, h], [a * 1.25, h + (y - h) * 0.45], [a * 0.8, y - 0.06], [0.01, y]], P(LEAF), 5); } };
  function cell(f, t, s0, s1, h0, h1, wall, j) {
    const w = s1 - s0, mid = (s0 + s1) / 2, H = h1 - h0, win = (a, b, c, d) => { hole(f, s0, s1, h0, h1, mid - w * a / 2, mid + w * a / 2, h0 + b, h0 + c, d ?? 0.22, wall); glass(f, mid - w * a / 2, mid + w * a / 2, h0 + b, h0 + c, -(d ?? 0.22)); };
    if (t === 'x') q(f, s0, s1, h0, h1, 0, wall);
    else if (t === 'w') win(Math.min(0.66, 2.1 / w), 0.75, H - 0.6);
    else if (t === 'W') win(0.86, 0.45, H - 0.5);
    else if (t === 'n') { hole(f, s0, mid, h0, h1, s0 + w * 0.14, s0 + w * 0.36, h0 + 0.6, h1 - 0.5, 0.22, wall); glass(f, s0 + w * 0.14, s0 + w * 0.36, h0 + 0.6, h1 - 0.5, -0.22); hole(f, mid, s1, h0, h1, s1 - w * 0.36, s1 - w * 0.14, h0 + 0.6, h1 - 0.5, 0.22, wall); glass(f, s1 - w * 0.36, s1 - w * 0.14, h0 + 0.6, h1 - 0.5, -0.22); }
    else if (t === 't') { const g = w / 3; for (let i = 0; i < 3; i++) { const a = s0 + i * g; hole(f, a, a + g, h0, h1, a + g * 0.2, a + g * 0.8, h0 + 0.35, h1 - 0.45, 0.35, wall); glass(f, a + g * 0.2, a + g * 0.8, h0 + 0.35, h1 - 0.45, -0.35); } }
    else if (t === 'd') { q(f, s0, s1, h0, h1, 0.05, R(3)); }
    else if (t === 'c') { hole(f, s0, s1, h0, h1, mid - w * 0.2, mid + w * 0.2, h0 + 0.7, h1 - 0.55, 0.22, R(1)); glass(f, mid - w * 0.2, mid + w * 0.2, h0 + 0.7, h1 - 0.55, -0.22); }
    else if (t === 'p') { box(f, s0, s1, h0, h1, 0, 0.42, wall); }
    else if (t === 'a') { // the arched window over the door of a villa
      if (j === 0) { hole(f, s0, s1, h0, h1, mid - w * 0.22, mid + w * 0.22, h0, h0 + 2.7, 0.5, wall); q(f, mid - w * 0.22, mid + w * 0.22, h0, h0 + 2.7, -0.5, P(14)); }
      else { const r = Math.min(w * 0.3, 1.25), y = h0 + 0.5, z = h1 - r - 0.45, a = 0.28, N = 10; q(f, s0, mid - r, h0, h1, 0, wall); q(f, mid + r, s1, h0, h1, 0, wall); q(f, mid - r, mid + r, h0, y, 0, wall); glass(f, mid - r, mid + r, y, z + r, -a);
        for (let i = 0; i < N; i++) { const g0 = Math.PI * i / N, g1 = Math.PI * (i + 1) / N, x0 = mid + Math.cos(g0) * r, x1 = mid + Math.cos(g1) * r, y0 = z + Math.sin(g0) * r, y1 = z + Math.sin(g1) * r; o.quad(f(x1, y1, 0), f(x0, y0, 0), f(x0, h1, 0), f(x1, h1, 0), wall, x0 - x1, y0, h1, x1); } }
    } else if (t === 'e') { if (j === 0) { hole(f, s0, s1, h0, h1, mid - w * 0.24, mid + w * 0.24, h0, h0 + 2.8, 0.6, wall); q(f, mid - w * 0.24, mid + w * 0.24, h0, h0 + 2.8, -0.6, R(14)); box(f, s0, s1, h0 + 3, h0 + 3.2, 0, 1.4, st.trim); q(f, mid - w * 0.24, mid + w * 0.24, h0 + 2.72, h0 + 2.8, -0.55, LAMP); } else win(0.5, 0.3, H - 0.4); }
    else if (t === 'k' || t === 'K') { // a deep concrete box round every window
      const e = 0.85, c = 0.16, a = s0 + c, b = s1 - c, G = (s, h) => [mid + (s - mid) * 0.74, h0 + H / 2 + (h - h0 - H / 2) * 0.8], pt = (s, h) => f(...G(s, h), 0), side = (p, q_, w_) => o.quad(f(p[0], p[1], e), f(q_[0], q_[1], e), pt(...q_), pt(...p), w_, Math.hypot(q_[0] - p[0], q_[1] - p[1]), 0, e);
      const y0 = h0 + c, y1 = h1 - c, lit = K.WASH(st.wall); box(f, s0, a, h0, h1, 0, e, st.wall); box(f, b, s1, h0, h1, 0, e, st.wall); box(f, a, b, h0, y0, 0, e, st.wall); box(f, a, b, y1, h1, 0, e, st.wall);
      side([a, y0], [b, y0], st.wall); side([b, y0], [b, y1], st.wall); side([b, y1], [a, y1], lit); side([a, y1], [a, y0], st.wall); const [ga, gy] = G(a, y0), [gb, gz] = G(b, y1);
      if (wall !== st.wall) { q(f, ga, ga + (gb - ga) * 0.4, gy, gz, 0.02, wall); glass(f, ga + (gb - ga) * 0.4, gb, gy, gz, 0.02); } else glass(f, ga, gb, gy, gz, 0.02);
      q(f, ga, gb, gz - 0.05, gz, 0.06, LAMP);
      if (t === 'K') for (let i = 0; i < 4; i++) { const x = mid + (i - 1.5) * w * 0.15; box(f, x - 0.07, x + 0.07, gy - 0.1, gz + 0.15, 0.3, 0.52, P(WOOD)); } else if (rnd(++count) > 0.3) plant(f, ga, gb, y0 + 0.12, 0.1, 0.7); else box(f, ga, gb, y0, y0 + 0.75, 0.1, 0.5, P(3));
    } else if (t === 'A') { // an arch over the whole bay
      const rr = Math.min(w * 0.36, (H - 0.9) * 0.62), y = h0 + 0.15, z = h1 - rr - 0.45, a = 1.2, N = 14, L = mid - rr, X = mid + rr; q(f, s0, L, h0, h1, 0, wall); q(f, X, s1, h0, h1, 0, wall); q(f, L, X, h0, y, 0, wall); glass(f, L, X, y, z + rr, -a);
      o.quad(f(L, y, 0), f(L, y, -a), f(L, z, -a), f(L, z, 0), wall, a, y, z); o.quad(f(X, y, -a), f(X, y, 0), f(X, z, 0), f(X, z, -a), wall, a, y, z); o.quad(f(L, y, 0), f(X, y, 0), f(X, y, -a), f(L, y, -a), wall, X - L, 0, a);
      for (let i = 0; i < N; i++) { const g0 = Math.PI * i / N, g1 = Math.PI * (i + 1) / N, x0 = mid + Math.cos(g0) * rr, x1 = mid + Math.cos(g1) * rr, y0 = z + Math.sin(g0) * rr, y1 = z + Math.sin(g1) * rr, c2 = 1 + 0.16 / rr, X0 = mid + (x0 - mid) * c2, X1 = mid + (x1 - mid) * c2, Y0 = z + (y0 - z) * c2, Y1 = z + (y1 - z) * c2;
        o.quad(f(x1, y1, 0), f(x0, y0, 0), f(x0, h1, 0), f(x1, h1, 0), wall, x0 - x1, y0, h1, x1); o.quad(f(x1, y1, 0), f(x1, y1, -a), f(x0, y0, -a), f(x0, y0, 0), wall, a, 0, 0.5); o.quad(f(x1, y1, 0.12), f(x0, y0, 0.12), f(X0, Y0, 0.12), f(X1, Y1, 0.12), wall, 0.4, 0, 0.16); o.quad(f(X1, Y1, 0.12), f(X0, Y0, 0.12), f(X0, Y0, 0), f(X1, Y1, 0), wall, 0.4, 0, 0.12); }
      q(f, mid - 0.4, mid + 0.4, z + rr - 0.35, z + rr - 0.28, -a + 0.05, LAMP); bars(f, L, X, y, y + 1, -0.12); plant(f, L + 0.05, X - 0.05, y, -0.05, 0.3);
    } else if (t === 'u' || t === 'o') {
      const c = Math.min(0.3, w * 0.09), deep = 1.3; hole(f, s0, s1, h0, h1, s0 + c, s1 - c, h0 + 0.12, h1 - 0.42, deep, wall); glass(f, s0 + c, s1 - c, h0 + 0.12, h1 - 0.42, -deep + 0.02); q(f, s0 + c + 0.2, s1 - c - 0.2, h1 - 0.5, h1 - 0.45, -0.6, LAMP);
      if (t === 'u') { bars(f, s0 + c, s1 - c, h0 + 0.12, h0 + 1.1, -0.06); plant(f, s0 + c + w * 0.12, s1 - c - w * 0.2, h0 + 0.15, -0.55, -0.12); }
      else if (w > 1.5) { const e = 0.75; box(f, s0 + 0.06, s1 - 0.06, h0 - 0.12, h0 + 0.1, 0, e, st.trim); box(f, s0 + 0.06, s1 - 0.06, h0 + 0.1, h0 + 1.05, e - 0.08, e, st.trim); box(f, s0 + 0.06, s0 + 0.14, h0 + 0.1, h0 + 1.05, 0, e - 0.08, st.trim); box(f, s1 - 0.14, s1 - 0.06, h0 + 0.1, h0 + 1.05, 0, e - 0.08, st.trim); box(f, s0 + 0.06, s1 - 0.06, h0 + 1.05, h0 + 1.12, e - 0.12, e + 0.03, P(3)); }
    } else if (t === 's') { hole(f, s0, s1, h0, h1, s0 + w * 0.14, s1 - w * 0.14, h0, h1, 0.3, wall, P(3)); const a = s0 + w * 0.14, b = s1 - w * 0.14; q(f, a, b, h0, h0 + 0.5, -0.28, R(3)); glass(f, a, b, h0 + 0.5, h1 - 0.25, -0.26); q(f, a, b, h1 - 0.25, h1, -0.28, P(3)); bars(f, a, b, h0 + 0.45, h0 + 1.35, 0.02); }
    else if (t === 'i') { const g = Math.min(0.45, w * 0.3); hole(f, s0, s1, h0, h1, mid - g, mid + g, h0 + 1.35, h1 - 0.9, 0.2, wall); glass(f, mid - g, mid + g, h0 + 1.35, h1 - 0.9, -0.2); box(f, mid - g - 0.08, mid + g + 0.08, h0 + 1.25, h0 + 1.35, 0, 0.08, st.trim); }
    else if (t === 'l') { q(f, s0, s1, h0, h1, 0.02, P(3)); for (let y = h0; y < h1 - 0.05; y += H / 5) for (let i = 0, n = Math.max(2, Math.round(w / 0.65)); i < n; i++) { const g = w / n, x = s0 + (i + 0.5) * g, a = g * 0.42, b = H / 10 * 0.86, yy = y + H / 10; for (const [p, e] of [[[x - a, yy], [x, yy + b]], [[x, yy + b], [x + a, yy]], [[x + a, yy], [x, yy - b]], [[x, yy - b], [x - a, yy]]]) o.bar(f(p[0], p[1], 0.05), f(e[0], e[1], 0.05), 0.045, P(12)); } }
    else if (t === 'v') { const g = Math.min(0.75, w * 0.24), G = g + 0.22; hole(f, s0, s1, h0, h1, mid - G, mid + G, h0 + 0.45, h1 - 0.45, 0.4, wall, K.WASH(wall)); q(f, mid - G, mid + G, h0 + 0.45, h1 - 0.45, -0.4, K.WASH(wall)); glass(f, mid - g, mid + g, h0 + 0.65, h1 - 0.7, -0.37); q(f, mid - g, mid + g, h1 - 0.55, h1 - 0.5, -0.32, LAMP); q(f, mid - g, mid + g, h0 + 0.5, h0 + 0.54, -0.32, LAMP); bars(f, mid - g, mid + g, h0 + 0.6, h0 + 1.45, -0.1); }
    else if (t === 'z') { const g = Math.min(1, w * 0.34); win(g * 2 / w, 0.6, H - 0.75, 0.18); q(f, mid - g, mid + g, h0 + 0.6, h0 + 1.15, -0.05, R(3)); for (const x of [-g - 0.5, g + 0.5]) if (Math.abs(x) < w / 2 - 0.1) q(f, mid + x - 0.07, mid + x + 0.07, h0 + 1.6, h0 + 1.75, 0.04, LAMP); }
    else if (t === 'j' || t === 'J' || t === 'm') {
      const g = Math.min(t === 'm' ? 0.95 : 0.85, w * 0.3), lo = t === 'm' ? 0.95 : 0.5, hi = H - (t === 'm' ? 0.95 : 0.55), c = 0.17, e = 0.1, T = t === 'm' ? st.trim : P(1); win(g * 2 / w, lo, hi, 0.18);
      if (t === 'm') { box(f, mid - g - 0.25, mid + g + 0.25, h0 + lo - 0.16, h0 + lo, 0, 0.16, T); const M = 8, R0 = g + 0.28; for (let i = 0; i < M; i++) { const yy = (v) => h0 + hi + 0.1 + Math.cos(v * Math.PI / 2) * 0.32, v0 = (i / M) * 2 - 1, v1 = ((i + 1) / M) * 2 - 1; const p = [[v0, 0], [v1, 0], [v1, 0.17], [v0, 0.17]].map(([v, d]) => [mid + v * R0, yy(v) + d]); o.quad(...p.map((k) => f(k[0], k[1], 0.16)), T, R0 * 2 / M, 0, 0.17); o.quad(f(...p[3], 0.16), f(...p[2], 0.16), f(...p[2], 0), f(...p[3], 0), T, 0.2, 0, 0.16); o.quad(f(...p[0], 0), f(...p[1], 0), f(...p[1], 0.16), f(...p[0], 0.16), T, 0.2, 0, 0.16); } bars(f, mid - g, mid + g, h0 + lo, h0 + lo + 0.75, 0.03); }
      else { box(f, mid - g - c, mid - g, h0 + lo - c, h0 + hi + c, 0, e, T); box(f, mid + g, mid + g + c, h0 + lo - c, h0 + hi + c, 0, e, T); box(f, mid - g, mid + g, h0 + hi, h0 + hi + c, 0, e, T); box(f, mid - g - 0.08, mid + g + 0.08, h0 + lo - c, h0 + lo, 0, e + 0.05, T); if (t === 'j') bars(f, mid - g, mid + g, h0 + lo, h0 + lo + 0.8, 0.12); for (const x of [-g - c - 0.22, g + c + 0.22]) if (Math.abs(x) < w / 2) q(f, mid + x - 0.06, mid + x + 0.06, h0 + (t === 'j' ? lo : 1.6), h0 + (t === 'j' ? lo : 1.6) + 0.22, 0.06, LAMP); }
    }
    else if (t === 'f' || t === 'F') { const g = t === 'F' ? st.trim : wall, e = 0.55, c = t === 'F' ? 0.3 : Math.min(0.32, w * 0.14); // a bay that stands forward
      box(f, s0 + 0.05, s0 + 0.05 + c, h0, h1, 0, e, g); box(f, s1 - 0.05 - c, s1 - 0.05, h0, h1, 0, e, g); box(f, s0 + 0.05 + c, s1 - 0.05 - c, h0, h0 + 0.5, 0, e, g); box(f, s0 + 0.05 + c, s1 - 0.05 - c, h1 - 0.42, h1, 0, e, g); glass(f, s0 + 0.05 + c, s1 - 0.05 - c, h0 + 0.5, h1 - 0.42, 0.18); if (st.led) q(f, s0 + 0.1 + c, s1 - 0.1 - c, h1 - 0.47, h1 - 0.42, 0.42, LAMP);
      q(f, s0, s0 + 0.05, h0, h1, 0, wall); q(f, s1 - 0.05, s1, h0, h1, 0, wall);
    } else { // balconies: b, g, r and the framed ones
      const deep = 1.35, out = t === 'b' ? 0.95 : t === 'r' ? 1.0 : 0.35, a = t.length > 1 ? 0.1 : w * 0.06, box_ = t.length > 1 ? st.box : null;
      hole(f, s0, s1, h0, h1, s0 + a, s1 - a, h0 + 0.12, h1 - 0.4, deep, wall, box_ && st.box === P(WOOD) ? P(9) : wall); glass(f, s0 + a, s1 - a, h0 + 0.12, h1 - 0.4, -deep + 0.02);
      box(f, s0 + a, s1 - a, h0 - 0.12, h0 + 0.12, 0, out, t === 'r' ? P(3) : box_ ?? wall);
      if (t === 'b') { box(f, s0 + a, s1 - a, h0 + 0.12, h0 + 1.15, out - 0.14, out, wall); box(f, s0 + a, s0 + a + 0.14, h0 + 0.12, h0 + 1.15, 0, out - 0.14, wall); box(f, s1 - a - 0.14, s1 - a, h0 + 0.12, h0 + 1.15, 0, out - 0.14, wall); }
      else if (t === 'r') { box(f, s0 + a, s1 - a, h0 + 1.05, h0 + 1.12, out - 0.07, out, P(3)); for (let x = s0 + a; x < s1 - a; x += 0.3) box(f, x, x + 0.035, h0 + 0.12, h0 + 1.05, out - 0.05, out - 0.015, P(3)); for (const x of [s0 + a, s1 - a - 0.05]) box(f, x, x + 0.05, h0 + 1.05, h0 + 1.12, 0, out - 0.07, P(3)); }
      else { box(f, s0 + a, s1 - a, h0 + 0.12, h0 + 1.05, out - 0.06, out - 0.03, K.PANE(13)); box(f, s0 + a, s1 - a, h0 + 1.05, h0 + 1.1, out - 0.08, out - 0.01, P(3)); }
      if (box_) { box(f, s0, s0 + 0.28, h0, h1, 0, out + 0.12, box_); box(f, s1 - 0.28, s1, h0, h1, 0, out + 0.12, box_); box(f, s0 + 0.28, s1 - 0.28, h1 - 0.24, h1, 0, out + 0.12, box_); }
      if (st.led || rnd(count) > 0.6) q(f, s0 + a + 0.2, s1 - a - 0.2, h1 - 0.44, h1 - 0.4, -0.3, LAMP);
    }
  }
  face.forEach((f, i) => {
    const L = i % 2 ? D : W; let cols = i === 0 ? st.front : st.side; if (i === 2) cols = [...cols].reverse();
    // a long wall repeats its columns so that windows keep a true size
    const sum = cols.reduce((a, c) => a + c[1], 0), n = (i === 0 && st.n) || Math.max(1, Math.round(L / (sum * (i === 0 ? 3.1 : 3.4)))); cols = Array.from({ length: n }, () => cols).flat(); const k = L / (sum * n); let s = 0;
    for (const [t, w, wall] of cols) { const s1 = s + w * k; for (let j = 0; j < st.fl; j++) { ceil = st.led ? st.gh + (j + 1) * st.fh : null; cell(f, Array.isArray(t) ? t[j % t.length] : t, s, s1, st.gh + j * st.fh, st.gh + (j + 1) * st.fh, (Array.isArray(wall) ? wall[j % wall.length] : wall) ?? st.wall, j); } ceil = null; s = s1; }
    if (i === 0) for (const fr of st.frames ?? []) for (let g = 0; g < n; g++) {
      const at = (c) => cols.slice(0, g * cols.length / n + c).reduce((a, c2) => a + c2[1] * k, 0), a = Math.max(0, at(fr.c[0]) + (fr.o?.[0] ?? 0)), b = Math.min(L, at(fr.c[1] + 1) + (fr.o?.[1] ?? 0)), y0 = st.gh + fr.j[0] * st.fh, y1 = st.gh + (fr.j[1] + 1) * st.fh - (fr.j[0] === fr.j[1] ? 0.12 : 0), T = fr.t;
      box(f, a, a + T, y0, y1, 0, fr.u, fr.k); box(f, b - T, b, y0, y1, 0, fr.u, fr.k); box(f, a + T, b - T, y1 - T, y1, 0, fr.u, fr.k); box(f, a + T, b - T, y0, y0 + T * 0.7, 0, fr.u, fr.k);
      if (fr.led) { q(f, a + T, b - T, y1 - T - 0.07, y1 - T, fr.u - 0.12, LAMP); for (const x of [a + T, b - T - 0.07]) q(f, x, x + 0.07, y0 + T, y1 - T, fr.u - 0.12, LAMP); }
    }
    if (i === 0 && st.towers) for (const c of new Set(st.towers[1] - st.towers[0] > 1 ? st.towers : [st.towers[0]])) { const e2 = st.towers[1] - st.towers[0] > 1 ? c : st.towers[1], at = (c2) => cols.slice(0, c2).reduce((a, x) => a + x[1] * k, 0), a = at(c), b = at(e2 + 1), kd = st.trim; box(f, a, b, top, top + 1.75, -2.2, 0.12, kd); }
    const e = i % 2 ? 0 : 1; if (st.cornice) { box(f, -0.6 * e, L + 0.6 * e, top - 0.05, top + 0.5, 0, 0.62, st.trim); if (st.led) q(f, 0.2, L - 0.2, top - 0.16, top - 0.06, 0.3, LAMP); }
    if (st.bandEvery) for (let j = 1; j < st.fl; j++) { const h = st.gh + j * st.fh; box(f, -0.62 * e, L + 0.62 * e, h - 0.16, h + 0.16, 0, 0.64, st.trim); if (st.led) q(f, 0.2, L - 0.2, h - 0.24, h - 0.17, 0.4, LAMP); }
    if (st.bands) for (let j = 0; j <= st.fl; j++) { const h = st.gh + j * st.fh; box(f, -0.1 * e, L + 0.1 * e, h - st.bands / 2, h + st.bands / 2, 0, 0.1, st.trim); }
    // the low wall round the roof
    box(f, 0, L, top, top + 1.15, -0.25, 0, st.crown ?? (st.cornice ? st.trim : st.wall));
    // the ground floor
    if (st.gh) {
      const g = st.gh, N = Math.max(3, Math.round(L / 5.2)) | 1;
      if (st.base === 'park') { q(f, 0, L, g - 0.55, g, 0, st.wall); o.quad(f(0, g - 0.55, -0.4), f(L, g - 0.55, -0.4), f(L, g - 0.55, 0), f(0, g - 0.55, 0), st.trim, L, 0, 0.4); for (let a = 0; a <= N; a++) { const x = clamp(a / N * L, 0.4, L - 0.4); box(f, x - 0.36, x + 0.36, 0, g - 0.5, -0.75, -0.03, st.col); } }
      else if (st.base === 'garage' || st.base === 'lobby') {
        if (i) q(f, 0, L, 0, g, 0, st.wall); else for (let a = 0; a < N; a++) { const x0 = a / N * L, x1 = (a + 1) / N * L, m_ = N % 2 && a === (N - 1) / 2; hole(f, x0, x1, 0, g, x0 + 0.45, x1 - 0.45, 0.02, g - 0.75, m_ ? 0.9 : 0.35, m_ && st.base === 'lobby' ? P(9) : st.wall); if (m_) { glass(f, x0 + 0.45, x1 - 0.45, 0.02, g - 0.75, -0.88); q(f, x0 + 0.6, x1 - 0.6, g - 0.86, g - 0.78, -0.5, LAMP); if (st.base === 'lobby') { box(f, x0 - 0.1, x0 + 0.25, 0, g + 0.2, 0, 1.6, P(GOLD)); box(f, x1 - 0.25, x1 + 0.1, 0, g + 0.2, 0, 1.6, P(GOLD)); box(f, x0 + 0.25, x1 - 0.25, g - 0.2, g + 0.2, 0, 1.6, P(GOLD)); } } else q(f, x0 + 0.45, x1 - 0.45, 0.02, g - 0.75, -0.33, R(st.base === 'lobby' ? 2 : 9)); }
      } else if (st.base === 'shop') { if (i === 2) q(f, 0, L, 0, g, 0, st.wall); else for (let a = 0; a < N; a++) { const x0 = a / N * L, x1 = (a + 1) / N * L; hole(f, x0, x1, 0, g, x0 + 0.25, x1 - 0.25, 0.1, g - 1.1, 0.3, st.wall); glass(f, x0 + 0.25, x1 - 0.25, 0.1, g - 1.1, -0.28); q(f, x0 + 0.4, x1 - 0.4, g - 0.95, g - 0.35, 0.06, LAMP); } }
      else { q(f, 0, L, 0, g, 0, st.wall); if (!i && st.low) for (const x of [L * 0.2, L * 0.82]) { box(f, x - 0.95, x + 0.95, 1, 2.6, 0, 0.09, P(1)); glass(f, x - 0.75, x + 0.75, 1.2, 2.4, 0.11); } if (!i) { const c = L / 2; box(f, c - 2.2, c + 2.2, 3.05, 3.3, 0, 2, st.trim); glass(f, c - 1.5, c + 1.5, 0.02, 2.95, 0.03); } }
    }
  });
  const rc = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]], w = W / 2, d = D / 2;
  if (st.base === 'park') { o.flat(rc(-w, -d, w, d), st.gh - 0.6, P(1)); o.block(rc(-w * 0.45, -d * 0.35, w * 0.45, d * 0.8), 0, st.gh - 0.6, P(9), null); const f = (s, h, u) => [-1.6 + s, h, -d * 0.35 - u]; glass(f, 0, 3.2, 0.02, 2.7, 0.04); q(f, -0.3, 3.5, 2.8, 2.9, 0.06, LAMP); }
  o.flat(rc(-w, -d, w, d), top, K.ROOF);
  // on the roof: the stair head or a set-back floor, water tanks and coolers
  if (st.setback || st.annex) { const a = st.setback ? 0.8 : 0.5, f0 = [[-w * a, -d * a * 0.7], [w * a * 0.8, -d * a * 0.7], [w * a * 0.8, d * a], [-w * a, d * a]]; o.block(f0, top, top + 3.2, st.trim, K.ROOF); const f = (s, h, u) => [-w * a + s, h, -d * a * 0.7 - u], L = w * a * 1.8, n = Math.max(2, Math.round(L / 3.5)); for (let i = 0; i < n; i++) glass(f, (i + 0.15) * L / n, (i + 0.85) * L / n, top + 0.2, top + 2.7, 0.04); }
  else { const x = (rnd(3) - 0.5) * w * 0.7; o.block(rc(x - 2.2, d * 0.1, x + 2.2, d * 0.1 + 5), top, top + 3, st.wall, K.ROOF); }
  for (let i = 0, n = clamp(Math.round(W * D / 120), 2, 5); i < n; i++) { o.turn(-w + 1.8 + i * 2.1, d - 1.7, [[0.85, top + 0.3], [0.85, top + 1.7], [0.3, top + 2], [0.01, top + 2]], P(1), 12); const x = w - 1.6 - i * 1.5; o.block(rc(x - 0.5, d - 1.5, x + 0.5, d - 0.8), top + 0.1, top + 1, P(1), P(2)); }
  // the ground of the plot, and for a house the wall round it
  const g = rc(-w - m.s, -d - m.f, w + m.s, d + m.b); o.flat(g, 0.14, K.FLOOR);
  if (st.villa) {
    const a = g.map((p) => p), t = 0.13, hh = 2.6, gate = Math.min(4.4, (W + 2 * m.s) * 0.3), L = W + 2 * m.s, wall = (p, r, k = st.wall) => { const n = [r[1] - p[1], p[0] - r[0]], l = Math.hypot(...n), e = n.map((x) => x / l * t); o.block([[p[0] + e[0], p[1] + e[1]], [r[0] + e[0], r[1] + e[1]], [r[0] - e[0], r[1] - e[1]], [p[0] - e[0], p[1] - e[1]]], 0, hh, k, st.trim); };
    wall(a[1], a[2]); wall(a[2], a[3]); wall(a[3], a[0]); const x = a[0][0] + L * 0.42; wall(a[0], [x, a[0][1]]); wall([x + gate, a[0][1]], a[1]); wall([x, a[0][1]], [x + gate, a[0][1]], R(14));
    if (st.tiles) { const y = a[0][1]; o.quad([x - 1, 3, y - 1.1], [x + gate + 1, 3, y - 1.1], [x + gate + 1, 3.9, y], [x - 1, 3.9, y], R(2)); o.quad([x + gate + 1, 3, y + 1.1], [x - 1, 3, y + 1.1], [x - 1, 3.9, y], [x + gate + 1, 3.9, y], R(2)); for (const p of [x - 0.4, x + gate + 0.4]) o.block(rc(p - 0.25, y - 0.3, p + 0.25, y + 0.3), 0, 3.1, st.wall, null); }
  }
  return { geometry: o.geometry(), top: top + 1.15 };
}

/** the way a plot lies: its box, and the side most open to a street */
function lie(ring, tall, to) {
  let best = 0, ax = [1, 0]; ring.forEach((p, i) => { const r = ring[(i + 1) % ring.length], l = Math.hypot(r[0] - p[0], r[1] - p[1]); if (l > best) { best = l; ax = [(r[0] - p[0]) / l, (r[1] - p[1]) / l]; } });
  const nx = [-ax[1], ax[0]], A = ring.map((p) => p[0] * ax[0] + p[1] * ax[1]), B = ring.map((p) => p[0] * nx[0] + p[1] * nx[1]), a0 = Math.min(...A), a1 = Math.max(...A), b0 = Math.min(...B), b1 = Math.max(...B), ca = (a0 + a1) / 2, cb = (b0 + b1) / 2, c = [ca * ax[0] + cb * nx[0], ca * ax[1] + cb * nx[1]], la = a1 - a0, lb = b1 - b0;
  const sides = [[nx, lb, la], [nx.map((v) => -v), lb, la], [ax, la, lb], [ax.map((v) => -v), la, lb]].map(([d, dep, wid]) => { let s = 0; for (const u of [4, 8, 12, 17]) for (const v of [-0.3, 0, 0.3]) s += tall(c[0] + d[0] * (dep / 2 + u) - d[1] * v * wid, c[1] + d[1] * (dep / 2 + u) + d[0] * v * wid) > 1 ? 1 / u : 0; return { d, dep, wid, s }; });
  if (to) for (const s of sides) s.s = Math.hypot(c[0] + s.d[0] * s.dep / 2 - to[0], c[1] + s.d[1] * s.dep / 2 - to[1]); // the ad's own pin lies in front of it
  const f = sides.reduce((a, s) => (s.s < a.s - 0.02 ? s : a)), area = Math.abs(ring.reduce((s, p, i) => { const r = ring[(i + 1) % ring.length]; return s + p[0] * r[1] - r[0] * p[1]; }, 0)) / 2; return { c, f, fill: area / (la * lb), area };
}

export function createHomes({ scene, mat, plotAt }) {
  const cells = new Map(), made = new Map(), S = 150, key = (x, z) => `${Math.floor(x / S)}/${Math.floor(z / S)}`; let busy = 0, tall = null, sure = null;
  const seen = SEEN.map(([id, lng, lat, own]) => { const [x, z] = toWorld(lng, lat); return { id, lng, lat, x, z, own }; });
  const inside = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  const drop = (h) => { if (h.mesh) { scene.remove(h.mesh); h.mesh.geometry.dispose(); h.mesh = null; } };
  /** a pin in the street goes onto the plot beside it: a small plot's middle, or just inside a large one */
  function settle(t, ring) {
    if (inside(t.x, t.z, ring) || tall(t.x, t.z) > 1) return null; // a pin on a building stays there
     let a = 0, cx = 0, cz = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], k = p[0] * q[1] - q[0] * p[1]; a += k; cx += (p[0] + q[0]) * k; cz += (p[1] + q[1]) * k; }); if (Math.abs(a) < 2) return null; cx /= 3 * a; cz /= 3 * a;
    let x = cx, z = cz; if (Math.abs(a) / 2 > 2600) { const l = Math.hypot(cx - t.x, cz - t.z) || 1; for (let s = 2; s < l; s += 2) if (inside(t.x + (cx - t.x) * s / l, t.z + (cz - t.z) * s / l, ring)) { s = Math.min(l, s + 10); x = t.x + (cx - t.x) * s / l; z = t.z + (cz - t.z) * s / l; break; } }
    if (!inside(x, z, ring)) return null; t.x = x; t.z = z; [t.lng, t.lat] = toLngLat(x, z); t.moved = true; return { x, z, lng: t.lng, lat: t.lat, moved: true };
  }
  async function make(t) {
    const rec = { x: t.x, z: t.z, mesh: null, ring: null, dead: false }; made.set(t.id, rec); busy++;
    try {
      const own = seen.find((s) => s.own && Math.hypot(s.x - t.x, s.z - t.z) < 14), ll = own?.own ?? await plotAt(t.lng, t.lat, t.lot); if (!ll) return; const ring = ll.map(([a, b]) => toWorld(a, b)); const px = t.x, pz = t.z; if (!own) rec.to = settle(t, ring); if (t.type === 'land') return; const { c, f, fill, area } = lie(ring, tall, own && [t.x, t.z]); if (area < 90) return;
      for (const o of made.values()) if (o !== rec && o.ring && inside(c[0], c[1], o.ring)) { if (area > 2600 && Math.hypot(o.c[0] - t.x, o.c[1] - t.z) > 45) continue; rec.same = o; return; }
      const at = seen.find((s) => (area <= 2600 && inside(s.x, s.z, ring)) || Math.hypot(s.x - px, s.z - pz) < 14); // on a large plot only the ad's own building
      // something already stands on it: leave that alone, unless the ad shows what is really there
      if (!at && area <= 2600 && fill >= 0.7) { let n = 0; for (const u of [-0.3, 0, 0.3]) for (const v of [-0.3, 0, 0.3]) if (tall(c[0] + f.d[0] * u * f.dep - f.d[1] * v * f.wid, c[1] + f.d[1] * u * f.dep + f.d[0] * v * f.wid) > 1) n++; if (n > 1) return; }
      const type = t.type, h = hash(c[0], c[1]), st = STYLES[at ? at.id : type === 'villa' ? (h > 0.5 ? 'villaA' : 'villaB') : type === 'resthouse' ? 'rest' : type === 'commercial' ? 'shop' : ['flatA', 'flatB', 'flatC'][Math.floor(h * 3)]];
      const shrink = fill < 0.82 ? Math.sqrt(fill) : 1, m = st.villa ? { f: 4.5, s: 2, b: 2 } : { f: 2.2, s: 1.5, b: 1.5 }, w0 = f.wid * shrink, d0 = f.dep * shrink, big = area > 2600 || fill < 0.7; let W = Math.min(w0 - 2 * m.s, st.W ?? (st.villa ? 24 : big ? 34 : 46)), D = Math.min(d0 - m.f - m.b, st.D ?? (st.villa ? 22 : big ? 26 : 36)); if (W < 7 || D < 7) return;
      // on a very large or oddly cut plot the building stands on the nearest free ground to the ad's pin, not in the middle
      if (big) {
        const at_ = (a, b) => [t.x + f.d[0] * a - f.d[1] * b, t.z + f.d[1] * a + f.d[0] * b], free = ([x, z], w, d) => { if (!inside(x, z, ring)) return false; for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) { const a = i / 3 * (d / 2 + 2), b = k / 3 * (w / 2 + 2), q = [x + f.d[0] * a - f.d[1] * b, z + f.d[1] * a + f.d[0] * b]; if (tall(q[0], q[1]) > 1 || (Math.abs(i) < 3 && Math.abs(k) < 3 && !inside(q[0], q[1], ring))) return false; } return true; };
        let hit = null; for (const k of [1, 0.85, 0.7]) { for (let R = 0; R <= 30 && !hit; R += 5) for (let g = 0; g < (R ? 12 : 1) && !hit; g++) { const q = at_(Math.cos(g * 0.5236) * R, Math.sin(g * 0.5236) * R); if (free(q, W * k, D * k)) hit = [q, k]; } if (hit) break; }
        if (!hit) return; [c[0], c[1]] = hit[0]; W *= hit[1]; D *= hit[1];
      }
      const g = build(st, W, D, big ? { s: 3, f: 5, b: 3 } : { s: (w0 - W) / 2, f: d0 - D - m.b, b: m.b }, c[0] + c[1]), mesh = new THREE.Mesh(g.geometry, mat), back = big ? 0 : d0 / 2 - m.b - D / 2; mesh.castShadow = mesh.receiveShadow = true; mesh.position.set(c[0] - f.d[0] * back, 0, c[1] - f.d[1] * back); mesh.rotation.y = Math.atan2(f.d[0], f.d[1]);
      rec.ring = ring; rec.top = g.top; rec.photo = !!at; rec.f = f.d; rec.W = W; rec.D = D; rec.c = [mesh.position.x, mesh.position.z]; if (rec.dead) { g.geometry.dispose(); return; } rec.mesh = mesh; scene.add(mesh); rec.fresh = true;
    } catch { rec.failed = true; } finally { busy--; rec.none = !rec.mesh; }
  }
  return {
    made, seen, ready: (t) => (t.type && !made.has(t.id) && sure?.(t.x, t.z) ? make(t) : null),
    /** the plain block that stood for a house whose real front is known */
    covers(x, z) { return CLEAR.some((r) => inside(x, z, r)); },
    set(targets, heightOf, ready) { tall = heightOf; sure = ready; cells.clear(); for (const t of targets) if (t.type) { const m = made.get(t.id)?.to; if (m) Object.assign(t, m); const k = key(t.x, t.z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); } },
    update(x, z, reach) {
      for (const [k, h] of made) if (Math.hypot(h.x - x, h.z - z) > reach * 1.35) { h.dead = true; drop(h); made.delete(k); }
      if (busy > 1 || !sure) return; const L = [], n = Math.ceil(reach / S), cx = Math.floor(x / S), cz = Math.floor(z / S);
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const t of cells.get(`${cx + i}/${cz + j}`) ?? []) if (!made.has(t.id)) { const d = Math.hypot(t.x - x, t.z - z); if (d < reach && sure(t.x, t.z)) L.push([d, t]); }
      L.sort((a, b) => a[0] - b[0]).slice(0, 2).forEach(([, t]) => make(t));
    },
    /** the building itself: middle, front, size */
    at(id) { let h = made.get(id); if (h?.same) h = h.same; return h?.mesh ? h : null; },
    /** 'photo', 'estimate' or null: what stands on the plot of an ad */
    of(id) { let h = made.get(id); if (h?.same) h = h.same; return h?.mesh ? (h.photo ? 'photo' : 'estimate') : null; },
    heightAt(x, z, pad = 6) { let t = 0; for (const h of made.values()) if (h.mesh) { const a = x - h.c[0], b = z - h.c[1]; if (Math.abs(a * h.f[0] + b * h.f[1]) < h.D / 2 + pad && Math.abs(-a * h.f[1] + b * h.f[0]) < h.W / 2 + pad) t = Math.max(t, h.top); } return t; },
    dispose() { for (const h of made.values()) { h.dead = true; drop(h); } made.clear(); },
  };
}
