"""Distance from each district to the sea, for lib/seaDistance.json: {id: [km from the nearest edge, km from the middle if the stored figure was wrong]}.
Why: scripts/district-location.py measured to Overture's "ocean", which holds the flood drain along Al Haramain Road (OpenStreetMap way 1463901266,
tagged as coastline since January 2026; the satellite picture shows a drain). lib/coast.json has the coast without it.
Middle = median over a grid of points within 150 m of a street, as in district-location.py.
Run: python3 sea-distance.py districts.json drain.json   (districts.json: rpc/district_map; drain.json: [lng*1e5, lat*1e5, ...] of that way)"""
import json, math, struct, sys
from collections import defaultdict
KX, KY = math.cos(math.radians(21.55)) * 111320, 110740
fc, coast, drain = json.load(open(sys.argv[1])), json.load(open('lib/coast.json')), json.load(open(sys.argv[2]))
grid = defaultdict(list); b = open('public/geo/jeddah-lanes.bin', 'rb').read(); o = 4
for _ in range(struct.unpack_from('<I', b, 0)[0]):
    c = b[o]; x, y = struct.unpack_from('<ii', b, o + 4); o += 12; p = (x / 1e6 * KX, y / 1e6 * KY)
    for i in range(1, c):
        dx, dy = struct.unpack_from('<hh', b, o); o += 4; x += dx; y += dy; q = (x / 1e6 * KX, y / 1e6 * KY); m = max(1, int(math.hypot(q[0] - p[0], q[1] - p[1]) / 60))
        for k in range(m + 1):
            v = (p[0] + (q[0] - p[0]) * k / m, p[1] + (q[1] - p[1]) * k / m); grid[int(v[0] // 150), int(v[1] // 150)].append(v)
        p = q
def street(x, y):
    i, j = int(x // 150), int(y // 150)
    return any((v[0] - x) ** 2 + (v[1] - y) ** 2 <= 22500 for a in (-1, 0, 1) for c in (-1, 0, 1) for v in grid.get((i + a, j + c), ()))
segs = lambda L: [(l[i] / 1e5 * KX, l[i + 1] / 1e5 * KY, l[i + 2] / 1e5 * KX, l[i + 3] / 1e5 * KY) for l in L for i in range(0, len(l) - 3, 2)]
def dist(S, x, y):
    best = 1e18
    for a, c, e, f in S:
        dx, dy = e - a, f - c; L = dx * dx + dy * dy; t = max(0, min(1, ((x - a) * dx + (y - c) * dy) / L)) if L else 0
        best = min(best, (a + t * dx - x) ** 2 + (c + t * dy - y) ** 2)
    return math.sqrt(best)
def inside(R, x, y):
    k = False
    for r in R:
        for (a, b), (c, e) in zip(r, r[1:]):
            if (b > y) != (e > y) and x < (c - a) * (y - b) / (e - b) + a: k = not k
    return k
S, D, out = segs(coast), segs([drain]), {}
for f in fc['features']:
    g = f['geometry']; P = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']; R = [[(x * KX, y * KY) for x, y in r] for q in P for r in q]; V = [v for r in R for v in r]
    x0, x1, y0, y1 = min(v[0] for v in V), max(v[0] for v in V), min(v[1] for v in V), max(v[1] for v in V); s = max(200, math.sqrt((x1 - x0) * (y1 - y0) / 160))
    pts = [(x0 + s * a, y0 + s * c) for a in range(int((x1 - x0) / s) + 1) for c in range(int((y1 - y0) / s) + 1)]; pts = [q for q in pts if inside(R, *q)]; built = [q for q in pts if street(*q)]
    if len(built) < 3: built = pts
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; lim = dist(S, cx, cy) + math.hypot(x1 - x0, y1 - y0) + 3000; T = [z for z in S if math.hypot(z[0] - cx, z[1] - cy) < lim] or S
    edge = []
    for r in R:
        for (a, b_), (c, e) in zip(r, r[1:]):
            n = max(1, int(math.hypot(c - a, e - b_) / 150)); edge += [(a + (c - a) * k / n, b_ + (e - b_) * k / n) for k in range(n)]
    row = [round(min(dist(T, *q) for q in edge) / 1000, 2)]
    if built:
        true = [dist(T, *q) for q in built]; was = [min(v, dist(D, *q)) for v, q in zip(true, built)]; true.sort(); was.sort(); h = len(true) // 2
        if abs(true[h] - was[h]) > 50: row.append(round(true[h] / 1000, 2))
    out[f['properties']['id']] = row
json.dump(out, open('lib/seaDistance.json', 'w'), separators=(',', ':'))
