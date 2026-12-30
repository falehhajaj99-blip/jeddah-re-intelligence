"""Models the falcon (a white gyrfalcon, the largest of all falcons and in its white form the rarest seen) for the flight view. Run: Blender -b --factory-startup -P scripts/falcon-model.py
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

# heavy chest, full neck, flat crown over the eye: the build of a gyrfalcon, not of a dove
BODY = [(.184, .023, .0065, .0060, .0065), (.177, .0245, .0165, .0135, .0150), (.163, .0255, .0265, .0195, .023), (.142, .0225, .0285, .0215, .027), (.118, .014, .034, .026, .033),
        (.088, .006, .045, .032, .043), (.050, .000, .057, .038, .054), (.005, -.002, .058, .038, .052), (-.045, .001, .047, .033, .041), (-.090, .005, .034, .026, .028), (-.128, .008, .024, .017, .017), (-.156, .009, .016, .010, .010)]
body = tube('body', BODY, 12, 3); bvh = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
def ring(y):
    for a, b in zip(BODY, BODY[1:]):
        if b[0] <= y <= a[0]: t = (a[0] - y) / (a[0] - b[0]); return [p + (q - p) * t for p, q in zip(a, b)]
SLATE, DARK, CREAM, WHITE = (.17, .165, .165), (.030, .029, .032), (.80, .76, .68), (.88, .865, .83)
def mixc(a, b, t): t = max(0, min(1, t)); return tuple(p + (q - p) * t for p, q in zip(a, b))
def coat(p, a):
    """colour, and how strongly the feather that grows here is marked; a: angle around the body, up at 90 degrees"""
    x, y, z = p; s = math.sin(a); zc = ring(max(-.15, min(.1835, y)))[1]
    if y > .112:
        eye = z - zc; k = abs(x)
        malar = max(0, 1 - abs(y - .150 + (eye + .004) * .3) / .0055) if eye < .002 and k > .012 else 0   # only a hint of a moustache
        brow = max(0, 1 - abs(eye - .0045) / .003) if .120 < y < .160 and k > .012 else 0                  # thin dark line behind the eye
        streak = .55 if s > .35 and y < .165 else .12
        return mixc(WHITE, SLATE, max(malar * .55, brow * .6)), streak * .8
    if s > .10 - (.02 if y < 0 else 0): return WHITE, 1.15
    return mixc(WHITE, CREAM, .25), (.0 if y > .085 else min(1, (.085 - y) / .06) * (.65 if s > -.55 else .28))

V, F, C = [], [], []
me = body.data; co = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co)
for p in co.reshape(-1, 3):
    r = ring(max(-.15, min(.1835, p[1]))); V.append(tuple(p)); C.append(tuple(v * .75 for v in coat(p, math.atan2(p[2] - r[1], p[0]))[0]))
F += [tuple(q.vertices) for q in me.polygons]
def feather(p, n, back, L, W, c, bar, tilt):
    t = (back - n * back.dot(n)).normalized(); s = n.cross(t); t = (t * math.cos(tilt) + n * math.sin(tilt)).normalized(); n2 = s.cross(t) * -1; k = len(V)
    for j, (u, w) in enumerate(((0, .45), (.30, 1), (.66, .95), (1, .34))):
        for i in (-1, 0, 1):
            q = p + t * (L * (u - (0.10 * abs(i) if j == 3 else 0))) + s * (W * w * i * .5) + n2 * (L * (.05 * u - .10 * abs(i) * w * .5 - .10 * u * u)) + n * .0008
            V.append(tuple(q)); g = mixc(tuple(v * .72 for v in c), c, u * 1.8)
            if bar: g = mixc(g, DARK if bar > .5 else SLATE, bar * ((.0, .90, 1.0, .0)[j] if i == 0 else (.0, .30, .62, .0)[j]))   # an arrowhead inside a broad white edge
            C.append(g)
    for j in range(3):
        for i in range(2): F.append((k + j * 3 + i, k + j * 3 + i + 1, k + j * 3 + i + 4, k + j * 3 + i + 3))
y, row, count = .174, 0, 0
while y > -.135:
    head = y > .115; st = .0043 if head else .0043 + min(1, (.115 - y) / .05) * .0039; r = ring(y); n = int(2 * math.pi * (r[2] + (r[3] + r[4]) / 2) / 2 / (st * (.95 if head else 1.0)))
    for i in range(n):
        a = 2 * math.pi * (i + .5 * (row % 2) + rng.uniform(-.16, .16)) / n; o = Vector((0, y + rng.uniform(-.2, .2) * st, r[1])); d = Vector((math.cos(a), 0, math.sin(a)))
        h, nn, _, _ = bvh.ray_cast(o + d * .2, -d)
        if h is None: continue
        if head and ((abs(h.y - .1640) < .0056 and abs(h.z - .0290) < .0050) or h.y > .175): continue  # room for the eye and the cere
        c, bar = coat(h, a); q_ = rng.uniform(.90, 1.06); c = tuple(v * q_ for v in c)
        feather(h, nn, Vector((0, -1, 0)), st * (2.0 if head else 2.7), st * (1.35 if head else 1.5), c, bar * rng.uniform(.45, 1) * (1 if rng.random() < (.95 if bar > .9 else .55) else .0), math.radians(rng.uniform(3, 8))); count += 1
    y -= st * .92; row += 1
bpy.data.objects.remove(body); coatm = mesh('coat', V, F, C)
def paint(o, fn):
    m = o.data; a = m.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for i, v in enumerate(m.vertices): a.data[i].color = (*fn(v.co), 1)
    return o
# hooked beak: grey blue, dark at the tip, yellow skin at its root
bk = [(.170, .0235, .0125, .0105, .0115), (.181, .0235, .0110, .0098, .0105), (.191, .0215, .0084, .0084, .0084), (.2000, .0165, .0052, .0062, .0066), (.2040, .0085, .0026, .0038, .0052), (.2030, .0010, .0008, .0011, .0020)]
beak = paint(tube('beak', bk, 8, 2), lambda p: (.74, .50, .08) if p.y < .1840 else mixc((.42, .47, .52), (.035, .038, .045), (p.y - .190) / .012 + max(0, .010 - p.z) * 70))
eyes = []
for s in (-1, 1):
    for nm, r, c, out in (('lid', .0058, (.52, .38, .10), 0), ('ball', .0057, (.010, .006, .004), .0010)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=r, location=(s * (.0232 + out), .1640, .0290)); o = bpy.context.object; o.name = nm; o.scale = (.42, 1, .90) if nm == 'lid' else (.50, 1, .92)
        o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); eyes.append((nm, paint(o, lambda p, c=c: c)))
for s in (-1, 1):
    v, f, n = [], [], 8
    for j in range(9):
        t = j / 8; r = .0024 * math.sin(math.pi * min(1, .12 + t * .86)) + .0003
        for i in range(n): a = 2 * math.pi * i / n; v.append((s * (.0205 + .0042 * math.sin(t * math.pi) + r * .9 * math.cos(a)), .1745 - .020 * t, .0338 + .0016 * math.sin(t * math.pi) + r * .55 * math.sin(a)))
    for j in range(8): f += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
    eyes.append(('lid', paint(mesh('brow', v, f), lambda p: (.66, .64, .60))))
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
thigh = limb('thigh', .062, ((0, .015), (.3, .019), (.7, .014), (1, .0065)), lambda p: mixc(WHITE, SLATE, .5 if (abs(p.z) * 160) % 1 > .74 else 0))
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
    left, right = ((-.52 - .10 * np.sin(t * 3), .88), (-.72, .86), (-.88, .88), (-.82, .86))[k]
    tip = (.945, .965, .955, .96)[k]; pw = (4.4, 5.0, 3.0, 4.2)[k]; prof = np.sqrt(np.clip(1 - np.clip((t - .55) / (tip - .55), 0, 1) ** pw, 0, 1)) * np.clip(t / .10, .10, 1) ** .55
    d = np.where(x < rachis, (rachis - x) / np.maximum(rachis - left * prof, 1e-3), (x - rachis) / np.maximum(right * prof - rachis, 1e-3))
    barb = t * 88 - np.abs(x - rachis) * (7.5 if k else 11)                                      # barbs leave the shaft at a slant
    ni = np.floor(barb * 1.0).astype(int) % 997; jag = r.uniform(-.045, .012, 997)[ni]; a = d < 1 + jag
    for _ in range((5, 3, 3, 3)[k]):                                                           # small splits where barbs have parted
        b0 = r.uniform(28, 74); sd = r.choice([-1, 1]); a &= ~((np.abs(barb - b0) < .55 * np.clip(d - .45, 0, 1) * 2) & (np.sign(x - rachis) == sd) & (d > .45))
    a &= (t > .012) & (t < tip); quill = np.abs(x - rachis) < (.045 * (1 - t) + .010); a |= quill & (t < .2)
    fine = .86 + .20 * np.abs(np.sin(barb * math.pi)) + r.normal(0, .02, (H, W)); shade = .80 + .28 * np.clip(d, 0, 1) - .16 * np.exp(-((x - rachis) / .05) ** 2)
    bars = np.sin((t + np.abs(x - rachis) * .045) * math.pi * (17, 15, 5, 17)[k] + r.uniform(-.1, .1)); 
    blur = r.normal(0, .06, H)[:, None]
    if k == 0: base = np.array((.86, .85, .82)); alt = np.array((.085, .080, .082)); w = np.maximum(np.clip(bars * 2.6 - 1.0, 0, 1) * np.where(x > rachis, .85, .55) * np.clip((.80 - t) * 6, 0, 1), np.clip((t - .62 + (x < rachis) * .08 + blur * .1) * 11, 0, 1))      # white, barred, with a dark tip
    if k == 1: base = np.array((.86, .85, .82)); alt = np.array((.25, .24, .235)); w = np.clip(bars * 2.2 - .85 + blur * 2, 0, 1) * np.clip(1.25 - d * .75, 0, 1) * .80
    if k == 2: base = np.array((.87, .86, .83)); alt = np.array((.085, .080, .082)); ar = lambda m, h, q: np.clip((h - np.abs(t + np.abs(x - rachis) * .10 - m)) / .018, 0, 1) * np.clip((q - d) * 7, 0, 1); w = np.maximum.reduce([ar(.79, .125, .76), ar(.52, .075, .86), ar(.30, .07, .9)])      # arrowheads inside a white edge
    if k == 3: base = np.array((.86, .845, .81)); alt = np.array((.34, .33, .33)); w = np.clip(bars * 3 - 1.7, 0, 1) * .55
    c = base + (alt - base) * w[..., None]; ed = np.clip((t - tip + .05) / .04, 0, 1) if k else np.clip((t - tip + .02) / .016, 0, 1) * .8
    c = c + (np.array((.88, .87, .84)) - c) * (ed * .75)[..., None]; c = c * (fine * shade)[..., None]; c = np.where((quill & (t < .93))[..., None], c * .7 + np.array((.20, .18, .15)) * .5, c)
    img[:, k * W:(k + 1) * W, :3] = np.clip(c, 0, 1); img[:, k * W:(k + 1) * W, 3] = a
for k in range(4):                                                                              # colour runs past the edge, so small sizes have no dark rim
    q = img[:, k * W:(k + 1) * W]; m_ = q[..., 3:]; mean = (q[..., :3] * m_).sum(1, keepdims=True) / np.maximum(m_.sum(1, keepdims=True), 1); q[..., :3] = np.where(m_ > 0, q[..., :3], np.where(m_.sum(1, keepdims=True) > 0, mean, (q[..., :3] * m_).sum((0, 1)) / m_.sum()))
im = bpy.data.images.new('f', W * 4, H, alpha=True); s = img.copy(); s[..., :3] = np.where(s[..., :3] <= .0031308, s[..., :3] * 12.92, 1.055 * np.maximum(s[..., :3], 1e-6) ** (1 / 2.4) - .055)
im.alpha_mode = 'STRAIGHT'; im.pixels.foreach_set(s.ravel()); im.filepath_raw = os.path.join(OUT, 'feathers.png'); im.file_format = 'PNG'; im.save()
print('DONE')
