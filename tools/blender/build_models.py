"""Models for Main Yuk!, made with Blender.

    pip install bpy
    python tools/blender/build_models.py

    python tools/blender/build_models.py flower     (only that pack)

Writes models/zombie.glb, mow.glb and flower.glb (what the game loads) and an
editable .blend next to this file for each.
"""
import math
import os
import sys
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import Model, build, rot, TAU  # noqa: E402
import flowers  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
W = '#ffffff'   # recoloured classes stay white here: the game multiplies its colour in
INK = '#2a2433'
PI = math.pi


def eyes(p, y, z, dx, size, pupil=0.5, look=(0, 0), odd=1.0, seg=10, rings=6):
    for s in (-1, 1):
        k = size * (odd if s > 0 else 1)
        p.ball((s * dx, y, z), (k, k * 1.08, k * 0.62), W, seg=seg, rings=rings)
        p.ball((s * dx + look[0], y + look[1], z + k * 0.46), (k * pupil, k * pupil * 1.1, k * 0.28), INK, seg=seg - 2, rings=rings - 1)


# ------------------------------------------------------------------ zombies
# Size: 1 unit = the zombie's radius in the game. They face +z.
def zombie(kind):
    m = Model(f'zombie{kind}')
    fat, runner, jumper = kind == 2, kind == 1, kind == 3
    w = {0: 1.0, 1: 0.86, 2: 1.5, 3: 0.94}[kind]
    pants = {0: '#4a5170', 1: '#e2574c', 2: '#6b5a48', 3: '#7a5fb0'}[kind]
    body = m.part('body')
    jag = lambda i: 0.09 if i % 2 else -0.05
    if fat:
        body.lathe((0, 0.52, 0), [(.62, 0), (.8, .22), (.83, .42), (.66, .74), (.36, .98), (.2, 1.02)], W, 'shirt', 14, jag=jag, s=(1, 1, .92))
        body.ball((0, .7, .14), (.7, .32, .69), W, 'skin', 12, 6)
        body.ball((0, .72, .82), (.06, .05, .03), '#5d7a45', seg=6, rings=4)
        for y, z in ((1.02, .76), (1.24, .62)):
            body.ball((0, y, z), (.065, .065, .045), '#ffe9a8', seg=6, rings=4)
    else:
        body.lathe((0, .56, 0), [(.42 * w, 0), (.45 * w, .2), (.42 * w, .5), (.3 * w, .74), (.16, .8)], W, 'shirt', 12, jag=jag, s=(1, 1, .84))
        body.lathe((0, .5, 0), [(.3 * w, 0), (.38 * w, .1), (.36 * w, .22)], pants, seg=10, s=(1, 1, .84))
    if kind == 0:  # office zombie: crooked tie, one pocket
        body.poly((0.02, .96, .39), [(-.07, .2), (-.1, -.26), (0, -.38), (.1, -.26), (.07, .2)], .05, '#ff5d73', r=rot(-.1, 0, .12))
        body.box((0, 1.19, .33), (.15, .1, .1), '#e0415a', bevel=.03)
    if runner:  # race number
        body.box((0, .98, .355), (.42, .3, .05), W, bevel=.015, r=rot(-.06))
        body.text((0, .98, .385), '7', .3, '#e2574c', r=rot(-.06), depth=.012)
    if jumper:  # dungarees
        body.box((0, .86, .385), (.46, .36, .06), pants, bevel=.02)
        for s in (-1, 1):
            body.box((s * .19, 1.14, .3), (.08, .32, .06), pants, bevel=.02, r=rot(-.42))
            body.ball((s * .19, 1.0, .415), .045, '#ffd84d', seg=6, rings=4)

    neck = 1.5 if fat else 1.3
    head = m.part('head', (0, neck, 0))
    hr = .62 if fat else .58 if runner else .62
    hy = neck + hr * .82
    head.ball((0, hy, 0), (hr * 1.06, hr * .96, hr * .94), W, 'skin', 14, 9)
    for s in (-1, 1):
        head.ball((s * hr * 1.02, hy - .06, 0), (.1, .15, .09), W, 'skin', 6, 4)
    # one eye bigger than the other: silly, not scary
    ey = hy + (.0 if runner else .02 if jumper else .08)
    eyes(head, ey, hr * .78, .225, .175, .46, look=(.02, -.01), odd=1.22, seg=8, rings=5)
    head.ball((0, ey - .17, hr * .96), (.07, .06, .07), W, 'skin', 6, 4)
    if not jumper and not runner:
        for s in (-1, 1):
            up = .05 if s > 0 else 0
            head.rod((s * .12, ey + .27 + up, hr * .84), (s * .34, ey + .25 + up * 1.8, hr * .74), .034, W, 'hair', seg=4, caps=1)
    # a goofy grin with two teeth
    head.ball((0, hy - .3, hr * .83), (.21, .1, .09), '#5b2c3a', seg=8, rings=4, r=rot(.35))
    head.box((-.08, hy - .235, hr * .97), (.085, .075, .05), W, bevel=.015, r=rot(.3))
    head.box((.1, hy - .37, hr * .9), (.075, .06, .05), W, bevel=.015, r=rot(.4))
    if not runner and not jumper:  # stitches
        head.rod((-.38, hy + .33, hr * .62), (-.17, hy + .46, hr * .63), .018, '#46603a', seg=4, caps=1)
        for k in range(3):
            x, y, z = -.35 + .075 * k, hy + .35 + .045 * k, hr * .635
            head.rod((x - .025, y + .05, z), (x + .025, y - .05, z + .02), .015, '#46603a', seg=3, caps=1)
    if kind in (0, 2):
        n = 7 if kind == 0 else 3
        for k in range(n):
            a = (k - (n - 1) / 2) * (.34 if kind == 0 else .3)
            z = (-.1 if k % 2 else .08)
            head.lathe((math.sin(a) * hr * .8, hy + math.cos(a) * hr * .8, z), [(.13, 0), (.1, .14), (0, .36 if k % 2 else .28)], '#ffffff', 'hair', 6, r=rot(z * 2.2, 0, -a * 1.3))
        if kind == 0:
            head.ball((0, hy + .2, -.16), (hr * 1.0, hr * .82, hr * .86), W, 'hair', 11, 6)
    if runner:
        head.ball((0, hy + .16, -.1), (hr * 1.02, hr * .88, hr * .92), W, 'hair', 11, 6)
        head.lathe((0, hy + .29, -.01), [(hr * 1.04, -.07), (hr * 1.05, .05), (hr * .97, .1)], '#ff4d6d', seg=14, s=(1, 1, .95), r=rot(-.12))
        for s in (-1, 1):   # headband tails flying behind
            head.poly((s * .09, hy + .2, -hr * 1.06), [(-.06, .05), (-.05, -.42), (0, -.34), (.07, -.44), (.06, .05)], .03, '#ff4d6d', r=rot(.9, 0, s * .25))
    if jumper:   # propeller cap
        head.lathe((0, hy + .22, -.02), [(hr * 1.04, 0), (hr * 1.0, .1), (hr * .74, .32), (hr * .3, .43), (0, .45)], '#ffd84d', seg=12)
        for k in range(3):
            a = TAU * k / 3 + .5
            head.ball((math.sin(a) * hr * .72, hy + .46, math.cos(a) * hr * .72 - .02), (.13, .1, .13), '#ff6f91', seg=6, rings=4)
        head.loft([(-hr * 1.45, 0, hy + .24, .27, .02, 1), (-hr * .8, 0, hy + .26, .37, .03, .8)], '#5fc4ff', seg=10)   # worn backwards
        head.cyl((0, hy + .74, -.02), .025, .16, '#5b5f7a', seg=6)
        prop = m.part('prop', (0, hy + .82, -.02))
        for s in (-1, 1):
            prop.ball((s * .2, hy + .82, -.02), (.2, .025, .07), '#ff4d6d', seg=8, rings=4, r=rot(s * .35))

    sx, sy = (.74, 1.24) if fat else (.42 * w + .06, 1.18)
    for s, nm in ((-1, 'armL'), (1, 'armR')):
        a = m.part(nm, (s * sx, sy, 0))
        a.rod((s * sx, sy, 0), (s * sx, sy, .3), .16 if fat else .135, W, 'shirt', .17 if fat else .15, seg=7, caps=1)
        a.rod((s * sx, sy, .34), (s * sx * .96, sy + .02, .76), .1, W, 'skin', .09, seg=6, caps=1)
        a.ball((s * sx * .95, sy + .01, .88), (.14, .1, .14), W, 'skin', 7, 4)
        for k in (-1, 0, 1):
            a.rod((s * sx * .95 + k * .08, sy + .02, .95), (s * sx * .95 + k * .11, sy - .05, 1.12), .045, W, 'skin', .035, seg=4, caps=1)

    lx = .36 if fat else .2 * w + .02
    for s, nm in ((-1, 'legL'), (1, 'legR')):
        l = m.part(nm, (s * lx, .56, 0))
        if jumper:
            l.rod((s * lx, .52, 0), (s * lx, .4, 0), .14, pants, seg=8)
            for k in range(3):   # springs
                l.torus((s * lx, .3 - k * .085, 0), .11, .03, '#c9d2e6', seg=8, sides=3)
            l.loft([(-.16, s * lx, .06, .1, .07, .7), (.05, s * lx, .07, .14, .08, .7), (.26, s * lx, .05, .11, .06, .8)], '#ff6f91', seg=8)
        else:
            l.rod((s * lx, .52, 0), (s * lx, .2, 0), .2 if fat else .145, pants, r1=.16 if fat else .12, seg=7, caps=1)
            shoe = '#ffffff' if runner else '#4b3a3a'
            l.loft([(-.15, s * lx, .08, .1, .08, .7), (.04, s * lx, .1, .14, .1, .7), (.28, s * lx, .065, .12, .065, .85)], shoe, seg=8)
            if runner:
                l.box((s * lx, .02, .06), (.27, .04, .42), '#5fc4ff', bevel=.015)
    return m


# ------------------------------------------------------------------ police
def cop():
    m = Model('cop')
    b = m.part('body')
    navy, dark = '#2f3b7a', '#23264a'
    for s in (-1, 1):
        b.rod((s * 4.4, 10, 0), (s * 4.8, 4, 0), 4, navy, r1=3.4, seg=8)
        b.loft([(-4, s * 5, 2, 3, 2, .6), (1, s * 5, 2.4, 3.6, 2.4, .6), (6.5, s * 5.2, 1.8, 3, 1.8, .85)], '#2b2b3b', seg=8)
    b.lathe((0, 9, 0), [(7.2, 0), (8.8, 2.5), (9, 8), (7.8, 15), (4, 18.4), (3, 19)], W, 'tint', 14, s=(1, 1, .84))
    b.lathe((0, 11.2, 0), [(8.9, -1.4), (9.3, 0), (9.15, 1.4)], dark, seg=14, s=(1, 1, .85))
    b.box((0, 11.2, 8), (4, 3, 1.4), '#ffd84d', bevel=.4)
    b.box((8.6, 10.2, 1), (2.6, 5, 4.4), dark, bevel=.7)
    b.box((-8.6, 10.8, -1), (2.6, 4, 3.6), dark, bevel=.7)
    # reflective vest band and POLISI patch on the back (what the camera sees most)
    b.lathe((0, 17, 0), [(9.0, -1.1), (9.05, 1.1)], '#fff7c2', seg=14, s=(1, 1, .85))
    b.box((0, 21.4, -7), (12.8, 4.8, 1.6), navy, bevel=.4, r=rot(.14))
    b.text((0, 21.4, -7.85), 'POLISI', 3.9, W, r=rot(0, PI, 0) @ rot(-.14), depth=.12)
    b.poly((-4, 21.6, 7.5), [(math.sin(TAU * k / 10) * (2.6 if k % 2 == 0 else 1.4) * -1, math.cos(TAU * k / 10) * (2.6 if k % 2 == 0 else 1.4)) for k in range(10)], .8, '#ffd84d', r=rot(-.16))
    b.box((4.6, 22.5, 6.9), (2.2, 3.6, 1.6), dark, bevel=.4, r=rot(-.2))

    h = m.part('head', (0, 28, 0))
    h.ball((0, 38, 0), (10.6, 10, 9.8), '#ffd9b8', seg=16, rings=10)
    for s in (-1, 1):
        h.ball((s * 10.4, 37, 0), (1.6, 2.4, 1.6), '#ffcba3', seg=8, rings=5)
        h.ball((s * 5.8, 34.6, 8.1), (1.8, 1.1, .8), '#ff9fa8', seg=8, rings=4)
        h.rod((s * 2.4, 42.2, 9), (s * 5.4, 42.4, 8.1), .5, '#5a3d2e', seg=4, caps=1)
    eyes(h, 38.4, 8.4, 3.7, 2, .62, look=(0, 0))
    h.smile((0, 34.6, 9.3), 5, 1.2, .42, '#8a3a4a', bend=.7)
    h.ball((0, 39.2, -1.8), (10.9, 8.6, 9.4), '#5a3d2e', seg=14, rings=8)   # hair
    h.lathe((0, 43.4, -.4), [(10.4, 0), (10.6, 3.2)], dark, seg=16)
    h.lathe((0, 46.4, -.4), [(10.6, 0), (13, 3.4), (12.6, 5), (6, 6.4), (0, 6.6)], navy, seg=16, r=rot(.06))
    h.loft([(6.5, 0, 44.2, 9.4, .7, 1), (13, 0, 42.8, 8, .6, 1), (15, 0, 42.3, 5, .5, 1)], '#1c1e38', seg=12)
    h.poly((0, 48.2, 12), [(math.sin(TAU * k / 10) * (2.8 if k % 2 == 0 else 1.5) * -1, math.cos(TAU * k / 10) * (2.8 if k % 2 == 0 else 1.5)) for k in range(10)], 1, '#ffd84d', r=rot(-.3))

    # both arms reach forward to the weapon, which sits at (3, 24, 14)
    a = m.part('arms', (0, 24, 0))
    for sx, hx, hz in ((-1, 1.5, 17), (1, 4.6, 12)):
        a.rod((sx * 8.6, 24, 0), (sx * 7.5 if sx < 0 else 8.2, 21.6, 7), 3.2, W, 'tint', 2.9, seg=8)
        a.rod((sx * 7.5 if sx < 0 else 8.2, 21.6, 7), (hx, 22.6, hz - 1.4), 2.7, W, 'tint', 2.4, seg=8)
        a.ball((hx, 22.8, hz), (2.6, 2.5, 2.6), '#ffd9b8', seg=8, rings=6)
    return m


def guns():
    """Toy blasters, one per weapon in js/modes/zombie.js. Grip at the origin, barrel to +z."""
    out = []
    grip = lambda p, c: p.box((0, -1.6, 0), (2.2, 5, 3), c, bevel=.5, r=rot(-.22))
    # 0 cure pistol
    m = Model('gun0'); p = m.part('body'); grip(p, '#5b5f7a')
    p.loft([(-2.5, 0, 2, 1.6, 1.8, .4), (7, 0, 2, 1.6, 1.8, .4), (9, 0, 2, 1.2, 1.3, .8)], '#ffffff', seg=8)
    p.cyl((0, 2, 10), 1.1, 3, '#ff6fa5', seg=8, r=rot(PI / 2)); out.append(m)
    # 1 spray (wide)
    m = Model('gun1'); p = m.part('body'); grip(p, '#7a4b2e')
    p.loft([(-5, 0, 2, 1.8, 2, .5), (6, 0, 2, 2, 2.1, .5)], '#ffb15c', seg=8)
    p.lathe((0, 2, 6), [(1.8, 0), (2.2, 5), (4.6, 10), (4, 10.2), (1.4, 6)], '#ff8a3d', seg=10, r=rot(PI / 2)); out.append(m)
    # 2 rapid
    m = Model('gun2'); p = m.part('body'); grip(p, '#3b3f55')
    p.loft([(-6, 0, 2.2, 2, 2.4, .5), (6, 0, 2.2, 2.2, 2.4, .5)], '#5fc4ff', seg=8)
    for k in range(4):
        a = TAU * k / 4 + .4
        p.cyl((math.sin(a) * 1.2, 2.2 + math.cos(a) * 1.2, 10.5), .75, 10, '#e8ecf8', seg=6, r=rot(PI / 2))
    p.cyl((0, 2.2, 13), 2.3, 1.4, '#3b6fd0', seg=10, r=rot(PI / 2))
    p.cyl((0, -2.4, 4.6), 2.6, 3, '#ffd84d', seg=10, bevel=.5, r=rot(0, 0, PI / 2)); out.append(m)
    # 3 bubble bomb: held, then thrown whole
    m = Model('gun3'); p = m.part('body')
    p.ball((0, 4, 0), 5.6, '#3d3a52', seg=14, rings=9)
    p.lathe((0, 4, 0), [(5.62, -1), (5.75, 0), (5.62, 1)], '#ff86c4', seg=14, r=rot(0, 0, .3))
    p.cyl((0, 9.7, 0), 2, 1.8, '#8a93ad', seg=8, bevel=.3)
    p.rod((0, 10.4, 0), (1, 12.4, 0), .5, '#e8d6b0', seg=5, caps=1)
    p.rod((1, 12.4, 0), (2.8, 13.4, 0), .5, '#e8d6b0', seg=5, caps=1)
    p.ball((3.2, 13.6, 0), 1.1, '#ffb52e', 'glow', 6, 4)
    for q in (0, PI):   # a cheeky face on both sides
        e = rot(0, q, 0)
        for s in (-1, 1):
            at = e @ Vector((s * 1.9, 5.8, 4.9))
            p.ball(at, (1.15, 1.35, .7), W, seg=8, rings=5, r=e)
            p.ball(e @ Vector((s * 1.8, 5.7, 5.5)), (.6, .75, .3), INK, seg=6, rings=4, r=e)
    out.append(m)
    # 4 rainbow laser
    m = Model('gun4'); p = m.part('body'); grip(p, '#ffffff')
    p.loft([(-5, 0, 2.2, 1.4, 1.8, .7), (0, 0, 2.2, 2.4, 2.8, .7), (6, 0, 2.2, 1.5, 1.6, .8)], '#ffffff', seg=10)
    for k, c in enumerate(('#ff5d73', '#ffb15c', '#ffe066', '#6fdc8c', '#5fc4ff')):
        p.torus((0, 2.2, 6.6 + k * 1.6), 2.3 - k * .2, .6, c, seg=10, sides=4, r=rot(PI / 2))
    p.ball((0, 2.2, 14.6), 1.5, '#ff86c4', seg=8, rings=5); out.append(m)
    # 5 ice blaster
    m = Model('gun5'); p = m.part('body'); grip(p, '#3b6fd0')
    p.loft([(-5, 0, 2, 1.8, 2, .5), (7, 0, 2, 1.7, 1.8, .5)], '#bfeaff', seg=8)
    p.ball((0, 5.4, 0), (2.4, 2.4, 3.2), '#8fd8ff', seg=8, rings=5)
    for k in range(5):
        a = TAU * k / 5
        p.lathe((math.sin(a) * 1.5, 2 + math.cos(a) * 1.5, 7), [(.8, 0), (.6, 2), (0, 6)], '#e6f9ff', seg=5, r=rot(PI / 2 - math.cos(a) * .25, math.sin(a) * .25, 0))
    out.append(m)
    return out


def police_car():
    m = Model('car')
    b = m.part('body')
    navy, trim = '#34449c', '#3b3f55'
    # lower shell: nose at +z, tail at -z; flat hood at y = 54
    b.loft([(-97, 0, 34, 50, 13, .35), (-92, 0, 36, 57, 18, .3), (-60, 0, 36, 60, 19, .22), (50, 0, 35, 60, 19, .22), (84, 0, 34.5, 57, 18.5, .28), (96, 0, 31, 49, 13, .4)], W, seg=20)
    b.loft([(-93.5, 0, 33, 57, 5.5, .2), (-60, 0, 33, 61, 5.5, .15), (50, 0, 33, 61, 5.5, .15), (86, 0, 33, 57.6, 5.5, .2)], navy, seg=12)
    # cabin with wrap-around glass and a flat roof at y = 88
    b.loft([(-66, 0, 60, 46, 11, .3), (-46, 0, 69, 49, 17.5, .25), (30, 0, 69, 49, 17.5, .25), (52, 0, 58, 47, 7, .3)], '#6db9e8', 'glass', seg=16)
    b.box((0, 85.6, -8), (100, 5, 80), W, bevel=2.2)
    for s in (-1, 1):
        for (z0, y0, z1, y1) in ((52, 53, 31, 86), (-66, 53, -46, 86), (-6, 52, -6, 86)):
            b.rod((s * 48.4, y0, z0), (s * 47.6, y1, z1), 3, W, seg=6, caps=1)
        b.box((s * 60, 46, 14), (2, 2.4, 10), '#cfd6e6', bevel=.8)
        b.box((s * 60, 46, -26), (2, 2.4, 10), '#cfd6e6', bevel=.8)
        b.rod((s * 50, 58, 40), (s * 60, 60, 40), 1.6, trim, seg=6, caps=1)
        b.ball((s * 63, 61, 40), (5, 5, 3.4), W, seg=8, rings=6)
        for z in (62, -62):   # wheel arches
            b.torus((s * 59, 17, z), 20, 3.4, trim, seg=9, sides=5, r=rot(0, 0, PI / 2) @ rot(0, PI, 0), arc=PI)
        b.text((s * 61.5, 33, -6), 'POLISI', 12, W, r=rot(0, s * PI / 2, 0), depth=.3)
        b.ball((s * 41, 38, 91), (9, 7, 6), '#fff6c9', 'glow', 10, 6)
        b.torus((s * 41, 38, 92), 8.6, 1.4, '#cfd6e6', seg=12, sides=4, r=rot(PI / 2), s=(1, .8, 1))
        b.box((s * 44, 38, -95.4), (15, 7, 4), '#ff4d5e', bevel=1.5)
    # a friendly face: grille smile + bumpers
    b.loft([(92, 0, 31, 22, 5.5, .8), (97.4, 0, 31, 20, 4.4, .9)], trim, seg=12)
    for k in range(-2, 3):
        b.box((k * 7.4, 31, 97.6), (2, 7, 1), '#cfd6e6', bevel=.4)
    b.loft([(86, 0, 18, 58, 5.4, .5), (98, 0, 18, 54, 5.4, .5), (101, 0, 18, 46, 4, .6)], '#cfd6e6', seg=12)
    b.loft([(-101, 0, 18, 48, 4, .6), (-98, 0, 18, 54, 5.4, .5), (-88, 0, 18, 58, 5.4, .5)], '#cfd6e6', seg=12)
    b.box((0, 18, 101.4), (24, 7, 1), W, bevel=.4)
    b.text((0, 18, 101.8), 'YUK 1', 6, navy, depth=.3)
    b.text((0, 53.6, 72), 'POLISI', 25, navy, r=rot(-PI / 2), depth=.7)
    b.cyl((-30, 104, -40), .8, 34, trim, seg=5, r=rot(-.18))
    # roof platform the crew stands on; widened by the game for big teams
    rk = m.part('rack', (0, 88, -14))
    rk.box((0, 88.6, -20), (96, 1.6, 40), '#58608a', bevel=.6)
    for z in (-39, -1):
        rk.rod((-46, 91, z), (46, 91, z), 1.2, '#cfd6e6', seg=5, caps=1)
    # light bar
    s = m.part('siren', (0, 88, 24))
    s.box((0, 89.4, 24), (66, 3, 14), trim, bevel=1)
    s.box((-17, 94.4, 24), (28, 9, 11), W, 'sirenR', bevel=2.6)
    s.box((17, 94.4, 24), (28, 9, 11), W, 'sirenB', bevel=2.6)
    s.box((0, 93.6, 24), (6, 7, 9), W, bevel=1.4)
    for i, (sx, z) in enumerate(((-1, 62), (1, 62), (-1, -62), (1, -62))):
        w = m.part(f'wheel{i}', (sx * 54, 17, z))
        r = rot(0, 0, -sx * PI / 2)
        w.lathe((sx * 54, 17, z), [(11, -8), (15.6, -8), (17, -5.5), (17, 5.5), (15.6, 8), (11, 8.4), (10.4, 6)], '#2c2c3a', seg=16, r=r)
        w.cyl((sx * 60.4, 17, z), 10.4, 2, '#e8ecf8', seg=12, r=r)
        for k in range(5):
            a = TAU * k / 5
            w.ball((sx * 61.4, 17 + math.cos(a) * 6, z + math.sin(a) * 6), (1, 2.1, 2.1), '#8a93ad', seg=6, rings=4)
        w.ball((sx * 61.4, 17, z), (2, 3, 3), '#ffd84d', seg=8, rings=5)
    return m


# ------------------------------------------------------------------ street + garden
def tree(name, pine=False):
    """Trunk radius ~7, about 95 tall. Class `leaf` takes the crown colour."""
    m = Model(name)
    p = m.part('body')
    p.lathe((0, 0, 0), [(10.5, 0), (7.5, 5), (6, 20), (6.4, 44)], '#a4764c', seg=8)
    p.rod((3, 26, 0), (15, 42, 4), 2.6, '#a4764c', r1=1.8, seg=6, caps=1)
    if pine:
        for y, r, h in ((26, 31, 36), (46, 25, 34), (66, 18, 34)):
            p.lathe((0, y, 0), [(r * .5, 3), (r, 0), (r * .9, 4), (r * .42, h * .62), (0, h)], W, 'leaf', 10)
    else:
        for x, y, z, r in ((0, 66, 0, 26), (-17, 56, 5, 17), (18, 57, -3, 18), (3, 54, 16, 16), (-2, 58, -17, 17), (5, 84, 3, 17)):
            p.ball((x, y, z), (r, r * .92, r), W, 'leaf', 10, 7)
    return m


def lamp():
    m = Model('lamp')   # arm reaches towards +x
    p = m.part('body')
    c = '#5b5f7a'
    p.lathe((0, 0, 0), [(8, 0), (7, 4), (3.6, 8), (2.8, 14), (2.4, 100)], c, seg=8)
    p.rod((0, 98, 0), (12, 110, 0), 2.2, c, seg=6, caps=1)
    p.rod((12, 110, 0), (34, 109, 0), 2.2, c, seg=6, caps=1)
    p.lathe((36, 101, 0), [(11, 0), (10, 3), (4, 9), (0, 10)], c, seg=10)
    p.ball((36, 100.5, 0), (8, 6, 8), '#fff2b3', 'glow', 10, 6)
    return m


def house():
    """Townhouse, front to +z, about 150 x 130 x 150. Class `wall` is recoloured."""
    m = Model('house')
    p = m.part('body')
    p.box((0, 46, 0), (146, 92, 120), W, 'wall', bevel=2)
    p.box((0, 4, 0), (152, 8, 126), '#cdbfae', bevel=1.5)
    # gable roof
    p.poly((0, 91, 0), [(-73, 0), (73, 0), (0, 52)], 118, W, 'wall')
    for s in (-1, 1):
        p.box((s * 40, 118, 0), (100, 7, 138), '#f07f7f', bevel=2.4, r=rot(0, 0, -s * .62))
    p.box((38, 138, -24), (16, 40, 16), '#c98a6b', bevel=1.4)
    p.box((38, 159, -24), (20, 5, 20), '#e8d6c5', bevel=1.4)
    p.box((0, 30, 61), (32, 60, 4), '#fff7ee', bevel=1)
    p.box((0, 29, 63), (26, 54, 3), '#a96f49', bevel=1)
    p.ball((8, 28, 65.5), 1.8, '#ffd84d', seg=6, rings=4)
    p.box((0, 66, 70), (46, 4, 22), '#f07f7f', bevel=1.2, r=rot(.22))
    p.box((0, 3, 74), (42, 6, 22), '#cdbfae', bevel=1.2)
    for s in (-1, 1):
        p.box((s * 47, 50, 61), (34, 36, 3), '#fff7ee', bevel=1)
        p.box((s * 47, 50, 62.4), (27, 29, 2), '#fff0a8', 'glow')
        p.box((s * 47, 50, 63.6), (2.4, 29, 1.4), '#fff7ee')
        p.box((s * 47, 50, 63.6), (27, 2.4, 1.4), '#fff7ee')
        p.box((s * 47, 29.5, 65), (38, 7, 9), '#b07a52', bevel=1.2)
        for k in range(4):
            p.ball((s * 47 - 13 + k * 8.6, 35, 66), (4.2, 4, 4.2), ('#ff86c4', '#ffd84d', '#ff6f6f', '#c28bff')[k], seg=6, rings=5)
    p.cyl((0, 110, 60), 9, 3, '#fff0a8', 'glow', seg=12, r=rot(PI / 2))
    p.torus((0, 110, 60.6), 9.4, 1.8, '#fff7ee', seg=12, sides=4, r=rot(PI / 2))
    return m


def villa():
    """The long house behind the garden, front to +z, 420 wide."""
    m = Model('villa')
    p = m.part('body')
    p.box((0, 72, 0), (420, 144, 118), '#ffe3d1', bevel=3)
    p.box((0, 7, 0), (430, 14, 126), '#cdbfae', bevel=2)
    for s in (-1, 1):
        p.box((0, 166, s * 34), (460, 9, 100), '#f07f7f', bevel=3, r=rot(s * .68))
        p.poly((s * 205, 143, 0), [(-59, 0), (59, 0), (0, 52)], 8, '#ffe3d1', r=rot(0, PI / 2, 0))
    p.box((130, 208, -14), (26, 56, 26), '#c98a6b', bevel=2)
    p.box((130, 237, -14), (32, 7, 32), '#e8d6c5', bevel=2)
    p.box((0, 46, 60), (66, 92, 5), '#fff7ee', bevel=1.4)
    p.box((0, 44, 62.6), (56, 84, 4), '#a96f49', bevel=1.4)
    p.box((0, 62, 65), (36, 30, 2), '#fff0a8', 'glow')
    p.ball((20, 40, 67), 3, '#ffd84d', seg=8, rings=5)
    # striped awning
    for k in range(8):
        p.box((-49 + k * 14, 104, 78), (14, 4, 42), ('#ff8fb8', W)[k % 2], bevel=1.2, r=rot(.34))
    for s in (-1, 1):
        for x in (92, 164):
            p.box((s * x, 86, 60), (50, 52, 4), '#fff7ee', bevel=1.2)
            p.box((s * x, 86, 62), (42, 44, 3), '#8fd0f5', 'glass')
            p.box((s * x, 86, 64), (3, 44, 2), '#fff7ee')
            p.box((s * x, 86, 64), (42, 3, 2), '#fff7ee')
            for t in (-1, 1):
                p.box((s * x + t * 32, 86, 61), (13, 54, 4), '#7cc7a8', bevel=1.2)
            p.box((s * x, 54, 66), (54, 11, 14), '#b07a52', bevel=2)
            for k in range(5):
                p.ball((s * x - 20 + k * 10, 63, 67), (6, 5.6, 6), ('#ff86c4', '#ffd84d', '#ff6f6f', W, '#c28bff')[k], seg=6, rings=5)
    return m


def mower():
    m = Model('mower')
    b = m.part('body')
    dark, steel = '#3b3f55', '#cfd6e6'
    # cutting deck
    b.lathe((0, 5, 4), [(17, -3), (20.4, -2), (20.4, 1.4), (17, 3.4)], '#ffd84d', seg=18, s=(1, 1, .92))
    b.torus((0, 5, 4), 20.4, 1, dark, seg=18, sides=4, s=(1, 1, .92))
    b.box((-20, 5.4, 5), (8, 4, 9), dark, bevel=1, r=rot(0, 0, .3))        # clippings chute
    # chassis, rounded hood, fenders
    b.loft([(-20, 0, 13, 10, 4.6, .5), (-14, 0, 13.4, 11.4, 5.4, .4), (8, 0, 13, 11, 5, .4), (20, 0, 12, 9, 4, .5)], W, 'tint', seg=12)
    b.loft([(3, 0, 19.5, 9.6, 6.6, .55), (8, 0, 20.4, 10.6, 7.4, .55), (18, 0, 18.6, 10, 6.8, .6), (23.4, 0, 16.4, 7.6, 4.6, .8)], W, 'tint', seg=14)
    b.loft([(21.5, 0, 16, 6, 3.2, .8), (24.4, 0, 15.8, 5.2, 2.6, .9)], dark, seg=10)
    for s in (-1, 1):
        b.ball((s * 5.6, 20.4, 21.4), (2.5, 2.5, 1.8), '#fff6c9', 'glow', 8, 6)
        b.box((s * 15.4, 15.6, -11.5), (9, 3, 19), W, 'tint', bevel=1.4)
        b.box((s * 10.7, 21, 11), (.8, 1.6, 10), W, bevel=.3)
    b.rod((8.6, 24, 13), (8.6, 33, 11), 1.1, steel, seg=6, caps=1)          # exhaust
    b.box((0, 20, -8.4), (15, 4.6, 13), dark, bevel=1.8)
    b.box((0, 27.6, -15.2), (15, 13, 4), dark, bevel=1.8, r=rot(-.16))
    # grass bag at the back
    b.loft([(-32, 0, 13.6, 9.4, 5.4, .5), (-29, 0, 14.6, 11.6, 7.2, .4), (-19.6, 0, 14.6, 11.6, 7.2, .4)], '#7ec46b', seg=12)
    b.loft([(-31, 0, 21, 10, 1.4, .5), (-20, 0, 21.4, 11, 1.4, .4)], '#5fa552', seg=10)
    b.rod((0, 20, 6), (0, 28.6, 2.4), 1.1, steel, seg=6, caps=1)
    b.torus((0, 29.4, 2), 5.4, 1.1, dark, seg=12, sides=5, r=rot(-.42))

    d = m.part('driver', (0, 22, -8))
    skin = '#ffd9b8'
    d.lathe((0, 21.5, -8), [(5.8, 0), (6.8, 3), (6.2, 9), (3.4, 13), (2.6, 14)], W, seg=12, s=(1, 1, .86))
    d.lathe((0, 21.5, -8), [(6.1, 0), (7.1, 3), (6.9, 5.6)], '#4f7cc8', seg=12, s=(1, 1, .88))
    for s in (-1, 1):
        d.rod((s * 5.2, 26, -12.6), (s * 3.6, 34.4, -11.4), 1.1, '#4f7cc8', seg=5, caps=1)
        d.rod((s * 3.4, 23, -5), (s * 4.6, 23.4, 3), 3, '#4f7cc8', r1=2.6, seg=7)
        d.rod((s * 4.6, 22.6, 3), (s * 4.8, 17.6, 5), 2.4, '#4f7cc8', seg=6, caps=1)
        d.rod((s * 6, 33, -8), (s * 7.4, 29.4, -3), 2.3, W, r1=2.1, seg=7)
        d.rod((s * 7.4, 29.4, -3), (s * 5, 30.4, 1), 1.7, skin, seg=6)
        d.ball((s * 4.7, 30.8, 1.8), 2.1, skin, seg=7, rings=5)
    h = m.part('head', (0, 35, -8))
    h.ball((0, 43.4, -8), (9.2, 8.7, 8.6), skin, seg=16, rings=10)
    for s in (-1, 1):
        h.ball((s * 9, 42.4, -8), (1.4, 2, 1.4), '#ffcba3', seg=6, rings=5)
        h.ball((s * 5, 40.4, -1), (1.5, .9, .7), '#ff9fa8', seg=6, rings=4)
    eyes(h, 43.6, -.7, 3.2, 1.7, .64)
    h.smile((0, 40, .4), 4, 1, .36, '#8a3a4a', bend=.5)
    h.ball((0, 44.4, -9.6), (9.45, 7.6, 8.2), '#6b4a33', seg=14, rings=8)
    h.lathe((0, 47.6, -8), [(9.3, 0), (9.1, 2.6), (6.6, 6), (2.6, 7.4), (0, 7.6)], W, 'tint', 14)
    h.ball((0, 55.4, -8), 1.2, W, seg=6, rings=4)
    h.loft([(-1, 0, 48.3, 7.6, .7, 1), (6, 0, 47.4, 6.2, .6, 1), (7.6, 0, 47, 3.6, .5, 1)], W, 'tint', seg=10)
    for i, (sx, z, r, wd) in enumerate(((-1, 15, 6, 5.4), (1, 15, 6, 5.4), (-1, -12, 8.4, 7.4), (1, -12, 8.4, 7.4))):
        x = sx * (14.6 if i < 2 else 16)
        w = m.part(f'wheel{i}', (x, r, z))
        rr = rot(0, 0, -sx * PI / 2)
        n = 14
        w.lathe((x, r, z), [(r * .6, -wd / 2), (r * .92, -wd / 2), (r, -wd / 4), (r, wd / 4), (r * .92, wd / 2), (r * .6, wd / 2)], '#2f3246', seg=n, r=rr)
        w.lathe((x, r, z), [(r * .6, -wd / 2 + .4), (r * .6, wd / 2 + .3), (r * .2, wd / 2 + 1)], '#ffd84d', seg=10, r=rr)
        for k in range(7):   # chunky tread, so spinning shows
            a = TAU * k / 7
            w.box((x, r + math.cos(a) * r * .985, z + math.sin(a) * r * .985), (wd * .9, 1.3, 2), '#454a66', r=rot(a))
    return m


def cow():
    m = Model('cow')
    b = m.part('body')
    blk, pink = '#33303f', '#ffb3c8'
    b.loft([(-22, 0, 24, 6, 6, 1), (-19, 0, 23.6, 11, 9.4, .85), (-9, 0, 23, 13.6, 11.2, .8), (6, 0, 23, 13.2, 11, .8), (15, 0, 24.6, 10.4, 9.6, .85), (20, 0, 27, 6.6, 6.6, 1)], W, seg=16)
    for x, y, z, r in ((-11.4, 27, 2, (4, 6.4, 7.6)), (11.6, 23, -9, (3.6, 6.6, 6.4)), (3, 32, -6, (7.4, 3.6, 7)), (-10.6, 20, -14, (3.6, 4.6, 4.4)), (10.8, 28, 8, (3.6, 4.4, 5))):
        b.ball((x, y, z), r, blk, seg=10, rings=6)
    b.ball((0, 13, -7), (6, 4, 6), pink, seg=10, rings=6)
    for s in (-1, 1):
        for z in (-9.4, -4.6):
            b.rod((s * 2.6, 10.6, z), (s * 2.8, 8.2, z), 1, '#ff8fb0', seg=5, caps=1)

    h = m.part('head', (0, 30, 18))
    h.rod((0, 28, 16), (0, 33, 24), 6.2, W, seg=10)
    h.torus((0, 30.6, 20.2), 6.7, 1.7, W, 'tint', 12, 6, r=rot(.95))
    h.ball((0, 23, 24.6), (3, 3.2, 3), '#ffd84d', seg=8, rings=6)
    h.ball((0, 37.4, 27), (9.4, 8.8, 8.8), W, seg=14, rings=9)
    h.ball((5.4, 40.4, 27.6), (5.4, 5.4, 7), blk, seg=10, rings=7)         # eye patch
    h.ball((0, 33.6, 34.4), (7.8, 5.6, 5.4), pink, seg=12, rings=7)
    for s in (-1, 1):
        h.ball((s * 3, 35, 39.2), (1.2, 1.5, .8), '#c9607f', seg=6, rings=4)
        h.lathe((s * 5.6, 44.4, 25), [(2, 0), (1.7, 3), (0, 7.4)], '#fff0cf', seg=7, r=rot(0, 0, -s * .42))
        h.ball((s * 12.6, 40.6, 25), (5.4, 2.6, 3), blk if s > 0 else W, seg=8, rings=6, r=rot(0, 0, -s * .3))
        h.ball((s * 13, 40.3, 26.2), (3.6, 1.4, 2.2), pink, seg=6, rings=4, r=rot(0, 0, -s * .3))
    eyes(h, 40.4, 34.2, 4.3, 2.3, .66, look=(0, -.1))
    h.ball((0, 45.6, 29), (3.6, 2.6, 3.4), '#fff0cf', seg=7, rings=5)
    h.smile((0, 31.6, 39.2), 6, 1.3, .4, '#c9607f', bend=1.2)
    for i, (x, z) in enumerate(((-7.6, 11), (7.6, 11), (-8, -13), (8, -13))):
        l = m.part(f'leg{i}', (x, 17, z))
        l.rod((x, 16, z), (x, 5, z), 4, W, r1=3.3, seg=8)
        l.lathe((x, 0, z), [(3.9, 0), (3.7, 4.4), (3, 5)], blk, seg=8)
    t = m.part('tail', (0, 28, -21))
    t.rod((0, 28, -21), (0, 16, -27), 1.1, W, seg=5, caps=1)
    t.ball((0, 13.6, -28), (2.2, 3.8, 2.2), blk, seg=7, rings=5)
    return m


def gnome():
    m = Model('gnome')
    p = m.part('body')
    p.lathe((0, 5.4, 0), [(9.6, 0), (9.8, 2), (8.4, 9), (6, 13.6)], '#4f7cff', seg=12)
    p.lathe((0, 8.6, 0), [(9.9, -1.3), (10, 1), (9.6, 1.4)], '#5a3d2e', seg=12)
    p.box((0, 8.8, 10), (4.2, 3.4, 1.2), '#ffd84d', bevel=.4)
    for s, l, a in ((-1, 'legL', 'armL'), (1, 'legR', 'armR')):
        g = m.part(l, (s * 4.2, 7.4, 0))
        g.rod((s * 4.2, 7.4, 0), (s * 4.2, 3.6, 0), 2.6, '#3f4d8f', seg=7, caps=1)
        g.loft([(-3, s * 4.2, 2, 2.9, 2, .6), (2, s * 4.2, 2.4, 3.5, 2.4, .6), (8.4, s * 4.4, 2.2, 2.6, 1.8, .9)], '#7a4b2e', seg=8)
        g = m.part(a, (s * 7, 16, 0))      # arms up under the gift; the game swings them down
        g.rod((s * 7, 16, 0), (s * 11.4, 23, 1.4), 2.6, '#4f7cff', seg=7)
        g.ball((s * 12.2, 25.4, 1.6), 2.7, '#ffd9b8', seg=7, rings=5)
    h = m.part('head', (0, 18, 0))
    h.ball((0, 22.6, 0), (7.6, 7, 7), '#ffd9b8', seg=12, rings=8)
    h.lathe((0, 20.4, 2.2), [(0, -9.6), (4.6, -5), (7.2, 0), (6.8, 3), (3, 4)], W, seg=10, s=(1, 1, .8))
    for s in (-1, 1):
        h.ball((s * 2.6, 19.8, 7.4), (3, 1.5, 1.6), W, seg=8, rings=5, r=rot(0, 0, -s * .35))
        h.ball((s * 3, 24.6, 6.2), (1, 1.3, .7), INK, seg=6, rings=5)
        h.ball((s * 4.6, 22.2, 5.7), (1.5, 1, .7), '#ff9fa8', seg=6, rings=4)
    h.ball((0, 22, 7.6), (1.9, 1.7, 1.8), '#ffb08c', seg=8, rings=6)
    h.lathe((0, 26.2, 0), [(8.2, 0), (8.4, 1.6), (6.6, 8), (4, 15)], '#ff4d6d', seg=12, r=rot(-.04))
    h.lathe((0, 40.6, .7), [(4.1, 0), (2.4, 5), (0, 9.4)], '#ff4d6d', seg=12, r=rot(.1, 0, -.42))
    h.ball((4, 49.4, 1.4), 2.1, W, seg=7, rings=5)
    return m


def gift():
    m = Model('gift')
    p = m.part('body')
    p.box((0, 0, 0), (14, 11, 14), '#ff5d8f', bevel=1)
    p.box((0, 5.8, 0), (16, 3.4, 16), '#ff7ba5', bevel=1)
    p.box((0, .6, 0), (3, 13.6, 16.4), '#ffd84d', bevel=.4)
    p.box((0, .6, 0), (16.4, 13.6, 3), '#ffd84d', bevel=.4)
    for s in (-1, 1):
        p.torus((s * 3.7, 10, 0), 3.2, 1.1, '#ffd84d', seg=10, sides=5, r=rot(PI / 2, 0, 0), s=(1.2, 1, .8))
    p.ball((0, 8.8, 0), 1.7, '#ffc22e', seg=7, rings=5)
    return m


def flower():
    m = Model('flower')
    p = m.part('body')
    p.cyl((0, 5, 0), .7, 11, '#4fa352', seg=4)
    p.poly((2, 4.4, 0), [(-1.6, -1), (1, -.4), (3, 1.6), (.4, 1.4)], .5, '#5fbf5a')
    for k in range(5):
        a = TAU * k / 5
        p.ball((math.sin(a) * 2.9, 11.4, math.cos(a) * 2.9), (1.9, .9, 2.3), W, 'petal', 5, 3, r=rot(0, a, 0) @ rot(-.4))
    p.ball((0, 11.9, 0), (1.7, 1.2, 1.7), '#ffc22e', seg=6, rings=4)
    return m


def post():
    m = Model('post')
    p = m.part('body')
    p.box((0, 15, 0), (6.4, 31, 6.4), '#e8b98a', bevel=.9)
    p.lathe((0, 30.5, 0), [(4.2, 0), (4.2, 1.6), (0, 6)], '#f6cfa4', seg=4, r=rot(0, PI / 4, 0))
    return m


def lily():
    m = Model('lily')
    p = m.part('body')
    n = 11
    v = [(0, 0, 0)] + [(math.sin(.35 + (TAU - .7) * k / n) * 9, .5, math.cos(.35 + (TAU - .7) * k / n) * 9) for k in range(n + 1)]
    p.add(v, [(0, k, k + 1) for k in range(1, n + 1)], '#4caf50')
    for k in range(6):
        a = TAU * k / 6
        p.ball((-2 + math.sin(a) * 1.9, 2, -2 + math.cos(a) * 1.9), (1, .7, 1.9), '#ffc1dc', seg=5, rings=3, r=rot(0, a, 0) @ rot(-.6))
    p.ball((-2, 2.3, -2), .9, '#ffd84d', seg=5, rings=3)
    return m


def duck():
    m = Model('duck')
    p = m.part('body')
    y = '#ffd84d'
    p.loft([(-13, 0, 9.4, 1.6, 1.4, 1), (-9, 0, 6, 6, 4, 1), (0, 0, 4.4, 8.6, 5.4, 1), (7, 0, 4.8, 6.6, 4.6, 1), (10, 0, 5.2, 4, 3, 1), (11.4, 0, 5.4, 1.4, 1.1, 1)], y, seg=12)
    p.ball((0, 14, 5), (6, 5.8, 6), y, seg=12, rings=8)
    p.rod((0, 8, 4), (0, 11, 5), 4.4, y, seg=8, caps=1)
    p.loft([(9.6, 0, 13, 2.8, 1.2, 1), (14.4, 0, 12.6, 2.4, .6, 1)], '#ff9a4d', seg=8)
    for s in (-1, 1):
        p.ball((s * 2.8, 15.6, 9.6), (.95, 1.2, .7), INK, seg=6, rings=5)
        p.ball((s * 7.8, 6.6, -1), (2, 3, 5.4), '#ffc93a', seg=8, rings=5)
    return m


# ------------------------------------------------------------------ export
PACKS = {
    'zombie': lambda: [zombie(0), zombie(1), zombie(2), zombie(3), cop(), *guns(), police_car(), tree('tree'), tree('pine', True), lamp(), house()],
    'mow': lambda: [mower(), cow(), gnome(), gift(), tree('tree'), flower(), post(), lily(), duck(), villa()],
    'flower': flowers.models,
}

for pack, make in PACKS.items():
    if sys.argv[1:] and pack not in sys.argv[1:]:
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    x, total = 0, 0
    for m in make():
        n = m.tris()
        total += n
        print(f'{pack:7} {m.name:9} {n:5} triangles, {len(m.parts)} parts')
        # the grass-level flowers and pads are tiny and many: keep their colours clean
        ao = 0.3 if m.name in ('flower', 'lily', 'villa', 'house', 'window') else 0.42
        petals = pack == 'flower' and m.name[1:].isdigit()
        build(m, bpy.context.scene.collection, ao=0.46 if petals else ao, reach=5 if petals else None, angle=179 if petals else 40)
    out = os.path.join(ROOT, 'models', f'{pack}.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE',
                              export_all_vertex_colors=False, export_texcoords=False, export_animations=False,
                              export_cameras=False, export_lights=False, export_skins=False, export_morph=False)
    print(f'{pack}: {total} triangles, {os.path.getsize(out) / 1024:.0f} KB')
    # spread the models out so the .blend is pleasant to edit
    roots = [o for o in bpy.context.scene.objects if o.parent is None]
    for r in roots:
        size = max((max(c.dimensions) for c in r.children), default=1)
        if size < 6:
            r.scale = (17, 17, 17); size *= 17
        x += size * .7; r.location.x = x; x += size * .7
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, f'{pack}.blend'), compress=True)
