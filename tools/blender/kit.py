"""Small modelling kit on top of Blender's Python API (bpy).

Coordinates are the game's own: x = right, y = up, z = front, in game units.
They are converted to Blender's Z-up axes when the mesh is made, and the glTF
exporter turns them back, so numbers here match numbers in js/scenes/*.js.

A Model has named parts (one mesh each, with its own pivot) that the game can
animate. Every shape has a colour and a "class" (material name). The game
recolours classes such as `tint` (player colour), `skin` or `shirt`;
class `paint` keeps the colour given here. Colours and soft baked shadows
(ambient occlusion) live in vertex colours, so there are no textures at all.
"""
import math
import random
import bpy
from mathutils import Matrix, Vector, Euler
from mathutils.bvhtree import BVHTree

TAU = math.tau


def srgb(hexcol):
    h = hexcol.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return out


def rot(rx=0, ry=0, rz=0):
    return Euler((rx, ry, rz), 'XYZ').to_matrix()


def outward(v, f):
    """Turn every face of a convex shape centred on the origin to face out."""
    out = []
    for g in f:
        pts = [Vector(v[i]) for i in g]
        n = Vector()
        for a, b in zip(pts, pts[1:] + pts[:1]):
            n += a.cross(b)
        out.append(g if n.dot(sum(pts, Vector())) >= 0 else tuple(reversed(g)))
    return out


class Part:
    def __init__(self, name, pivot=(0, 0, 0)):
        self.name, self.pivot = name, Vector(pivot)
        self.v, self.f, self.col, self.cls = [], [], [], []

    # ---- raw geometry ----
    def add(self, verts, faces, color, cls='paint', at=(0, 0, 0), r=None, s=(1, 1, 1)):
        base = len(self.v)
        m = r or Matrix.Identity(3)
        c = srgb(color)
        for p in verts:
            q = Vector((p[0] * s[0], p[1] * s[1], p[2] * s[2]))
            self.v.append(m @ q + Vector(at))
            self.col.append(c)
        for f in faces:
            self.f.append([base + i for i in f])
            self.cls.append(cls)
        return self

    # ---- shapes ----
    def ball(self, at, rad, color, cls='paint', seg=12, rings=8, r=None):
        rad = (rad,) * 3 if isinstance(rad, (int, float)) else rad
        prof = [(math.sin(math.pi * i / rings), -math.cos(math.pi * i / rings)) for i in range(rings + 1)]
        return self.lathe(at, prof, color, cls, seg, r=r, s=rad)

    def lathe(self, at, profile, color, cls='paint', seg=12, r=None, s=(1, 1, 1), jag=None):
        """Spin (radius, y) points, bottom to top. jag(i) nudges the bottom ring."""
        v, rings = [], []
        for k, (rad, y) in enumerate(profile):
            if rad < 1e-5:
                rings.append([len(v)]); v.append((0, y, 0)); continue
            ring = []
            for i in range(seg):
                a = TAU * i / seg
                ring.append(len(v))
                v.append((rad * math.sin(a), y + (jag(i) if jag and k == 0 else 0), rad * math.cos(a)))
            rings.append(ring)
        f = []
        for a, b in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(a) == 1:
                    f.append((a[0], b[j], b[i]))
                elif len(b) == 1:
                    f.append((a[i], a[j], b[0]))
                else:
                    f.append((a[i], a[j], b[j], b[i]))
        if len(rings[0]) > 1:
            f.append(tuple(reversed(rings[0])))
        if len(rings[-1]) > 1:
            f.append(tuple(rings[-1]))
        return self.add(v, f, color, cls, at, r, s)

    def cyl(self, at, rad, h, color, cls='paint', seg=12, top=None, bevel=0, r=None):
        """Cylinder or cone frustum centred on `at`, optionally with soft edges."""
        t = rad if top is None else top
        if bevel:
            p = [(rad - bevel, -h / 2), (rad, -h / 2 + bevel), (t, h / 2 - bevel), (max(0, t - bevel), h / 2)]
        else:
            p = [(rad, -h / 2), (t, h / 2)]
        return self.lathe(at, p, color, cls, seg, r)

    def loft(self, sections, color, cls='paint', seg=16, r=None, at=(0, 0, 0)):
        """Rounded-box tube along z. Each section: (z, cx, cy, half_w, half_h, roundness 0..1)."""
        v, n = [], len(sections)
        for (z, cx, cy, hw, hh, rd) in sections:
            e = 0.25 + 0.75 * rd  # 1 = ellipse, small = boxy
            for i in range(seg):
                a = TAU * (i + 0.5) / seg
                c, s = math.cos(a), math.sin(a)
                v.append((cx + hw * math.copysign(abs(c) ** e, c), cy + hh * math.copysign(abs(s) ** e, s), z))
        f = []
        for k in range(n - 1):
            for i in range(seg):
                j = (i + 1) % seg
                f.append((k * seg + i, k * seg + j, (k + 1) * seg + j, (k + 1) * seg + i))
        f.append(tuple(reversed(range(seg))))
        f.append(tuple((n - 1) * seg + i for i in range(seg)))
        return self.add(v, f, color, cls, at, r)

    def box(self, at, size, color, cls='paint', bevel=0, r=None, taper=1):
        """Box centred on `at`; bevel gives a soft toy edge; taper scales the top."""
        w, h, d = (x / 2 for x in size)
        if not bevel:
            v = [(x * w * (taper if y > 0 else 1), y * h, z * d * (taper if y > 0 else 1)) for y in (-1, 1) for x, z in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
            f = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
            return self.add(v, f, color, cls, at, r)
        b = min(bevel, w * .95, h * .95, d * .95)
        v, f = [], []
        lv = [(-h, b), (-h + b, 0), (h - b, 0), (h, b)]
        for y, ins in lv:
            t = taper if y > 0 else 1
            ww, dd = w * t - ins, d * t - ins
            c = b if ins == 0 else 0.001
            for sx, sz, first in ((1, 1, 0), (1, -1, 1), (-1, -1, 0), (-1, 1, 1)):
                p = [(sx * (ww - c), y, sz * dd), (sx * ww, y, sz * (dd - c))]
                v += p if not first else p[::-1]
        for k in range(3):
            for i in range(8):
                j = (i + 1) % 8
                f.append((k * 8 + j, k * 8 + i, (k + 1) * 8 + i, (k + 1) * 8 + j))
        f.append(tuple(range(8)))
        f.append(tuple(24 + i for i in reversed(range(8))))
        return self.add(v, outward(v, f), color, cls, at, r)

    def smile(self, at, width, depth, rad, color, bend=0.0):
        """A curved line: corners up, bending back by `bend` at the ends."""
        pts = [(at[0] + width * t, at[1] + depth * t * t * 4 - depth, at[2] - bend * t * t * 4) for t in (-.5, -.25, 0, .25, .5)]
        for a, b in zip(pts, pts[1:]):
            self.rod(a, b, rad, color, seg=5, caps=1)
        return self

    def rod(self, a, b, r0, color, cls='paint', r1=None, seg=8, caps=2):
        """Capsule from point a to point b (limbs, handles, stems)."""
        a, b = Vector(a), Vector(b)
        r1 = r0 if r1 is None else r1
        L = (b - a).length
        p = [(r0 * math.sin(math.pi / 2 * i / caps), -r0 * math.cos(math.pi / 2 * i / caps)) for i in range(caps + 1)]
        p += [(r1 * math.cos(math.pi / 2 * i / caps), L + r1 * math.sin(math.pi / 2 * i / caps)) for i in range(caps + 1)]
        q = Vector((0, 1, 0)).rotation_difference((b - a).normalized()).to_matrix()
        return self.lathe(a, p, color, cls, seg, q)

    def torus(self, at, rad, tube, color, cls='paint', seg=14, sides=6, r=None, s=(1, 1, 1), arc=TAU):
        v, f = [], []
        full = arc >= TAU - 1e-4
        n = seg if full else seg + 1
        for i in range(n):
            a = arc * i / seg
            for k in range(sides):
                b = TAU * k / sides
                R = rad + tube * math.cos(b)
                v.append((R * math.sin(a), tube * math.sin(b), R * math.cos(a)))
        for i in range(seg):
            j = (i + 1) % n
            for k in range(sides):
                l = (k + 1) % sides
                f.append((i * sides + k, j * sides + k, j * sides + l, i * sides + l))
        return self.add(v, f, color, cls, at, r, s)

    def poly(self, at, pts, depth, color, cls='paint', r=None):
        """Flat outline in x/y (counter-clockwise), given thickness along z."""
        n = len(pts)
        v = [(x, y, depth / 2) for x, y in pts] + [(x, y, -depth / 2) for x, y in pts]
        f = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
        f += [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
        return self.add(v, f, color, cls, at, r)

    def text(self, at, word, size, color, cls='paint', r=None, depth=0.4):
        cu = bpy.data.curves.new('t', 'FONT')
        cu.body, cu.size, cu.align_x, cu.align_y = word, size, 'CENTER', 'CENTER'
        cu.resolution_u, cu.offset = 2, size * 0.02
        ob = bpy.data.objects.new('t', cu)
        me = ob.to_mesh()
        v = [(p.co.x, p.co.y, depth) for p in me.vertices]
        f = [tuple(p.vertices) for p in me.polygons]
        f = [g if me.polygons[i].normal.z > 0 else g[::-1] for i, g in enumerate(f)]
        ob.to_mesh_clear()
        bpy.data.objects.remove(ob); bpy.data.curves.remove(cu)
        return self.add(v, f, color, cls, at, r)


class Model:
    def __init__(self, name, classes=None):
        self.name, self.parts, self.classes = name, [], classes or {}

    def part(self, name, pivot=(0, 0, 0)):
        p = Part(name, pivot)
        self.parts.append(p)
        return p

    def tris(self):
        return sum(len(f) - 2 for p in self.parts for f in p.f)


def material(cls, preview):
    """One material per class; colour attribute × a preview colour (seen only in Blender)."""
    mat = bpy.data.materials.get(cls)
    if mat:
        return mat
    mat = bpy.data.materials.new(cls)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Roughness'].default_value = 0.5
    at = nt.nodes.new('ShaderNodeVertexColor')
    at.layer_name = 'Color'
    nt.links.new(at.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


def bake_ao(model, strength, reach, rays=40):
    """Soft contact shadows: darken points that see little open space around them."""
    verts, faces, base = [], [], 0
    for p in model.parts:
        verts += p.v
        faces += [[base + i for i in f] for f in p.f]
        base += len(p.v)
    tree = BVHTree.FromPolygons(verts, faces)
    rnd = random.Random(4)
    dirs = []
    while len(dirs) < rays:
        d = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
        if 0.05 < d.length <= 1:
            dirs.append(d.normalized())
    for p in model.parts:
        nor = [Vector() for _ in p.v]
        for f in p.f:
            a, b, c = p.v[f[0]], p.v[f[1]], p.v[f[2]]
            n = (b - a).cross(c - a)
            for i in f:
                nor[i] += n
        ao = []
        for v, n in zip(p.v, nor):
            n = n.normalized() if n.length > 1e-9 else Vector((0, 1, 0))
            o = v + n * reach * 0.03
            hit = 0
            for d in dirs:
                if d.dot(n) < 0:
                    d = -d
                h = tree.ray_cast(o, d, reach)
                if h[0] is not None:
                    hit += 1 - h[3] / reach
            ao.append(1 - strength * min(1, hit / rays * 1.6))
        p.ao = ao


def build(model, collection, ao=0.55, reach=None, angle=40):
    ys = [v.y for p in model.parts for v in p.v]
    bake_ao(model, ao, reach or (max(ys) - min(ys)) * 0.28)
    root = bpy.data.objects.new(model.name, None)
    collection.objects.link(root)
    to_b = lambda v: (v.x, -v.z, v.y)
    for p in model.parts:
        me = bpy.data.meshes.new(f'{model.name}.{p.name}')
        me.from_pydata([to_b(v - p.pivot) for v in p.v], [], p.f)
        names = list(dict.fromkeys(p.cls))
        for c in names:
            me.materials.append(material(c, None))
        for poly, c in zip(me.polygons, p.cls):
            poly.material_index = names.index(c)
            poly.use_smooth = True
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(p.col):
            ca.data[i].color = (*[x * p.ao[i] for x in c], 1)
        me.color_attributes.active_color = ca
        me.validate()
        me.set_sharp_from_angle(angle=math.radians(angle))
        ob = bpy.data.objects.new(f'{model.name}.{p.name}', me)
        ob.parent = root
        ob.location = to_b(p.pivot)
        collection.objects.link(ob)
    return root
