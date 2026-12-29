"""Distance from each district to the sea, for lib/seaDistance.json: {id: [sea from the nearest edge, sea from the middle]}, km, straight lines.
Sea = lib/coast.json (OpenStreetMap) checked against the Local Plan Atlas 1445H (Jeddah Municipality) and the satellite picture:
  + Salman Bay (خليج سلمان), missing from coast.json, is read from the Atlas map of Dhahban (24 m a pixel);
  - the two lagoons downtown that the Atlas names lakes (بحيرة الأربعين، بحيرة رعاية الشباب) are not counted as sea;
  - the flood drain along Al Haramain Road (OpenStreetMap way 1463901266, tagged as coastline) is not in coast.json. Overture's "ocean" has it,
    so scripts/district-location.py put 26 districts too near the sea.
The lake the Atlas shows in Al Fanar is not dug yet on the satellite picture, so it is left out.
Middle = median over a grid of points within 150 m of a street, as in district-location.py.
Run: python3 scripts/sea-distance.py districts.json salman.json   (rpc/district_map; [E, N, ...] in UTM 37N)"""
import json, math, struct, sys
from collections import defaultdict

def utm(lng, lat):
    a, f, k0 = 6378137., 1 / 298.257223563, .9996; e = f * (2 - f); p, l = math.radians(lat), math.radians(lng - 39); ep = e / (1 - e)
    N = a / math.sqrt(1 - e * math.sin(p) ** 2); T = math.tan(p) ** 2; C = ep * math.cos(p) ** 2; A = math.cos(p) * l
    M = a * ((1 - e / 4 - 3 * e ** 2 / 64 - 5 * e ** 3 / 256) * p - (3 * e / 8 + 3 * e ** 2 / 32 + 45 * e ** 3 / 1024) * math.sin(2 * p) + (15 * e ** 2 / 256 + 45 * e ** 3 / 1024) * math.sin(4 * p) - 35 * e ** 3 / 3072 * math.sin(6 * p))
    return 500000 + k0 * N * (A + (1 - T + C) * A ** 3 / 6), k0 * (M + N * math.tan(p) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24))

def walk(p, step):
    for (a, b), (c, e) in zip(p, p[1:]):
        n = max(1, int(math.hypot(c - a, e - b) / step))
        for k in range(n): yield a + (c - a) * k / n, b + (e - b) * k / n
    if p: yield p[-1]

class Near:
    """nearest of many points, 25 m apart along the lines: at most a few metres too far"""
    def __init__(s, pts, cell=500):
        s.c, s.g = cell, defaultdict(list)
        for p in set((round(x), round(y)) for x, y in pts): s.g[p[0] // cell, p[1] // cell].append(p)
        s.k = [(i * cell + cell / 2, j * cell + cell / 2, v) for (i, j), v in s.g.items()]
    def __call__(s, x, y):
        best = 1e18; r = s.c * .7072
        for d, v in sorted(((math.hypot(a - x, b - y), v) for a, b, v in s.k), key=lambda t: t[0]):
            if d - r > best: break
            best = min(best, min(math.hypot(a - x, b - y) for a, b in v))
        return best

fc, salman = json.load(open(sys.argv[1])), json.load(open(sys.argv[2]))
lagoon = lambda x, y: (39.1675 < x < 39.177 and 21.499 < y < 21.504) or (39.1768 < x < 39.186 and 21.4815 < y < 21.4945)
def lines(L, skip=lambda x, y: False):
    for l in L:
        run = []
        for i in range(0, len(l), 2):
            x, y = l[i] / 1e5, l[i + 1] / 1e5
            if skip(x, y): yield run; run = []
            else: run.append(utm(x, y))
        yield run
sea = Near([p for l in lines(json.load(open('lib/coast.json')), lagoon) for p in walk(l, 25)] + list(zip(salman[::2], salman[1::2])))

street = set(); b = open('public/geo/jeddah-lanes.bin', 'rb').read(); o = 4
for _ in range(struct.unpack_from('<I', b, 0)[0]):
    c = b[o]; x, y = struct.unpack_from('<ii', b, o + 4); o += 12; p = [utm(x / 1e6, y / 1e6)]
    for i in range(1, c): dx, dy = struct.unpack_from('<hh', b, o); o += 4; x += dx; y += dy; p.append(utm(x / 1e6, y / 1e6))
    street.update((int(u // 50), int(v // 50)) for u, v in walk(p, 40))
built = lambda x, y: any((int(x // 50) + i, int(y // 50) + j) in street for i in range(-3, 4) for j in range(-3, 4) if i * i + j * j <= 9)

def inside(R, x, y):
    k = False
    for r in R:
        for (a, b), (c, e) in zip(r, r[1:]):
            if (b > y) != (e > y) and x < (c - a) * (y - b) / (e - b) + a: k = not k
    return k
out = {}
for f in fc['features']:
    g = f['geometry']; P = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']; R = [[utm(*v[:2]) for v in r] for q in P for r in q]; V = [v for r in R for v in r]
    x0, x1, y0, y1 = min(v[0] for v in V), max(v[0] for v in V), min(v[1] for v in V), max(v[1] for v in V); s = max(200, math.sqrt((x1 - x0) * (y1 - y0) / 160))
    pts = [(x0 + s * a, y0 + s * c) for a in range(int((x1 - x0) / s) + 1) for c in range(int((y1 - y0) / s) + 1)]; pts = [q for q in pts if inside(R, *q)]; use = [q for q in pts if built(*q)]
    if len(use) < 3: use = pts or [((x0 + x1) / 2, (y0 + y1) / 2)]
    edge = [p for r in R for p in walk(r, 100)]; mid = sorted(sea(*q) for q in use)
    out[f['properties']['id']] = [round(v / 1000, 2) for v in (min(sea(*p) for p in edge), mid[len(mid) // 2])]
json.dump(out, open('lib/seaDistance.json', 'w'), separators=(',', ':'))
