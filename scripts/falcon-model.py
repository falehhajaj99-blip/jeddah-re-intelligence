"""Models the falcon (a peregrine) for the flight view. Run: Blender -b --factory-startup -P scripts/falcon-model.py
Writes public/falcon/falcon.glb (body with a feather coat, head, beak, eyes, leg parts) and public/falcon/feathers.png
(four kinds of feather). The wings and tail are laid feather by feather in the browser, where they move.
Original model, no outside assets. Blender axes: +Y is forward, +Z up, metres at life size."""
import bpy, math, os, random, sys
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'falcon'); random.seed(4); rng = np.random.default_rng(4)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene

def mesh(name, verts, faces, cols=None, smooth=True):
    m = bpy.data.meshes.new(name); m.from_pydata(verts, [], faces); m.update()
    if cols is not None:
        a = m.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.asarray([(*c, 1) for c in cols], np.float32).ravel())
    if smooth: m.polygons.foreach_set('use_smooth', [True] * len(m.polygons))
    o = bpy.data.objects.new(name, m); S.collection.objects.link(o); return o
def subdivided(o, n):
    d = o.modifiers.new('s', 'SUBSURF'); d.levels = d.render_levels = n; g = bpy.context.evaluated_depsgraph_get()
    m = bpy.data.meshes.new_from_object(o.evaluated_get(g)); o.modifiers.clear(); o.data = m; return o
def tube(name, rings, n=10, sub=2):
    """rings: (centre y, centre z, half width, half height above, below); a control cage that the subdivision surface rounds off"""
    v, f = [], []
    for y, z, rx, up, dn in rings:
        for i in range(n):
            a = 2 * math.pi * i / n; s = math.sin(a); v.append((rx * math.cos(a), y, z + (up if s > 0 else dn) * s))
    for r in range(len(rings) - 1):
        for i in range(n): f.append((r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i))
    f += [tuple(range(n)), tuple(range((len(rings) - 1) * n, len(rings) * n))[::-1]]
    return subdivided(mesh(name, v, f), sub)

BODY = [(.186, .020, .010, .010, .009), (.178, .021, .017, .016, .014), (.160, .024, .0245, .021, .021), (.140, .022, .026, .023, .024), (.118, .014, .027, .025, .028),
        (.090, .006, .036, .031, .037), (.050, .000, .049, .038, .048), (.005, -.002, .052, .038, .049), (-.045, .001, .044, .033, .040), (-.090, .005, .031, .025, .027), (-.125, .008, .020, .015, .015), (-.150, .009, .012, .008, .008)]
body = tube('body', BODY, 12, 2); bvh = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
def ring(y):
    for a, b in zip(BODY, BODY[1:]):
        if b[0] <= y <= a[0]: t = (a[0] - y) / (a[0] - b[0]); return [p + (q - p) * t for p, q in zip(a, b)]
SLATE, DARK, CREAM, WHITE = (.085, .105, .135), (.018, .020, .026), (.74, .62, .46), (.86, .82, .74)
def mixc(a, b, t): t = max(0, min(1, t)); return tuple(p + (q - p) * t for p, q in zip(a, b))
def coat(p, a):
    """colour and barring where a feather grows; a: angle around the body, up at 90 degrees"""
    x, y, z = p; s = math.sin(a); zc = ring(max(-.15, min(.186, y)))[1]
    if y > .118:
        eye = z - zc; k = abs(x)
        malar = max(0, 1 - abs(y - .155 + (eye + .004) * .25) / .0085) if eye < .006 and k > .008 else 0
        hood = 1 if eye > .0015 + (.152 - y) * .30 else 0
        c = mixc(WHITE, DARK, max(hood, 1 if malar > .25 else 0)); return mixc(c, SLATE, .35 if hood and y < .13 else 0), 0
    if s > .12 - (.02 if y < 0 else 0): return mixc(mixc(DARK, SLATE, (.13 - y) / .05), (.15, .18, .22), max(0, -y) * 4), .35
    c = mixc(WHITE, CREAM, (.12 - y) / .10); return c, (0 if y > .075 else min(1, (.075 - y) / .05))

V, F, C = [], [], []
me = body.data; co = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co)
for p in co.reshape(-1, 3):
    r = ring(max(-.15, min(.186, p[1]))); V.append(tuple(p)); C.append(tuple(v * .75 for v in coat(p, math.atan2(p[2] - r[1], p[0]))[0]))
F += [tuple(q.vertices) for q in me.polygons]
def feather(p, n, back, L, W, c, bar, tilt):
    t = (back - n * back.dot(n)).normalized(); s = n.cross(t); t = (t * math.cos(tilt) + n * math.sin(tilt)).normalized(); n2 = s.cross(t) * -1; k = len(V)
    edge = mixc(c, (.62, .56, .48), .30) if sum(c) < .6 else mixc(c, (.95, .92, .86), .4)
    for j, (u, w) in enumerate(((0, .45), (.32, 1), (.68, .92), (1, .30))):
        for i in (-1, 0, 1):
            q = p + t * (L * (u - (0.10 * abs(i) if j == 3 else 0))) + s * (W * w * i * .5) + n2 * (L * (.05 * u - .10 * abs(i) * w * .5 - .10 * u * u)) + n * .0008
            V.append(tuple(q)); g = mixc(tuple(v * .55 for v in c), c, u * 1.6); g = mixc(g, edge, max(0, u - .6) * 1.6 * (1 if i else .5))
            if bar and j == 2: g = mixc(g, (.030, .028, .032) if sum(c) > .6 else tuple(v * .45 for v in c), bar * (.95 if i == 0 or sum(c) < .9 or p.y < .02 else .35))
            C.append(g)
    for j in range(3):
        for i in range(2): F.append((k + j * 3 + i, k + j * 3 + i + 1, k + j * 3 + i + 4, k + j * 3 + i + 3))
y, row, count = .174, 0, 0
while y > -.135:
    head = y > .115; st = .0052 if head else .0052 + min(1, (.115 - y) / .05) * .0052; r = ring(y); n = int(2 * math.pi * (r[2] + (r[3] + r[4]) / 2) / 2 / (st * (.95 if head else 1.0)))
    for i in range(n):
        a = 2 * math.pi * (i + .5 * (row % 2) + rng.uniform(-.16, .16)) / n; o = Vector((0, y + rng.uniform(-.2, .2) * st, r[1])); d = Vector((math.cos(a), 0, math.sin(a)))
        h, nn, _, _ = bvh.ray_cast(o + d * .2, -d)
        if h is None: continue
        if head and ((abs(h.y - .1625) < .0068 and abs(h.z - .0285) < .0062) or h.y > .172): continue  # room for the eye and the cere
        c, bar = coat(h, a); c = tuple(v * rng.uniform(.88, 1.12) for v in c)
        feather(h, nn, Vector((0, -1, 0)), st * (2.0 if head else 2.7), st * (1.35 if head else 1.5), c, bar * (1 if row % 2 or bar < .5 else .75), math.radians(rng.uniform(3, 8))); count += 1
    y -= st * .92; row += 1
bpy.data.objects.remove(body); coatm = mesh('coat', V, F, C)
def paint(o, fn):
    m = o.data; a = m.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for i, v in enumerate(m.vertices): a.data[i].color = (*fn(v.co), 1)
    return o
# hooked beak: grey blue, dark at the tip, yellow skin at its root
bk = [(.170, .0235, .0095, .0085, .0095), (.180, .0235, .0085, .0080, .0085), (.190, .0215, .0066, .0068, .0066), (.1985, .0165, .0040, .0050, .0052), (.2015, .0095, .0020, .0030, .0040), (.2000, .0040, .0007, .0010, .0016)]
beak = paint(tube('beak', bk, 8, 2), lambda p: (.80, .50, .05) if p.y < .1795 else mixc((.24, .28, .34), (.015, .016, .02), (p.y - .184) / .013 + max(0, .014 - p.z) * 60))
eyes = []
for s in (-1, 1):
    for nm, r, c, out in (('lid', .0060, (.80, .52, .06), 0), ('ball', .0050, (.012, .007, .005), .0021)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=r, location=(s * (.0200 + out), .1625, .0290)); o = bpy.context.object; o.name = nm; o.scale = (.62, 1, .92) if nm == 'lid' else (.75, 1, 1)
        o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); eyes.append((nm, paint(o, lambda p, c=c: c)))
def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); bpy.ops.object.join(); o = bpy.context.object; o.name = o.data.name = name; return o
for o in [e for _, e in eyes]: o.data.transform(Matrix.Translation(o.location) @ Matrix.Diagonal((*o.scale, 1))); o.location = (0, 0, 0); o.scale = (1, 1, 1)
beak = join([beak] + [e for n, e in eyes if n == 'lid'], 'beak'); ball = join([e for n, e in eyes if n == 'ball'], 'eyes')
# leg parts, each hanging down from its joint at the origin (-Z)
def limb(name, L, prof, col): 
    v, f = [], []; n = 8
    for t, r in prof: v += [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), -L * t) for i in range(n)]
    for r in range(len(prof) - 1): f += [(r * n + i, (r + 1) * n + i, (r + 1) * n + (i + 1) % n, r * n + (i + 1) % n) for i in range(n)]
    f += [tuple(range(n)), tuple(range((len(prof) - 1) * n, len(prof) * n))[::-1]]; return paint(subdivided(mesh(name, v, f), 1), col)
thigh = limb('thigh', .062, ((0, .013), (.3, .016), (.7, .011), (1, .0055)), lambda p: mixc(CREAM, (.05, .045, .045), .85 if (abs(p.z) * 160) % 1 > .62 else 0))
shank = limb('shank', .046, ((0, .0048), (.3, .0036), (.8, .0034), (1, .0046)), lambda p: mixc((.78, .50, .07), (.55, .33, .04), (abs(p.z) * 420) % 1))
v, f, c = [], [], []; n = 6
for ang, L in ((-28, .036), (0, .045), (28, .037), (180, .024)):  # three toes forward, one back, each with a claw
    d = Vector((math.sin(math.radians(ang)), math.cos(math.radians(ang)), 0)); s = Vector((d.y, -d.x, 0)); up = Vector((0, 0, 1)); k = len(v); R = 9
    for j in range(R):
        t = j / (R - 1); claw = t > .72; q = d * (L * t) + up * (math.sin(t * math.pi) * .006 - (max(0, t - .72) * .055)); r = .0036 * (1 - .25 * t) * (1 + .22 * math.sin(t * 22)) if not claw else .0028 * (1 - (t - .72) / .30)
        for i in range(n): a = 2 * math.pi * i / n; v.append(tuple(q + s * (r * math.cos(a)) + up * (r * math.sin(a)))); c.append((.02, .02, .022) if claw else (.78, .50, .07))
    for j in range(R - 1): f += [(k + j * n + i, k + j * n + (i + 1) % n, k + (j + 1) * n + (i + 1) % n, k + (j + 1) * n + i) for i in range(n)]
foot = mesh('foot', v, f, c)
# soft shade between the feathers, worked out by ray tracing and kept in the colours
import bmesh
ob = [coatm]; dg = bpy.context.evaluated_depsgraph_get(); T = BVHTree.FromObject(coatm, dg); m = coatm.data; attr = m.color_attributes['Color']
dirs = rng.normal(size=(22, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]; dirs = [Vector(d) for d in dirs]; nb = len(me.vertices) if False else 0
for i, vx in enumerate(m.vertices):
    nrm = vx.normal; hits = tot = 0
    out = Vector((vx.co.x, 0, vx.co.z - .006)); nrm = nrm if nrm.dot(out) > 0 else -nrm
    for d in dirs:
        if d.dot(nrm) <= .1: continue
        tot += 1; hits += T.ray_cast(vx.co + nrm * .0007, d, .012)[0] is not None
    k = 1 - .62 * hits / max(1, tot); q = attr.data[i].color; attr.data[i].color = (q[0] * k, q[1] * k, q[2] * k, 1)
mt = bpy.data.materials.new('feather'); mt.use_nodes = True; mt.use_backface_culling = False
nt = mt.node_tree; vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'; nt.links.new(vc.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
for o in (coatm, beak, ball, thigh, shank, foot): o.data.materials.clear(); o.data.materials.append(mt)
print('FEATHERS', count, 'TRIS', {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (coatm, beak, ball, thigh, shank, foot)})
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'falcon.glb'), export_format='GLB', export_yup=True, export_apply=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False, export_normals=True, export_texcoords=False)

# ---- feathers.png: four kinds side by side, tip at the top: 0 primary, 1 secondary and tail (barred), 2 covert, 3 pale barred underside
W, H = 256, 1024; img = np.zeros((H, W * 4, 4), np.float32)
yy, xx = np.mgrid[0:H, 0:W]; t = yy / (H - 1); x = (xx + .5) / W * 2 - 1
for k in range(4):
    r = np.random.default_rng(20 + k); rachis = (.30, .12, 0, .05)[k] * np.sin(t * 1.6)          # the shaft sits nearer the leading edge
    left, right = ((-.42 - .10 * np.sin(t * 3), .80), (-.72, .86), (-.88, .88), (-.82, .86))[k]
    tip = (.945, .965, .955, .96)[k]; pw = (3.2, 5.0, 3.0, 4.2)[k]; prof = np.sqrt(np.clip(1 - np.clip((t - .55) / (tip - .55), 0, 1) ** pw, 0, 1)) * np.clip(t / .10, .10, 1) ** .55
    d = np.where(x < rachis, (rachis - x) / np.maximum(rachis - left * prof, 1e-3), (x - rachis) / np.maximum(right * prof - rachis, 1e-3))
    barb = t * 88 - np.abs(x - rachis) * (7.5 if k else 11)                                      # barbs leave the shaft at a slant
    ni = np.floor(barb * 1.0).astype(int) % 997; jag = r.uniform(-.045, .012, 997)[ni]; a = d < 1 + jag
    for _ in range((5, 3, 3, 3)[k]):                                                           # small splits where barbs have parted
        b0 = r.uniform(28, 74); sd = r.choice([-1, 1]); a &= ~((np.abs(barb - b0) < .55 * np.clip(d - .45, 0, 1) * 2) & (np.sign(x - rachis) == sd) & (d > .45))
    a &= (t > .012) & (t < tip); quill = np.abs(x - rachis) < (.045 * (1 - t) + .010); a |= quill & (t < .2)
    fine = .86 + .20 * np.abs(np.sin(barb * math.pi)) + r.normal(0, .02, (H, W)); shade = .80 + .28 * np.clip(d, 0, 1) - .16 * np.exp(-((x - rachis) / .05) ** 2)
    bars = np.sin((t + np.abs(x - rachis) * .045) * math.pi * (17, 15, 5, 17)[k] + r.uniform(-.1, .1)); 
    if k == 0: base = np.array((.060, .066, .080)); alt = np.array((.30, .26, .22)); w = np.clip(bars * 2.2 - .8, 0, 1) * (x > rachis) * np.clip((.86 - t) * 6, 0, 1) * .75
    if k == 1: base = np.array((.105, .125, .155)); alt = np.array((.034, .040, .052)); w = np.clip(bars * 3, 0, 1)
    if k == 2: base = np.array((.090, .108, .136)); alt = np.array((.042, .050, .064)); w = np.clip(bars * 2.5, 0, 1) * .75
    if k == 3: base = np.array((.72, .63, .50)); alt = np.array((.085, .080, .085)); w = np.clip(bars * 3 - .4, 0, 1)
    c = base + (alt - base) * w[..., None]; ed = np.clip((t - tip + .05) / .04, 0, 1) if k != 0 else np.clip((t - tip + .025) / .02, 0, 1) * .6
    c = c + (np.array((.66, .60, .50)) - c) * (ed * .75)[..., None]; c = c * (fine * shade)[..., None]; c = np.where((quill & (t < .93))[..., None], c * .4 + np.array((.16, .13, .10)) * .8, c)
    img[:, k * W:(k + 1) * W, :3] = np.clip(c, 0, 1); img[:, k * W:(k + 1) * W, 3] = a
for k in range(4):                                                                              # colour runs past the edge, so small sizes have no dark rim
    q = img[:, k * W:(k + 1) * W]; m_ = q[..., 3:]; mean = (q[..., :3] * m_).sum(1, keepdims=True) / np.maximum(m_.sum(1, keepdims=True), 1); q[..., :3] = np.where(m_ > 0, q[..., :3], np.where(m_.sum(1, keepdims=True) > 0, mean, (q[..., :3] * m_).sum((0, 1)) / m_.sum()))
im = bpy.data.images.new('f', W * 4, H, alpha=True); s = img.copy(); s[..., :3] = np.where(s[..., :3] <= .0031308, s[..., :3] * 12.92, 1.055 * np.maximum(s[..., :3], 1e-6) ** (1 / 2.4) - .055)
im.alpha_mode = 'STRAIGHT'; im.pixels.foreach_set(s.ravel()); im.filepath_raw = os.path.join(OUT, 'feathers.png'); im.file_format = 'PNG'; im.save()
print('DONE')
