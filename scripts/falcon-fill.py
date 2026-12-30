#!/usr/bin/env python3
"""Fills gaps in public/geo/jeddah-buildings.bin, in place.

Usage: falcon-fill.py <osm-buildings.json> <osm-minor-streets.json> <osm-main-roads.json>     (Overpass answers with geometry, ODbL)

Microsoft's outlines miss whole squares of the city (both sides of Madinah Road around 21.550-21.571 N, for one).
1. Every OpenStreetMap building the file lacks is added: a real outline, an estimated height.
2. In zoom-15 squares that are almost empty (under 6 % built) though at least four neighbours are built up, buildings are ESTIMATED along
   the streets, big ones first and small ones in what is left (flag 32). The page shows one of these only
   where the ground picture it is drawing has a roof there; none of them is a record of a real building's size or height.
Running it twice changes nothing: step 2's buildings are dropped and made again, and step 1 finds its own already there.
"""
import json, math, os, struct, sys
from collections import defaultdict
HERE = os.path.dirname(os.path.abspath(__file__)); BIN = os.path.join(HERE, '..', 'public', 'geo', 'jeddah-buildings.bin')
src = open(os.path.join(HERE, 'falcon-buildings.py')).read(); argv = sys.argv; ns = {'__file__': os.path.join(HERE, 'x')}
exec(src.split("def num(s)")[0], ns); merc, zone, rnd, estimate, area2, minrect, inside, WORLD = (ns[k] for k in 'merc zone rnd estimate area2 minrect inside WORLD'.split())
els = lambda f: json.load(open(f)); T = 16384
raw = open(BIN, 'rb').read(); n = struct.unpack_from('<I', raw)[0]; idx = json.loads(raw[4:4 + n]); base = 4 + n
tiles = {}; S = 25.0; grid = defaultdict(list); cover = defaultdict(float); square = defaultdict(float); CELL = 95.0 # metres; positions below are metres from the corner of the world
def put(cx, cy, w, d, a):
    r = math.hypot(w, d) / 2
    for i in range(int((cx - r) // S), int((cx + r) // S) + 1):
        for j in range(int((cy - r) // S), int((cy + r) // S) + 1): grid[i, j].append((cx, cy, w, d, a))
def spread(cx, cy, area): cover[int(cx // CELL), int(cy // CELL)] += area; square[int(cx / WORLD * 32768), int(cy / WORLD * 32768)] += area
for k, (o, l) in idx.items():
    x, y = map(int, k.split('/')); b = raw[base + o:base + o + l]; m = struct.unpack_from('<I', b)[0]; box = []; poly = []; q = 4
    for i in range(m):
        r = b[q:q + 12]; q += 12
        if r[11] & 32: continue
        px, py, w, d, h, a, f = struct.unpack('<5HBB', r); box.append(r); cx, cy = (x + px / 65536) / T * WORLD, (y + py / 65536) / T * WORLD; put(cx, cy, w / 10, d / 10, a / 256 * math.pi / 2); spread(cx, cy, w * d / 100)
    m = struct.unpack_from('<I', b, q)[0]; q += 4
    for i in range(m):
        c = b[q]; r = b[q:q + 4 + c * 4]; q += 4 + c * 4; poly.append(r); p = [((x + u / 65536) / T * WORLD, (y + v / 65536) / T * WORLD) for u, v in struct.iter_unpack('<HH', r[4:])]
        R, w, d, a, cx, cy = minrect([(e[0] - p[0][0], e[1] - p[0][1]) for e in p]); cx += p[0][0]; cy += p[0][1]; put(cx, cy, w, d, a); spread(cx, cy, abs(area2([(e[0] - p[0][0], e[1] - p[0][1]) for e in p])))
    tiles[x, y] = (box, poly)
def hit(x, y, g=0):
    for cx, cy, w, d, a in grid.get((int(x // S), int(y // S)), ()):
        c, s = math.cos(a), math.sin(a); u, v = (x - cx) * c + (y - cy) * s, -(x - cx) * s + (y - cy) * c
        if abs(u) < w / 2 + g and abs(v) < d / 2 + g: return True
    return False
def pts(cx, cy, w, d, a, k=(-.5, 0, .5)): c, s = math.cos(a), math.sin(a); return [(cx + u * w * c - v * d * s, cy + u * w * s + v * d * c) for u in k for v in k]
def add(cx, cy, w, d, a, f, h, g=None):
    a %= math.pi
    if a >= math.pi / 2: a -= math.pi / 2; w, d = d, w
    put(cx, cy, w, d, a); mx, my = cx / WORLD, cy / WORLD; tx, ty = int(mx * T), int(my * T); q16 = lambda v, t: max(0, min(65535, round((v * T - t) * 65536))); box, poly = tiles.setdefault((tx, ty), ([], []))
    if g: poly.append(struct.pack('<BBH', len(g), f, round(h * 10)) + b''.join(struct.pack('<HH', q16(x / WORLD, tx), q16(y / WORLD, ty)) for x, y in g))
    else: box.append(struct.pack('<5HBB', q16(mx, tx), q16(my, ty), round(w * 10), round(d * 10), round(h * 10), int(a / (math.pi / 2) * 256) & 255, f))
# a whole zoom 15 tile, 1.1 km wide, almost without outlines in the middle of a built-up city is a gap in the data, not open land
Q = (WORLD / 32768) ** 2; holes = {k for x, y in list(square) for k in [(x + i, y + j) for i in (-1, 0, 1) for j in (-1, 0, 1)] if square.get(k, 0) < Q * .06 and sum(square.get((k[0] + i, k[1] + j), 0) > Q * .13 for i in (-1, 0, 1) for j in (-1, 0, 1)) >= 4}
print('gaps', [(round(math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + .5) / 32768)))), 4), round((x + .5) / 32768 * 360 - 180, 4), round(square.get((x, y), 0) / Q, 3)) for x, y in sorted(holes)], flush=True)
num = lambda s: float(str(s).replace('m', '').split(';')[0]) if str(s).replace('m', '').split(';')[0].replace('.', '', 1).isdigit() else 0
W = lambda q: tuple(v * WORLD for v in merc(q['lon'], q['lat'])); real = 0
for e in els(argv[1]):
    t = e['tags']; g = [W(q) for q in e['geometry']][:-1]
    if len(g) < 3 or t.get('building') in ('roof', 'construction', 'no'): continue
    o = g[0]; loc = [(x - o[0], y - o[1]) for x, y in g]; A = abs(area2(loc))
    if A < 25: continue
    R, w, d, a, cx, cy = minrect(loc); cx += o[0]; cy += o[1]
    if sum(hit(*p) for p in pts(cx, cy, w * .7, d * .7, a)) >= 2: continue
    h, st = estimate(A, *zone(cx / WORLD, cy / WORLD), rnd(cx % 97, cy % 89, 1)); k = num(t.get('height', 0)) or num(t.get('building:levels', 0)) * 3.5; f = st
    if k: h = min(k, 420); f = 8 | (2 if h > 40 else st)
    if t.get('building') == 'mosque' or t.get('religion') == 'muslim': f = (f & 8) | 5 | 16; h = h if k else min(12, max(8, h))
    if A / R > .87 or A < 90 or len(g) > 60: s = math.sqrt(A / R); add(cx, cy, w * s, d * s, a, f, h)
    else: add(cx, cy, w, d, a, f, h, g if area2(loc) > 0 else g[::-1])
    spread(cx, cy, A); real += 1

HALF = dict(residential=6, living_street=5, unclassified=6.5, service=3.5, pedestrian=4, tertiary=9, secondary=14, primary=16, trunk=20, motorway=18); segs = []; near = defaultdict(list)
print('mapped', real, flush=True)
for f, minor in ((argv[2], 1), (argv[3], 0)):
    for e in els(f):
        k = e['tags']['highway'].replace('_link', ''); hw = HALF[k] * (0.6 if 'link' in e['tags']['highway'] or (e['tags'].get('oneway') == 'yes' and HALF[k] > 8) else 1); g = [W(q) for q in e['geometry']]
        for a, b in zip(g, g[1:]):
            L = math.dist(a, b)
            if L < 1: continue
            i = len(segs); segs.append((a, b, L, hw, k)); st = max(1, int(L // 20))
            for c in {(int((a[0] + (b[0] - a[0]) * u / st) // 40), int((a[1] + (b[1] - a[1]) * u / st) // 40)) for u in range(st + 1)}: near[c].append(i)
def clear(x, y, but):
    for i in range(-1, 2):
        for j in range(-1, 2):
            for s in near.get((int(x // 40) + i, int(y // 40) + j), ()):
                a, b, L, hw, _ = segs[s]; t = max(0, min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / L / L))
                if math.hypot(a[0] + (b[0] - a[0]) * t - x, a[1] + (b[1] - a[1]) * t - y) < hw - (1 if s == but else 0): return False
    return True
bare = lambda x, y: (int(x / WORLD * 32768), int(y / WORLD * 32768)) in holes and cover.get((int(x // CELL), int(y // CELL)), 0) < CELL * CELL * .035
guess = 0
for big in (1, 0): # houses and blocks first, then smaller ones in what is left
    for i, (a, b, L, hw, k) in enumerate(segs):
        if k in ('service', 'pedestrian') or L < 14 or not (bare((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) or bare(*a) or bare(*b)): continue
        ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L; ang = math.atan2(uy, ux)
        for side in (1, -1):
            s = 2.0
            while s < L - 10:
                r = rnd((a[0] + s) % 97, (a[1] + s * side) % 89, 3); w = min((22 if hw > 8 else 16) + 7 * r if big else 12 + 3 * r, L - s - 1); d = (15 if big else 10) + (5 if big else 2) * rnd(a[0] % 97, s % 89, 4)
                if w < 9: break
                m = s + w / 2; o = side * (hw + 1.5 + d / 2); cx, cy = a[0] + ux * m - uy * o, a[1] + uy * m + ux * o; p = pts(cx, cy, w, d, ang)
                if bare(cx, cy) and all(clear(*q, i) for q in p) and not any(hit(*q, 1.2) for q in p):
                    h, st = estimate(w * d, *zone(cx / WORLD, cy / WORLD), rnd(cx % 97, cy % 89, 1)); add(cx, cy, w, d, ang, st | 32, h); guess += 1; s += w + 2.5
                else: s += 5
idx = {}; body = b''
for (x, y), (b, p) in sorted(tiles.items()): d = struct.pack('<I', len(b)) + b''.join(b) + struct.pack('<I', len(p)) + b''.join(p); idx[f'{x}/{y}'] = [len(body), len(d)]; body += d
j = json.dumps(idx, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open(BIN, 'wb').write(struct.pack('<I', len(j)) + j + body); print('from OpenStreetMap', real, 'estimated', guess, 'tiles', len(tiles), 'index', len(j), 'MB', round(len(body) / 1e6, 2))
