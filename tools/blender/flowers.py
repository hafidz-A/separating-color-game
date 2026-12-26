"""Models for "Rangkai Bunga": 24 kinds of flowers, wrapping paper, ribbons and
the customers. Built by build_models.py.

A flower's origin is the top of its stem and it faces up (+y). Every petal is
its own curved sheet with a colour gradient; class `sheet` is drawn from both
sides, and a whole flower is one mesh so each kind costs one draw call.
"""
import math
import random
from mathutils import Vector
from kit import Model, rot, srgb, TAU

PI = math.pi
S = 'sheet'
GREEN, LEAF, DARK = '#5da04c', '#4c9350', '#2f6b3a'
SHAPES = {  # half width along the petal, 0 = base, 1 = tip
    'round': (.3, .72, .97, 1, .66), 'point': (.38, .8, 1, .74, .06), 'strap': (.5, .82, 1, .95, .5),
    'tulip': (.5, .92, 1, .84, .3), 'spoon': (.16, .42, .8, 1, .7), 'lance': (.3, .75, 1, .6, .03), 'fan': (.12, .42, .75, 1, .92),
}


def lerp(a, b, t):
    return [x + (y - x) * t for x, y in zip(a, b)]


def petal(p, L, W, base, tip, at=(0, 0, 0), az=0, tilt=0., curl=0., cup=0., shape='round', nu=2, nv=3,
          ruffle=0., waves=3, mid=None, stripe=None, spin=0., seed=0, m=None, cls=S, edge=None):
    """A petal growing from `at`. tilt = lean from straight up (radians), curl =
    extra lean by the tip, cup = edges folded inward, spin = roll about itself."""
    prof = SHAPES[shape]
    cb, ct = srgb(base), srgb(tip)
    cm = srgb(mid) if mid else lerp(cb, ct, .5)
    cs = srgb(stripe) if stripe else None
    ce = srgb(edge) if edge else None
    i0 = len(p.v)
    r = y = 0.
    ry = rot(0, az, 0)
    if m is not None:
        ry = m @ ry
    for k in range(nv + 1):
        t = k / nv
        phi = tilt + curl * t
        if k:
            ph = tilt + curl * (t - .5 / nv)
            r += math.sin(ph) * L / nv
            y += math.cos(ph) * L / nv
        f = t * 4
        a = min(3, int(f))
        w = W * (prof[a] + (prof[a + 1] - prof[a]) * (f - a))
        nr, ny = -math.cos(phi), math.sin(phi)
        for j in range(nu + 1):
            s = 2 * j / nu - 1
            off = cup * w * s * s + ruffle * math.sin(s * waves + seed * 1.7 + t * 2) * t * t
            x = w * s
            if spin:
                off += x * math.sin(spin * t)
                x *= math.cos(spin * t)
            drop = .16 * L * s * s * (t ** 3) if shape in ('round', 'fan', 'spoon') else 0  # rounded tip
            q = Vector((x, y + ny * off - math.cos(phi) * drop, r + nr * off - math.sin(phi) * drop))
            p.v.append(ry @ q + Vector(at))
            c = lerp(cb, cm, t * 2) if t < .5 else lerp(cm, ct, t * 2 - 1)
            if cs and abs(s) < .5:
                c = lerp(cs, c, t * .8)
            if ce and (abs(s) > .9 or t > .95):
                c = lerp(c, ce, t)
            p.col.append(c)
    n = nu + 1
    for k in range(nv):
        for j in range(nu):
            a = i0 + k * n + j
            p.f.append([a, a + 1, a + n + 1, a + n])
            p.cls.append(cls)


def ring(p, n, L, W, base, tip, turn=0., rad=0., y=0., jitter=0., rnd=None, **kw):
    for i in range(n):
        a = TAU * (i + turn) / n
        d = (rnd.uniform(-1, 1) * jitter) if rnd else 0
        k = dict(kw)
        k['tilt'] = k.get('tilt', 0) + d
        petal(p, L * (1 + d * .3), W, base, tip, at=(math.sin(a) * rad, y, math.cos(a) * rad), az=a, seed=i, **k)


def spiral(p, n, fn):
    """Petals at the golden angle, from the heart (t=0) to the outside (t=1)."""
    for i in range(n):
        fn(i, i / max(1, n - 1), i * 2.39996)


def bead(p, at, r, color, seg=5, rings=3):
    p.ball(at, r, color, S, seg, rings)


def cap(p, y=-1.4, r=2., h=2.6, color=GREEN):
    p.lathe((0, y, 0), [(.7, -.8), (r, h * .45), (r * .9, h)], color, S, 6)


def sepals(p, n=5, L=4.5, tilt=1.2, curl=.7):
    ring(p, n, L, 1, GREEN, LEAF, shape='lance', nu=1, nv=2, tilt=tilt, curl=curl, y=-.4)


# ------------------------------------------------------------- the flowers
def rose(p):
    def f(i, t, a):
        petal(p, 6.6 + t * 2.2, 2.2 + t * 3.1, '#8e0f22', '#e0263f', at=(math.sin(a) * (.2 + 1.5 * t), t * -.6, math.cos(a) * (.2 + 1.5 * t)),
              az=a, tilt=-.05 + t * .72, curl=-.42 + t * 1.15, cup=.75 - .4 * t, mid='#c4152f', nu=3, seed=i, ruffle=.25 * t)
    spiral(p, 21, f)
    cap(p); sepals(p)


def tulip(p):
    for k, (tu, r) in enumerate(((0, 1), (.5, 1.5))):
        ring(p, 3, 12, 4.7, '#ffe08a', '#ff5f9e', turn=tu, rad=r * .5, tilt=.72 + .1 * k, curl=-1.0, cup=.42, shape='tulip', nu=4, nv=5, mid='#ff86b4')
    for i in range(3):
        bead(p, (math.sin(i * 2.1) * .9, 5, math.cos(i * 2.1) * .9), (.4, 1.4, .4), '#4a3626', 4, 3)


def sunflower(p):
    ring(p, 15, 8.6, 1.9, '#f08a00', '#ffc81f', rad=3.6, tilt=1.35, curl=.15, cup=.25, shape='point', nu=2, nv=3, mid='#ffb400')
    ring(p, 15, 7.8, 1.8, '#ef8300', '#ffd23c', turn=.5, rad=3.4, y=.5, tilt=1.1, curl=.1, cup=.25, shape='point', nu=2, nv=3, mid='#ffbb0a')
    p.lathe((0, .3, 0), [(4.6, -.6), (4.9, .5), (3.9, 1.6), (2, 1.7), (0, 1.3)], '#5a3216', S, 14)
    for i in range(26):
        a, r = i * 2.39996, .75 * math.sqrt(i + .5)
        bead(p, (math.sin(a) * r, 2, math.cos(a) * r), .46, '#8a5524' if i > 10 else '#6d7a2c', 4, 2)
    cap(p, r=3.6)


def lily(p):
    for k in (0, 1):
        ring(p, 3, 12.5, 2.9 + .5 * k, '#cfe6a0', '#fffafc', turn=.5 * k, rad=.7, tilt=.42 + .08 * k, curl=1.5, cup=.3, shape='point', nu=2, nv=5, mid='#ffffff', stripe='#ff9cc4')
    for i in range(6):
        a = TAU * (i + .25) / 6
        q = (math.sin(a) * 3.4, 8, math.cos(a) * 3.4)
        p.rod((0, 1, 0), q, .2, '#d5eab0', S, seg=3, caps=1)
        bead(p, q, (.55, .5, 1.1), '#c4571a', 4, 3)
    p.rod((0, 1, 0), (.5, 9.4, .5), .3, '#cfe6a0', S, seg=3, caps=1)


def daisy(p):
    ring(p, 17, 7.6, 1.35, '#f3f1e2', '#ffffff', rad=2, tilt=1.28, curl=.2, cup=.2, shape='strap', nu=2, nv=2)
    p.lathe((0, .2, 0), [(2.9, -.3), (3, .6), (2, 1.7), (0, 2.1)], '#ffbf1a', S, 10)
    for i in range(12):
        a, r = i * 2.39996, .7 * math.sqrt(i + .5)
        bead(p, (math.sin(a) * r, 2.2 - r * .32, math.cos(a) * r), .38, '#f29d00', 4, 2)
    cap(p, r=2.4)


def lavender(p):
    for (x, z, lean, h) in ((0, 0, 0, 17), (3.2, 1, .2, 14), (-3, 1.4, -.2, 14.6), (.3, -2.6, .02, 13)):
        at = lambda y: (x * .3 + math.sin(lean) * y + x * .2, y - 1.5, z * .4 + z * y * .035)
        p.rod((0, -2, 0), at(h), .28, '#7f9d6a', S, seg=3, caps=1)
        for k in range(7):
            y = h * (.34 + .66 * k / 6)
            r = 1.35 * (1 - .5 * (k / 6) ** 2)
            cx, cy, cz = at(y)
            for j in range(4):
                a = TAU * j / 4 + k * .8
                bead(p, (cx + math.sin(a) * r * .8, cy, cz + math.cos(a) * r * .8), (r * .62, r * .8, r * .62), ('#8a63d8', '#a583ee', '#7450c4')[(j + k) % 3], 4, 2)


def orchid(p):
    p.rod((0, -1, 0), (.6, 5, 0), .35, '#6f8f4a', S, seg=4, caps=1)
    p.rod((.6, 5, 0), (0, 13, 0), .3, '#6f8f4a', S, seg=4, caps=1)
    for (x, y, z, k, ry) in ((0, 4.5, 3.6, 1, 0), (-4.6, 9.6, .8, .84, -.5), (4.6, 10.4, .8, .8, .5)):
        m = rot(0, ry, 0) @ rot(1.0)
        at = (x, y, z)
        for a in (PI, PI - TAU / 3, PI + TAU / 3):
            petal(p, 5.6 * k, 1.7 * k, '#c98be8', '#e9c6fb', at, a, 1.35, .15, .15, 'point', 2, 3, m=m)
        for a in (PI - 1.15, PI + 1.15):
            petal(p, 6 * k, 3.3 * k, '#a94fd6', '#dba4f6', at, a, 1.2, .2, .12, 'spoon', 3, 3, m=m, seed=a, ruffle=.25)
        petal(p, 3.8 * k, 1.9 * k, '#ffd84d', '#a1128f', at, 0, .5, 1.1, .6, 'fan', 2, 3, m=m, mid='#c2249f')
        bead(p, m @ Vector((0, 1, 0)) * k + Vector(at), .85 * k, '#fff2fb', 5, 3)
    bead(p, (.4, 14, 0), (1, 1.5, 1), '#b98be0', 5, 3)


def peony(p):
    rnd = random.Random(3)
    def f(i, t, a):
        petal(p, 5.6 + t * 2.6, 2.2 + t * 1.9, '#f06a9c', '#ffd3e2', at=(math.sin(a) * 1.9 * t, .4 - t, math.cos(a) * 1.9 * t), az=a + rnd.uniform(-.3, .3),
              tilt=.02 + t * .9 + rnd.uniform(-.1, .1), curl=-.55 + t * .5, cup=.55, shape='fan', mid='#ff9dc0', nu=3, nv=3, ruffle=.75, waves=5, seed=i)
    spiral(p, 26, f)
    ring(p, 7, 9.6, 4.3, '#f27aa8', '#ffc4d8', rad=1.2, y=-1, tilt=1.05, curl=.05, cup=.38, shape='round', nu=3, nv=3, ruffle=.4)
    cap(p, -2.2)


def hydrangea(p):
    p.ball((0, 4.2, 0), (6.1, 5.5, 6.1), '#6f97da', S, 10, 6)
    n = 34
    for i in range(n):
        y = 1 - 1.55 * (i + .5) / n
        r = math.sqrt(1 - y * y)
        a = i * 2.39996
        d = Vector((math.sin(a) * r, y, math.cos(a) * r))
        m = Vector((0, 1, 0)).rotation_difference(d).to_matrix() @ rot(0, i * 1.3, 0)
        c = (('#7fb2f5', '#a9d0ff'), ('#8a9bf0', '#b9c2ff'), ('#6aa5ee', '#94c5ff'))[i % 3]
        at = Vector((0, 4.2, 0)) + Vector((d.x * 6.5, d.y * 5.9, d.z * 6.5))
        for k in range(4):
            petal(p, 2.7, 1.4, c[0], c[1], at, TAU * k / 4, 1.25, 0, .1, 'round', 1, 2, m=m)
        bead(p, at + d * .2, .42, '#f4f8ff', 4, 2)
    ring(p, 3, 8, 3, LEAF, DARK, rad=1, y=-1.4, tilt=1.35, curl=.3, cup=.25, shape='point')


def gerbera(p):
    ring(p, 19, 8.8, 1.35, '#ff5a1c', '#ff8f3a', rad=1.8, tilt=1.34, curl=.12, cup=.22, shape='strap', nu=2, nv=2)
    ring(p, 17, 6.8, 1.2, '#ff6a24', '#ffa04c', turn=.5, rad=1.6, y=.5, tilt=1.12, curl=.15, cup=.22, shape='strap', nu=2, nv=2)
    ring(p, 13, 2.8, .5, '#ffcf5a', '#ffe59a', rad=1.8, y=.7, tilt=.75, shape='strap', nu=1, nv=1)
    p.lathe((0, .6, 0), [(2.3, 0), (2.3, .7), (1.3, 1.2), (0, .9)], '#4a1f1a', S, 9)
    cap(p, r=2.4)


def iris(p):
    for k in range(3):
        a = TAU * k / 3
        petal(p, 11.5, 3.7, '#ffd23c', '#6b46c8', az=a, tilt=.75, curl=1.9, cup=-.12, shape='spoon', nu=4, nv=6, mid='#8358dc', stripe='#fff0a6', ruffle=.55, waves=5, seed=k)
        petal(p, 10, 3.2, '#9a78ea', '#c3a8ff', az=a + PI / 3, tilt=.5, curl=-.95, cup=.42, shape='round', nu=4, nv=5, ruffle=.45, waves=5, seed=k + 5)
        petal(p, 5, 1.3, '#8b66e0', '#b79cf8', az=a, tilt=.6, curl=.5, cup=.4, shape='strap', nu=2, nv=2, at=(0, .8, 0))
    p.lathe((0, -2.4, 0), [(.9, -1.5), (1.4, .4), (1.1, 2.6)], GREEN, S, 6)


def babybreath(p):
    rnd = random.Random(9)
    for i in range(24):
        a, r = i * 2.39996, 1.45 * math.sqrt(i + .3)
        q = Vector((math.sin(a) * r, 11.5 - r * .55 + rnd.uniform(-1.2, 1.2), math.cos(a) * r))
        k = Vector((q.x * .3, 3 + rnd.uniform(-1, 1), q.z * .3))
        if i % 3 == 0:
            p.rod((0, -1, 0), k, .16, '#7fae72', S, seg=3, caps=1)
        p.rod(k, q, .12, '#8fbb80', S, seg=3, caps=1)
        for j in range(3):
            petal(p, 1.25, .85, '#f3f7e6', '#ffffff', q, TAU * j / 3 + i, .8, .3, .2, 'round', 1, 1)
        bead(p, q + Vector((0, .3, 0)), .78, '#ffffff', 5, 3)


def chrysanthemum(p):
    def f(i, t, a):
        petal(p, 3.6 + t * 4.2, .85 + .3 * t, '#e39a00', '#ffe04a', at=(math.sin(a) * 1.5 * t, 1.2 - t * 1.6, math.cos(a) * 1.5 * t), az=a, tilt=.1 + t * 1.42,
              curl=-.8 + t * .3, cup=.4, shape='strap', nu=1, nv=3, mid='#ffc928')
    spiral(p, 74, f)
    cap(p, -1.8)


def carnation(p):
    rnd = random.Random(5)
    def f(i, t, a):
        petal(p, 6.4 + t * .9, 2.9 + t * .9, '#e8506e', '#ff8fa3', at=(0, 1.2 - t * 1.4, 0), az=a, tilt=.02 + t * 1.3 + rnd.uniform(-.1, .1), curl=.1 + .15 * t,
              cup=.3, shape='fan', nu=5, nv=3, ruffle=.85, waves=8, seed=i, edge='#ffe3e8')
    spiral(p, 21, f)
    p.lathe((0, -4.4, 0), [(.8, 0), (1.5, 1), (1.6, 4.6), (2.1, 5.8)], '#6ba85c', S, 7)


def daffodil(p):
    for k in (0, 1):
        ring(p, 3, 8.6, 3.1, '#f7c600', '#ffe95c', turn=.5 * k, rad=1, y=.2 * k, tilt=1.32, curl=.05, cup=.16, shape='point', nu=2, nv=3)
    n = 12
    p.lathe((0, .2, 0), [(1.7, 0), (2.3, 2), (2.7, 4.6)], '#ff9412', S, n)
    ring(p, n, 2.2, .85, '#ff8a08', '#ff6a00', rad=2.6, y=4.5, tilt=.6, curl=.6, shape='fan', nu=2, nv=1, ruffle=.4)
    p.lathe((0, 4.1, 0), [(2.5, 0), (0, -.6)], '#c95e00', S, 8)
    bead(p, (0, 5, 0), (.6, 1.3, .6), '#ffd84d', 5, 3)


def frangipani(p):
    for (x, y, z, k, rx, ry) in ((0, 2.6, 1.2, 1, .1, 0), (-5.4, .6, -1.6, .74, .35, -1.2), (5, .4, -2.4, .74, .35, 1.4)):
        m = rot(0, ry, 0) @ rot(rx)
        for i in range(5):
            petal(p, 8 * k, 2.9 * k, '#ffa800', '#ffffff', (x, y, z), TAU * i / 5, 1.22, .22, .06, 'round', 3, 4, mid='#fff0b0', spin=.4, m=m)
        p.rod((0, -1.4, 0), (x, y, z), .5, '#a9c98a', S, seg=4, caps=1)
    petal(p, 8.6, 2.6, DARK, LEAF, (0, -1, 0), PI, 1.2, .2, .2, 'point')


def dahlia(p):
    def f(i, t, a):
        petal(p, 3 + t * 5, 1 + .75 * t, '#5d0a1e', '#d3244c', at=(math.sin(a) * 1.6 * t, 1.6 - t * 1.8, math.cos(a) * 1.6 * t), az=a, tilt=.05 + t * 1.42,
              curl=-.45 + t * .5, cup=.75, shape='point', nu=2, nv=2, mid='#9c1236')
    spiral(p, 58, f)
    cap(p, -1.8)


def poppy(p):
    for k in (0, 1):
        ring(p, 2, 9.4, 6.4, '#4a0a10', '#ff4a2e', turn=.5 * k, rad=.8, y=.2 * k, tilt=.98 - .14 * k, curl=.1, cup=.24, shape='fan', nu=6, nv=4, ruffle=.75, waves=8, mid='#ec2a1c')
    p.lathe((0, 0, 0), [(1.2, 0), (1.9, 1.6), (1.8, 2.8), (0, 3.4)], '#7f9a4c', S, 8)
    for i in range(16):
        a = TAU * i / 16
        q = (math.sin(a) * 3.1, 2.2 + (i % 2) * .7, math.cos(a) * 3.1)
        bead(p, q, (.4, .55, .4), '#1f1626', 4, 2)


def jasmine(p):
    for (x, y, z, k, rx, ry) in ((0, 4.4, 1.4, 1, .1, 0), (-4.6, 2.4, 1.8, .85, .5, -1.1), (4.6, 2.8, 1, .85, .5, 1.2), (.4, 3, -4, .8, .5, PI)):
        m = rot(0, ry, 0) @ rot(rx)
        at = (x, y, z)
        for l in (0, 1):
            for i in range(7):
                petal(p, (4.6 - l * 1.3) * k, 1.35 * k, '#eef4d8', '#ffffff', (x, y + l * .35, z), TAU * (i + l * .5) / 7, 1.2 - l * .4, .1, .2, 'round', 2, 2, m=m)
        bead(p, (x, y + .8, z), .7 * k, '#fff3b0', 5, 3)
        p.rod((0, -1.4, 0), at, .24, '#6fa35c', S, seg=3, caps=1)
    for (x, y, z) in ((-2.6, 6.6, -2), (2.8, 6.8, -1.8)):
        p.rod((0, 0, 0), (x, y, z), .2, '#6fa35c', S, seg=3, caps=1)
        bead(p, (x, y + 1, z), (.8, 1.6, .8), '#fbfff0', 5, 3)
    ring(p, 5, 7.4, 2.3, DARK, LEAF, rad=.6, y=-.6, tilt=1.1, curl=.35, cup=.2, shape='point')


def sakura(p):
    br = '#6b4636'
    pts = [(0, -2, 0), (1, 5, 0), (-.6, 11, .6), (.6, 17, 0)]
    for a, b in zip(pts, pts[1:]):
        p.rod(a, b, .55, br, S, seg=5, caps=1)
    p.rod((1, 5, 0), (5.4, 10.4, 1), .4, br, S, seg=4, caps=1)
    p.rod((-.4, 9, .4), (-5, 13.4, .6), .36, br, S, seg=4, caps=1)
    for i, (x, y, z) in enumerate(((1.6, 5, 2.2), (-2, 8, 2), (5.6, 10.6, 1.8), (3.2, 8, -1), (1, 12.4, 2), (-5.2, 13.6, 1.4), (-2.6, 11.6, -.8), (.7, 17.2, .8), (2.2, 15, .6), (-1.4, 15.2, 1))):
        m = rot(0, i * 1.1 - 2, 0) @ rot(.8 + .2 * (i % 2))
        for k in range(5):
            petal(p, 2.9, 1.45, '#f590b6', '#ffd9e6', (x, y, z), TAU * k / 5 + i, 1.15, .1, .2, 'spoon', 2, 2, m=m)
        bead(p, m @ Vector((0, .4, 0)) + Vector((x, y, z)), .55, '#e0457e', 4, 2)


def lotus(p):
    for n, L, W, ti, cu, y, tu in ((8, 10, 3, 1.05, -.55, -.4, 0), (8, 10.4, 3, .72, -.5, 0, .5), (6, 9.4, 2.7, .42, -.42, .3, .2)):
        ring(p, n, L, W, '#ffe9f1', '#f0569a', turn=tu, rad=1.6, y=y, tilt=ti, curl=cu, cup=.42, shape='point', nu=2, nv=4, mid='#ffbdd6')
    p.lathe((0, 0, 0), [(1, 0), (1.9, 3), (2.3, 4), (0, 4.1)], '#d8c93e', S, 9)
    for i in range(14):
        a = TAU * i / 14
        p.rod((math.sin(a) * 1.6, 1, math.cos(a) * 1.6), (math.sin(a) * 3, 4.2, math.cos(a) * 3), .2, '#ffc93a', S, seg=3, caps=1)
    cap(p)


def hibiscus(p):
    for i in range(5):
        petal(p, 10.6, 4.7, '#7a0a2c', '#ff5a5f', at=(0, 0, 0), az=TAU * i / 5, tilt=.75, curl=.72, cup=.06, shape='fan', nu=4, nv=5, ruffle=.7, waves=6, mid='#f0263f', spin=.25, seed=i)
    p.rod((0, .5, 0), (1.4, 12, 2.4), .5, '#ffb3b8', S, .4, seg=5, caps=1)
    for i in range(13):
        t = .5 + .5 * i / 12
        a = i * 2.4
        bead(p, (1.4 * t + math.sin(a) * 1, .5 + 11.5 * t, 2.4 * t + math.cos(a) * 1), .5, '#ffd63a', 4, 2)
    cap(p); sepals(p, 5, 4, .9, .3)


def ranunculus(p):
    def f(i, t, a):
        petal(p, 5 + t * 1.9, 2 + t * 2.7, '#ff8a2e', '#ffb867', at=(math.sin(a) * 2.6 * t, 1.1 - 1.7 * t, math.cos(a) * 2.6 * t), az=a, tilt=.12 + t * .62,
              curl=-1.5 + t * .75, cup=.45, shape='round', nu=3, nv=3, mid='#ffa04a')
    spiral(p, 30, f)
    bead(p, (0, 4.6, 0), (1.5, 1, 1.5), '#8fae3c', 6, 4)
    cap(p); sepals(p)


def strelitzia(p):
    m = rot(0, PI / 2, 0)
    p.loft([(-3.4, 0, -.6, .7, .8, 1), (0, 0, .6, 1.5, 1.8, 1), (6, 0, 2, 1.1, 1.3, 1), (14, 0, 4.4, .15, .15, 1)], '#4c8f56', S, 7, r=m)
    p.loft([(0, 0, 2.2, 1, .5, 1), (6, 0, 3.1, .8, .5, 1), (12, 0, 4.4, .1, .1, 1)], '#d8425c', S, 6, r=m)
    for i, (lean, L) in enumerate(((-.35, 12.4), (-.02, 13.6), (.36, 12.6), (.72, 11), (-.7, 10.4))):
        petal(p, L, 1.5, '#ff7a00', '#ffb52e', (i * .9 - 1, 1.4, 0), PI / 2 if lean >= 0 else -PI / 2, abs(lean), .12, .75, 'lance', 2, 4, mid='#ff9412', seed=i)
        petal(p, L, 1.3, '#ff7a00', '#ffb52e', (i * .9 - 1, 1.4, .3), 0, .2 + .05 * i, .1, .5, 'lance', 2, 3, mid='#ff9412')
    petal(p, 11, 1.1, '#2b3fae', '#4f6bff', (2, 2, .4), PI / 2, .85, .15, .8, 'lance', 2, 3)


FLOWERS = [rose, tulip, sunflower, lily, daisy, lavender, orchid, peony, hydrangea, gerbera, iris, babybreath, chrysanthemum, carnation,
           daffodil, frangipani, dahlia, poppy, jasmine, sakura, lotus, hibiscus, ranunculus, strelitzia]


# ------------------------------------------------------------- the shop
def stem():
    """A 30-unit stem hanging down from the flower, with two leaves."""
    m = Model('stem'); p = m.part('body')
    p.cyl((0, -15, 0), .55, 30, '#5b9a4b', S, 5, top=.5)
    petal(p, 9, 1.9, DARK, '#6fb35c', (0, -12, 0), .6, .5, .9, .3, 'lance', 2, 3)
    petal(p, 8, 1.7, DARK, '#6fb35c', (0, -8, 0), .6 + PI, .5, .9, .3, 'lance', 2, 3)
    return m


def bucket():
    m = Model('bucket'); p = m.part('body')
    p.lathe((0, 0, 0), [(6.8, 0), (7.2, .6), (9.1, 13), (9.6, 13.6), (9.5, 14.4), (8.6, 14), (0, 11.5)], W, 'tint', 13)
    for y in (3.4, 10.6):
        r = 7.2 + (y - .6) / 12.4 * 1.9
        p.lathe((0, y, 0), [(r - .1, -.5), (r + .35, 0), (r + .1, .5)], W, 'tint', 13)
    return m


W = '#ffffff'


def wrap():
    """Paper cone around the bouquet: two layers with folded, wavy corners; the tie is at y = 0."""
    m = Model('wrap'); p = m.part('body')
    for layer, (R, H, n, ph) in enumerate(((19.5, 27, 30, 0), (17.5, 23.5, 30, 1.1))):
        i0 = len(p.v)
        rows = 6
        for k in range(rows + 1):
            t = k / rows
            for i in range(n + 1):
                a = PI + (i / n - .5) * (TAU * (.99 if layer else .9))   # opens at the front (+z)
                front = abs(i / n - .5) * 2
                wave = math.sin(a * 6 + ph) * .9 * t * t + math.sin(a * 11 + ph) * .5 * t
                r = 2.2 + (R - 2.2) * (t ** .82) + wave
                h = H * (1 - .34 * front ** 2) * (1 + .08 * math.sin(a * 4 + ph)) if not layer else H * (.62 + .05 * math.sin(a * 5))
                p.v.append(Vector((math.sin(a) * r, h * t, math.cos(a) * r)))
                g = (.86 if layer else .97) + .03 * math.sin(a * 6 + ph) * t
                p.col.append([g] * 3)
        for k in range(rows):
            for i in range(n):
                a = i0 + k * (n + 1) + i
                p.f.append([a, a + 1, a + n + 2, a + n + 1]); p.cls.append('tintsheet')
    # skirt below the tie
    n, i0 = 20, len(p.v)
    for k in range(4):
        t = k / 3
        for i in range(n + 1):
            a = TAU * i / n
            r = 2.2 + 5 * t + math.sin(a * 7) * .7 * t
            p.v.append(Vector((math.sin(a) * r, -12.5 * t - math.sin(a * 3) * .7 * t, math.cos(a) * r)))
            p.col.append([.92 - .06 * t] * 3)
    for k in range(3):
        for i in range(n):
            a = i0 + k * (n + 1) + i
            p.f.append([a, a + 1, a + n + 2, a + n + 1]); p.cls.append('tintsheet')
    return m


def strip(p, pts, w, cls='tintsheet', side=(1, 0, 0), g=1.):
    """A ribbon through points; `w` is the half width, one number or one per point."""
    i0 = len(p.v)
    sd = Vector(side)
    for k, q in enumerate(pts):
        for s in (-1, 1):
            p.v.append(Vector(q) + sd * (w if isinstance(w, (int, float)) else w[k]) * s)
            p.col.append([g] * 3)
    for k in range(len(pts) - 1):
        a = i0 + k * 2
        p.f.append([a, a + 1, a + 3, a + 2]); p.cls.append(cls)


def bow():
    m = Model('bow'); p = m.part('body')
    p.lathe((0, 0, 0), [(2.5, -1.7), (3, -1.2), (3, 1.2), (2.5, 1.7)], W, 'tintsheet', 12)
    for s in (-1, 1):
        t = [TAU * k / 14 for k in range(15)]
        loop = [(s * (4.6 - 4.6 * math.cos(a)), 1 + 1.1 * (1 - math.cos(a)), 4 + 1.9 * math.sin(a)) for a in t]
        strip(p, loop, [.9 + 1.15 * (1 - math.cos(a)) for a in t], side=(-s * .15, 1, 0), g=.96)
        strip(p, [(s * .4, 0, 4), (s * 1.8, -4, 4.8), (s * 2.6, -8.6, 4.4), (s * 4.4, -13, 5.2)], 1.35, side=(1, s * .25, 0), g=.9)
    p.ball((0, .9, 4.2), (1.7, 1.6, 1.4), W, 'tintsheet', 8, 6)
    return m


def roll():
    m = Model('roll'); p = m.part('body')
    p.cyl((0, 9.5, 0), 4.6, 19, W, 'tint', 16, bevel=.4)
    for y in (0, 19):
        p.cyl((0, y, 0), 1.5, 1, '#c79a68', seg=8)
    strip(p, [(4.55, 9.5, 0), (5.6, 9.5, 3), (6.2, 9.5, 6.4), (7.6, 9.5, 8.2)], 9.3, side=(0, 1, 0), g=.93)
    return m


def spool():
    m = Model('spool'); p = m.part('body')
    for y in (.8, 8.2):
        p.cyl((0, y, 0), 5.8, 1.5, '#e8c394', seg=16, bevel=.3)
    p.cyl((0, 4.5, 0), 4.7, 6.2, W, 'tint', 16)
    strip(p, [(0, 4.5, 4.75), (3, 4.4, 5.1), (6, 3, 6.4), (7.4, .4, 8)], 2.3, side=(0, 1, 0), g=.95)
    return m


def plant():
    m = Model('plant'); p = m.part('body')
    p.lathe((0, 0, 0), [(6, 0), (8, 11), (8.8, 11), (8.8, 13.4), (7.6, 13.4), (7, 12), (0, 12)], '#e58a63', seg=14)
    def f(i, t, a):
        petal(p, 20 + 8 * math.sin(i * 2.3), 3.4, DARK, '#7cc06a', (0, 12, 0), a, .12 + t * .55, .55 + .3 * t, .25, 'point', 2, 4)
    spiral(p, 15, f)
    return m


def window():
    m = Model('window'); p = m.part('body')
    n = 12
    arch = [(-26, 0), (26, 0)] + [(26 * math.cos(PI * k / n), 44 + 26 * math.sin(PI * k / n)) for k in range(n + 1)]
    big = [(x * 1.13, (y - 34) * 1.09 + 34) for x, y in arch]
    p.poly((0, 0, 0), big, 3, '#ffffff')
    p.poly((0, 0, 1.2), arch, 1.6, '#bfe8ff', 'glow')
    for (x, w, a, b) in ((0, 1.1, 1, 70), (-13, .8, 1, 66), (13, .8, 1, 66)):
        p.box((x, (a + b) / 2, 2.4), (w * 2, b - a, 1.6), '#ffffff')
    for y in (22, 44):
        p.box((0, y, 2.4), (52, 1.8, 1.6), '#ffffff')
    p.box((0, -4, 5), (64, 3.4, 12), '#ffffff', bevel=.8)
    return m


# ------------------------------------------------------------- the customers
def person():
    m = Model('person')
    b = m.part('body')
    for s in (-1, 1):
        b.rod((s * 4.2, 10, 0), (s * 4.4, 4, 0), 3.6, '#4b5a86', r1=3.2, seg=8)
        b.loft([(-4, s * 4.6, 2, 2.9, 2, .6), (1, s * 4.6, 2.4, 3.4, 2.4, .6), (6.3, s * 4.8, 1.8, 2.8, 1.8, .85)], '#f7f2ea', seg=8)
    b.lathe((0, 9, 0), [(7.6, 0), (9, 2.5), (8.8, 8), (7.6, 14.5), (4.2, 18), (3, 19)], W, 'shirt', 14, s=(1, 1, .84))
    b.lathe((0, 26, 0), [(4.4, 0), (4.6, 1.6)], '#fff6ea', seg=12, s=(1, 1, .9))
    h = m.part('head', (0, 28, 0))
    h.ball((0, 38, 0), (10.6, 10, 9.8), W, 'skin', 18, 12)
    for s in (-1, 1):
        h.ball((s * 10.4, 37, 0), (1.6, 2.4, 1.6), W, 'skin', 8, 5)
        h.ball((s * 6, 34.8, 8), (1.9, 1.2, .8), '#ff9fa0', seg=8, rings=4)
        h.ball((s * 3.8, 38.2, 9), (1.35, 1.9, .8), '#2a2433', seg=8, rings=6)
        h.ball((s * 3.8 + .4, 39, 9.65), (.45, .55, .3), W, seg=5, rings=3)
        h.rod((s * 2.6, 42, 9), (s * 5.4, 42.2, 8.2), .45, '#5a3d2e', seg=4, caps=1)
    h.ball((0, 36, 9.8), (.9, .75, .7), '#f0a890', seg=6, rings=4)
    h.smile((0, 34, 9.3), 5, 1.3, .42, '#8a3a4a', bend=.7)
    for s, n in ((-1, 'armL'), (1, 'armR')):
        a = m.part(n, (s * 8.4, 24, 0))
        a.rod((s * 8.4, 24, 0), (s * 11, 17.5, 1), 3, W, 'shirt', 2.7, seg=8)
        a.rod((s * 11, 17.5, 1), (s * 11.4, 13.4, 3), 2.1, W, 'skin', seg=7)
        a.ball((s * 11.4, 12.4, 3.4), 2.5, W, 'skin', 8, 6)
    return m


def hairs():
    out = []
    def new(i):
        m = Model(f'hair{i}'); p = m.part('body', (0, 28, 0)); out.append(m); return p
    back = lambda p, sc=1: p.ball((0, 39.8, -1.5), (11.1 * sc, 9.9, 9.9 * sc), W, 'hair', 16, 9)
    def fringe(p, n=6, y=45.2, r=9.4):
        for i in range(n):
            a = (i / (n - 1) - .5) * 1.7
            p.ball((math.sin(a) * r, y - .6 * abs(a) * 3, math.cos(a) * r * .86), (2.6, 3.1, 1.7), W, 'hair', 7, 5, r=rot(0, a, 0) @ rot(-.35))
    p = new(0); back(p); fringe(p)                                                     # short
    p = new(1); back(p, 1.03); fringe(p, 5)                                            # long hair, a flower tucked in
    p.loft([(-9, 0, 33, 9.6, 10, .8), (-3, 0, 32, 11.6, 11.5, .8), (1, 0, 33, 11.2, 9, .8)], W, 'hair', 14)
    for k in range(5):
        p.ball((9.6 + math.sin(TAU * k / 5) * 1.6, 43 + math.cos(TAU * k / 5) * 1.6, 5), 1.15, '#ff8fb8', seg=6, rings=4)
    p.ball((10, 43, 5.8), .9, '#ffd84d', seg=6, rings=4)
    p = new(2)                                                                         # hijab
    p.lathe((0, 38, -2.8), [(11.9, -9), (12.2, 0), (11.4, 6), (7.6, 10.4), (0, 12)], W, 'hair', 18, s=(1, 1, .8), r=rot(-.1))
    p.lathe((0, 20, .6), [(12.4, -2), (12.6, 1), (10.6, 5.4), (7.6, 8.6)], W, 'hair', 16, s=(1, 1, .9))
    p.torus((0, 37.6, 5.6), 9.4, 1.9, W, 'hair', 20, 6, r=rot(PI / 2 - .12, 0, 0), s=(1, 1, .98))
    p.ball((4, 27.4, 9.6), 1.2, '#ffd84d', seg=7, rings=5)
    p = new(3); back(p); p.ball((0, 50.6, -3), (5.4, 4.8, 5), W, 'hair', 10, 7); fringe(p, 5, 45.6)   # bun and glasses
    for s in (-1, 1):
        p.torus((s * 3.9, 38.2, 9.9), 3, .4, '#7a4b2e', seg=14, sides=4, r=rot(PI / 2, 0, 0))
        p.rod((s * 6.8, 38.6, 9.4), (s * 10.4, 38.8, 1), .35, '#7a4b2e', seg=4, caps=1)
    p.rod((-1, 38.6, 10.2), (1, 38.6, 10.2), .35, '#7a4b2e', seg=4, caps=1)
    p = new(4); back(p, .99)                                                           # cap
    p.lathe((0, 42.4, -.6), [(11.4, 0), (11.6, 2.4), (10, 6.6), (5.4, 9.4), (0, 10)], '#ffcf4d', seg=16, s=(1, 1, .94))
    p.loft([(6, 0, 43.4, 9.4, .8, 1), (13.5, 0, 42.2, 8, .7, 1), (16.5, 0, 41.6, 4.6, .5, 1)], '#f2b52a', seg=12)
    return out


def models():
    out = []
    for i, fn in enumerate(FLOWERS):
        m = Model(f'f{i}'); fn(m.part('body')); out.append(m)
    return out + [stem(), bucket(), wrap(), bow(), roll(), spool(), plant(), window(), person(), *hairs()]
