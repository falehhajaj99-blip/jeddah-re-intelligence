#!/usr/bin/env python3
"""Builds public/geo/jeddah-buildings.bin for the falcon flight view (/falcon).

Usage: falcon-buildings.py <ms.csv.gz> <osm-heights.json>
  ms.csv.gz          Microsoft Global ML Building Footprints, the file that covers Jeddah (ODbL)
  osm-heights.json   Overpass answer: buildings with height or building:levels, and mosques (ODbL)

Footprints are real. Almost every HEIGHT IS AN ESTIMATE from the Local Plan Atlas zone and the footprint size;
only buildings with a height or a floor count in OpenStreetMap carry a recorded one (flag 8).

File: u32 length of the JSON index, the index {"x/y": [offset, length]} of zoom 14 tiles, then for each tile
  u32 n boxes, n * (u16 x, y  position in the tile / 65536; u16 w, d, h in 0.1 m; u8 angle of 90/256 deg; u8 flags)
  u32 m outlines, m * (u8 points, u8 flags, u16 h in 0.1 m, points * (u16 x, u16 y))
Flags: low 3 bits style (0 villa, 1 flats, 2 commercial, 3 warehouse, 4 old quarter, 5 public), 8 recorded height, 16 mosque.
"""
import gzip, json, math, os, struct, sys, zlib
from collections import defaultdict
HERE = os.path.dirname(os.path.abspath(__file__)); LIB = os.path.join(HERE, '..', 'lib')
LAT0 = 21.55; WORLD = 40075016.686 * math.cos(math.radians(LAT0))
def merc(lng, lat): return (lng + 180) / 360, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2

raw = open(os.path.join(LIB, 'atlas-grid.bin'), 'rb').read(); hl = struct.unpack_from('<I', raw)[0]
GRID = {(x, y): (4 + hl + o, l) for x, y, o, l in json.loads(raw[4:4 + hl])}; opened = {}
def zone(mx, my):
    px, py = int(mx * 2**22), int(my * 2**22); k = (px >> 8, py >> 8)
    if k not in opened: opened[k] = zlib.decompress(raw[GRID[k][0]:GRID[k][0] + GRID[k][1]]) if k in GRID else None
    b = opened[k]
    if not b: return 0, 0
    c = struct.unpack_from('<H', b, ((py & 255) * 256 + (px & 255)) * 2)[0]
    return c & 31, c >> 5

def rnd(x, y, k): # the same building always gets the same numbers
    v = math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453; return v - math.floor(v)

def estimate(a, area, strip, r):
    """floors and style, from the zone's usual building and the footprint"""
    if area in (18, 19, 24): return (8 + 4 * r if a > 300 else 4 + 3 * r), 3
    if a < 45: return 3.4, 0
    if area == 25: return 3.4 * (2 if a < 90 else 3 + int(r * 2.4)) + 1, 4
    if strip in (4, 23) and a > 220: return 3.6 * (4 + int(r * r * 7)) + 2, 2
    if strip in (5, 6) and a > 180: return 3.5 * (3 + int(r * 3)) + 1.5, 2
    if area in (16, 17, 22) and a > 250: return 3.7 * (3 + int(r * r * 9)) + 2, 2
    if area == 7 and a > 500: return 3.6 * (4 + int(r * r * 14)) + 2, 2
    if a > 3000: return 11 + 6 * r, 5
    if area in (10, 11, 12): return 3.7 * (2 + int(r * 2.2)) + 1, 5
    if area == 3: return 3.4 * (2 if a < 110 else 3 + int(r * 2) if a < 260 else 4 + int(r * 2)) + 1.1, 1
    if area == 8: return 3.3 * (1 + int(r * 2) if a < 110 else 2 + int(r * 2.5)) + 0.9, 4 if r > .6 else 1
    if area == 2: return 3.5 * 2 + 1.1 + (3 if r > .55 else 0), 0
    if area == 1: return 3.5 * 2 + 1.1 + (3 if r > .5 else 0), 0
    return 3.4 * (1 + int(r * 2)) + 1, 0 if a < 500 else 3

def area2(p): return sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p))) / 2
def hull(p):
    p = sorted(set(p))
    def half(q):
        o = []
        for c in q:
            while len(o) > 1 and (o[-1][0] - o[-2][0]) * (c[1] - o[-2][1]) - (o[-1][1] - o[-2][1]) * (c[0] - o[-2][0]) <= 0: o.pop()
            o.append(c)
        return o[:-1]
    return half(p) + half(p[::-1])
def minrect(p):
    best = None; h = hull(p)
    for i in range(len(h)):
        a = math.atan2(h[i][1] - h[i - 1][1], h[i][0] - h[i - 1][0]) % (math.pi / 2); c, s = math.cos(a), math.sin(a)
        u = [x * c + y * s for x, y in h]; v = [-x * s + y * c for x, y in h]; w, d = max(u) - min(u), max(v) - min(v)
        if best is None or w * d < best[0]:
            m, n = (max(u) + min(u)) / 2, (max(v) + min(v)) / 2; best = (w * d, w, d, a, m * c - n * s, m * s + n * c)
    return best
def inside(x, y, p):
    c = False
    for i in range(len(p)):
        (a, b), (e, f) = p[i - 1], p[i]
        if (b > y) != (f > y) and x < (e - a) * (y - b) / (f - b) + a: c = not c
    return c

def num(s):
    try: return float(str(s).replace('m', '').split(';')[0])
    except ValueError: return 0
known = defaultdict(list)
for e in json.load(open(sys.argv[2]))['elements']:
    t = e['tags']; g = [merc(q['lon'], q['lat']) for q in e['geometry']][:-1]
    h = num(t.get('height')) or num(t.get('building:levels')) * 3.5
    if t.get('name:en') == 'Diamond Tower': h = 0  # 432 m is the planned height, not what stands there
    if e['type'] != 'way' or len(g) < 3: continue
    k = dict(g=g, h=h, mosque=t.get('building') == 'mosque' or t.get('religion') == 'muslim', used=False)
    for tx in {int(x * 65536) for x, _ in g}:
        for ty in {int(y * 65536) for _, y in g}: known[tx, ty].append(k)

tiles = defaultdict(lambda: ([], [])); st = defaultdict(int)
def add(g, k=None):
    ox, oy = g[0]; p = [((x - ox) * WORLD, (y - oy) * WORLD) for x, y in g]
    a = abs(area2(p))
    if a < 16: return
    R, w, d, ang, cx, cy = minrect(p); mx, my = ox + cx / WORLD, oy + cy / WORLD
    if k is None:
        for q in known.get((int(mx * 65536), int(my * 65536)), ()):
            if inside(mx, my, q['g']): k = q; q['used'] = True; break
    z = zone(mx, my); r = rnd(mx * 1e5 % 97, my * 1e5 % 89, 1); h, style = estimate(a, *z, r); f = style
    if k and k['h']: h = k['h']; f |= 8; st['recorded'] += 1; f = (f & ~7) | (2 if h > 40 else f & 7)
    if k and k['mosque']: f = (f & ~7) | 5 | 16; st['mosques'] += 1; h = h if f & 8 else min(12, max(8, h))
    tx, ty = int(mx * 16384), int(my * 16384); q16 = lambda v, t: max(0, min(65535, round((v * 16384 - t) * 65536)))
    box, poly = tiles[tx, ty]; H = min(65535, round(h * 10)); st['all'] += 1
    if a / R > .87 or a < 90 or len(g) > 60:
        s = math.sqrt(a / R)  # the box keeps the true floor area
        box.append(struct.pack('<5HBB', q16(mx, tx), q16(my, ty), round(w * s * 10), round(d * s * 10), H, int(ang / (math.pi / 2) * 256) & 255, f))
    else:
        if area2(p) < 0: g = g[::-1]
        poly.append(struct.pack('<BBH', len(g), f, H) + b''.join(struct.pack('<HH', q16(x, tx), q16(y, ty)) for x, y in g))
for line in gzip.open(sys.argv[1], 'rt'):
    c = json.loads(line)['geometry']['coordinates'][0][:-1]
    if 39.0 < c[0][0] < 39.36 and 21.27 < c[0][1] < 21.94: add([merc(*q) for q in c])
done = set()
for l in list(known.values()):
    for k in l:
        if not k['used'] and id(k) not in done: done.add(id(k)); st['from OSM only'] += 1; add(k['g'], k)
idx = {}; body = b''
for (x, y), (b, p) in sorted(tiles.items()):
    d = struct.pack('<I', len(b)) + b''.join(b) + struct.pack('<I', len(p)) + b''.join(p); idx[f'{x}/{y}'] = [len(body), len(d)]; body += d; st['outlines'] += len(p)
j = json.dumps(idx, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open(os.path.join(HERE, '..', 'public', 'geo', 'jeddah-buildings.bin'), 'wb').write(struct.pack('<I', len(j)) + j + body)
print(dict(st), len(tiles), 'tiles', round(len(body) / 1e6, 1), 'MB, index', len(j))
