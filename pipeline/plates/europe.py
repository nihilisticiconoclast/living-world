"""The EU as bare ground waiting for trees, and one great log for its forests' carbon sink (Act II, Europe).

pipeline/pledge.mjs decides where the trees go and how the map is laid; this module paints what lies
beneath them: member states in the tans of open soil, everywhere else faded back into the paper.
"""

import json
import math
import random

import cv2
import numpy as np
import relief
from balance import INK, lin
from paint import Pal, cairo, circ, rgb, tree

BARE = [(0, "#6E4A2A"), (0.26, "#9C7142"), (0.5, "#C39A62"), (0.74, "#DDBD88"), (1, "#F3E2BC")]
FRESH = [  # brighter than the old wood in Wytham: these are the only living green on the map
    Pal("#C3D76C", "#79A63C", "#3D7030", "#1D3B1E"),
    Pal("#A9CF74", "#5F9A44", "#2F6636", "#183822"),
    Pal("#D0D870", "#8CA83A", "#4B702B", "#26401C"),
]
# The part of Europe pipeline/pledge.mjs plants: no overseas regions or far islands. Same box as geo/pledge.ts.
EUROPE = (-11, 34, 35, 71)
SEAL = (0x8A, 0x3A, 0x22)  # --accent-sienna, the hand-coloured edge round the member states


def _shared_borders(name, keep):
    """Borders between two of these countries, as lines of longitude and latitude."""
    T = json.loads((relief.ATLAS / name).read_text())
    sx, sy = T["transform"]["scale"]
    tx, ty = T["transform"]["translate"]
    seen = {}
    for g in T["objects"]["countries"]["geometries"]:
        if g.get("id") not in keep:
            continue
        shapes = g["arcs"] if g["type"] == "MultiPolygon" else [g["arcs"]]
        for i in {i if i >= 0 else ~i for shape in shapes for ring in shape for i in ring}:
            seen[i] = seen.get(i, 0) + 1
    out = []
    for i in sorted(i for i, n in seen.items() if n > 1):
        x = y = 0
        line = []
        for dx, dy in T["arcs"][i]:
            x += dx
            y += dy
            line.append((x * sx + tx, y * sy + ty))
        out.append(np.array(line))
    return out


def ground(source, marks):
    """The map. marks: what pipeline/pledge.mjs wrote."""
    W, H, S, ox, oy = (marks[k] for k in ("width", "height", "scale", "x", "y"))
    f, _ = relief.laea(marks["centre"])
    region = (-60, 15, 100, 84)
    SS = 3
    states = [
        p
        for p in relief.rings("countries-10m.json", "countries", keep=set(marks["eu"]))
        if (p[0].min(0) >= EUROPE[:2]).all() and (p[0].max(0) <= EUROPE[2:]).all()
    ]
    member = relief.cut(states, f, S, W, H, ox, oy, SS, region)
    inside = cv2.resize(member, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32)[..., None] / 255
    paper = np.array(relief.SEA, float)

    # Hand-coloured edges: a wash of red-brown just inside the border, strongest at the line.
    depth = cv2.distanceTransform((member > 127).astype(np.uint8), cv2.DIST_L2, 5) / SS
    depth = cv2.resize(depth, (W, H), interpolation=cv2.INTER_AREA)[..., None]
    wash = 0.42 * np.exp(-depth / 7.0) * inside

    # The sheet has no hard edge: land fades into the paper before the picture ends.
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    rim = np.minimum.reduce([xx, W - xx, yy, H - yy])
    fade = np.clip(rim / 170, 0, 1)[..., None] ** 1.4

    def tint(shade, _):
        soil = relief.ramp(shade, BARE)
        far = paper + (relief.ramp(shade, BARE) - paper) * 0.24
        soil = soil + (np.array(SEAL, float) - soil) * wash
        return paper + (far + (soil - far) * inside - paper) * fade

    a = relief.view(
        source, "laea", S, W, H, ox, oy, marks["centre"], "land-10m.json", bounds=region, contrast=1.15, tint=tint
    )

    # Inked lines: each member's border dotted, the union's own edge firm.
    ink = np.zeros((H, W), np.uint8)
    for line in _shared_borders("countries-10m.json", set(marks["eu"])):
        if line[:, 0].max() < region[0] or line[:, 0].min() > region[2]:
            continue
        x, y = f(line[:, 0], line[:, 1])
        q = np.stack([ox + x * S, oy - y * S], -1)
        step = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))])
        for s in np.arange(0, step[-1], 5.0):
            u = [np.interp(v, step, q[:, k]) for v in (s, min(s + 2.0, step[-1])) for k in (0, 1)]
            p = (np.array(u) * 16).astype(int)
            cv2.line(ink, (int(p[0]), int(p[1])), (int(p[2]), int(p[3])), 150, 1, cv2.LINE_AA, 4)
    edge = np.zeros((H * SS, W * SS), np.uint8)
    contours, _ = cv2.findContours((member > 127).astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(edge, contours, -1, 255, 4, cv2.LINE_AA)
    edge = cv2.resize(edge, (W, H), interpolation=cv2.INTER_AREA)
    line = np.maximum(ink, np.minimum(255, edge.astype(int) * 1.1)).astype(np.float32)[..., None] / 255 * 0.86
    dark = np.array((0x3A, 0x26, 0x16), float)
    return np.clip(a + (dark - a) * line + 0.5, 0, 255).astype(np.uint8)


CELL = 132
LEAFY, FIRS = 4, 2  # each sheet: four broadleaved trees, then two firs for the north


def fir(c, x, y, h, seed, p):
    """A young fir of height h standing at (x, y): tiers of boughs, each sagging over the one below."""
    R = random.Random(seed)
    tiers = 7
    c.set_source_rgba(*p.ink, 0.9)
    c.set_line_width(h * 0.066)
    c.move_to(x, y)
    c.line_to(x, y - h * 0.3)
    c.stroke()
    c.set_source_rgb(*p.bk[1])
    c.set_line_width(h * 0.045)
    c.move_to(x, y)
    c.line_to(x, y - h * 0.3)
    c.stroke()
    for k in range(tiers):  # from the ground up
        u = k / (tiers - 1)
        foot = y - h * (0.13 + 0.66 * u)
        top = foot - h * (0.27 - 0.06 * u)
        w = h * (0.29 * (1 - u) ** 0.85 + 0.055) * R.uniform(0.92, 1.08)
        n = 7 if k < 4 else 5

        def bough(grow=0.0):
            c.new_path()
            c.move_to(x, top - grow)
            c.curve_to(x + w * 0.22, top + (foot - top) * 0.5, x + w * 0.62 + grow, foot - h * 0.045, x + w + grow, foot + grow)
            for i in range(1, n):
                q = 1 - 2 * i / n
                c.line_to(x + w * (q + 1 / n), foot - h * 0.022 + grow)
                c.line_to(x + w * q, foot + h * (0.030 - 0.018 * abs(q)) + grow)
            c.line_to(x - w - grow, foot + grow)
            c.curve_to(x - w * 0.62 - grow, foot - h * 0.045, x - w * 0.22, top + (foot - top) * 0.5, x, top - grow)
            c.close_path()

        bough(h * 0.009)
        c.set_source_rgba(*p.ink, 0.72)
        c.fill()
        bough()
        g = cairo.LinearGradient(x - w, 0, x + w, 0)
        for a, z in ((0, p.l), (0.42, p.m), (0.8, p.d), (1, p.dd)):
            g.add_color_stop_rgb(a, *z)
        c.set_source(g)
        c.fill_preserve()
        g = cairo.LinearGradient(0, top, 0, foot)  # the bough above keeps the light off the top of this one
        g.add_color_stop_rgba(0, *p.dd, 0.62 if k < tiers - 1 else 0)
        g.add_color_stop_rgba(0.62, *p.dd, 0)
        c.set_source(g)
        c.fill()


def saplings(palettes, cell=CELL, shadow=0.62):
    """A row of young trees, each with its shadow on the ground, one cell a tree."""
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, (LEAFY + FIRS) * cell, cell)
    c = cairo.Context(s)
    c.set_line_join(cairo.LINE_JOIN_ROUND)
    for i in range(LEAFY + FIRS):
        x, y = (i + 0.5) * cell, cell * 0.90
        c.save()
        c.translate(x + cell * 0.10, y - cell * 0.005)
        c.scale(cell * 0.36, cell * 0.08)
        g = cairo.RadialGradient(0, 0, 0, 0, 0, 1)
        for a, k in ((0, 1), (0.6, 0.55), (1, 0)):
            g.add_color_stop_rgba(a, 0.12, 0.07, 0.03, shadow * k)
        c.set_source(g)
        circ(c, 0, 0, 1)
        c.fill()
        c.restore()
        p = palettes[i % len(palettes)]
        if i >= LEAFY:
            fir(c, x, y, cell * 0.86, 60 + i, p)
            continue
        c.save()
        c.translate(x, 0)
        c.scale(0.74, 1)  # narrower than old trees: these are young
        tree(c, 0, y, cell * 0.84, 40 + i * 7, p, 1.0)
        c.restore()
    return s


# The promised trees, pale as a pencil sketch.
GHOSTS = [
    Pal("#FFFAEA", "#F3E9CF", "#D3C29A", "#A68F64", ink="#4A3522", bark=("#EFE2C2", "#C9B48C", "#7D6442"), ia=0.6),
    Pal("#FBF4DF", "#EBDDBB", "#C8B488", "#9A8358", ink="#4A3522", bark=("#EFE2C2", "#C9B48C", "#7D6442"), ia=0.6),
]


def _wobble(R, n=360):
    """How far from round this log is, at each degree."""
    parts = [(k, R.uniform(0, 6.283), a) for k, a in ((2, 0.016), (3, 0.012), (5, 0.007), (9, 0.0035))]
    return [1 + sum(a * math.sin(k * math.radians(i) + p) for k, p, a in parts) for i in range(n)]


def log(D=1240, seed=23):
    """The cut end of a log, without its bark, and the bark alone. Both D pixels square, the same shape."""
    R = random.Random(seed)
    w = _wobble(R)
    C, r = D / 2, D / 2 - 14
    at = lambda i, q: (  # nearer the middle the rings are rounder
        C + math.cos(math.radians(i)) * r * q * (1 + (w[i % 360] - 1) * (0.25 + 0.75 * q)),
        C + math.sin(math.radians(i)) * r * q * (1 + (w[i % 360] - 1) * (0.25 + 0.75 * q)),
    )

    def ring(c, q, rough=0.0):
        c.new_path()
        for i in range(360):
            c.line_to(*at(i, q * (1 + rough * R.uniform(-1, 1))))
        c.close_path()

    wood = cairo.ImageSurface(cairo.FORMAT_ARGB32, D, D)
    c = cairo.Context(wood)
    ring(c, 0.985)
    c.save()
    c.clip()
    g = cairo.RadialGradient(C, C, 0, C, C, r)
    for a, h in (
        (0, "#4E2412"),
        (0.03, "#7E3E1D"),
        (0.2, "#A2562B"),
        (0.42, "#AE6231"),
        (0.6, "#A9592A"),
        (0.655, "#B97138"),
        (0.70, "#DDAE6C"),
        (0.85, "#E9C68C"),
        (1, "#DDB376"),
    ):
        g.add_color_stop_rgb(a, *rgb(h))
    c.set_source(g)
    c.paint()
    for _ in range(90):  # stains, slightly warmer and cooler patches
        a, q, k = R.random() * 6.283, math.sqrt(R.random()) * r, R.uniform(40, 170)
        z = rgb(R.choice(("#F3D49C", "#6E3216", "#C77A3C", "#8C4A22")))
        g = cairo.RadialGradient(C + math.cos(a) * q, C + math.sin(a) * q, 0, C + math.cos(a) * q, C + math.sin(a) * q, k)
        g.add_color_stop_rgba(0, *z, R.uniform(0.05, 0.13))
        g.add_color_stop_rgba(1, *z, 0)
        c.set_source(g)
        c.paint()
    for _ in range(1500):  # rays: fine flecks running out from the middle
        a, q = R.random() * 360, R.uniform(0.08, 0.95)
        L = R.uniform(0.02, 0.10)
        c.move_to(*at(int(a), q))
        c.line_to(*at(int(a), min(0.985, q + L)))
        c.set_source_rgba(*rgb("#F6DDAA" if R.random() < 0.6 else "#5A2A12"), R.uniform(0.05, 0.17))
        c.set_line_width(R.uniform(0.6, 1.6))
        c.stroke()
    q, i = 0.018, 0
    while q < 0.98:  # growth rings, wide in youth and close in age
        ring(c, q, 0.0012)
        heart = q < 0.66
        c.set_source_rgba(*rgb("#4A1F0C" if heart else "#93602C"), R.uniform(0.34, 0.78))
        c.set_line_width(R.uniform(1.0, 2.6) if heart else R.uniform(0.9, 2.1))
        c.stroke()
        q += (0.0165 - 0.0065 * q) * R.uniform(0.6, 1.55)
        i += 1
    for _ in range(26):  # the saw's own tracks, straight across
        y = C + R.uniform(-1, 1) * r
        c.move_to(C - r, y - R.uniform(10, 40))
        c.curve_to(C - r * 0.3, y, C + r * 0.3, y, C + r, y - R.uniform(10, 40))
        c.set_source_rgba(*rgb("#FFF1CF" if R.random() < 0.5 else "#3A1A0A"), R.uniform(0.03, 0.08))
        c.set_line_width(R.uniform(1, 5))
        c.stroke()
    for _ in range(9):  # drying cracks, widest at the middle
        a, L = R.random() * 360, R.uniform(0.18, 0.62)
        side = 1.4 if L > 0.4 else 0.9
        q = [at(int(a), 0.012)]
        for s in (0.25, 0.5, 0.75, 1.0):
            q.append(at(int(a + R.uniform(-1.6, 1.6)) % 360, 0.012 + L * s))
        c.move_to(*q[0])
        for p in q[1:]:
            c.line_to(*p)
        for s, (x, y) in zip((0.75, 0.5, 0.25), q[-2:0:-1]):
            t = math.radians(a + 90)
            c.line_to(x + math.cos(t) * 7 * side * (1 - s), y + math.sin(t) * 7 * side * (1 - s))
        c.close_path()
        c.set_source_rgba(*rgb("#2A1006"), 0.78)
        c.fill()
    g = cairo.LinearGradient(C - r, C - r, C + r, C + r)  # light from the upper left, as everywhere else
    g.add_color_stop_rgba(0, 1, 0.95, 0.8, 0.20)
    g.add_color_stop_rgba(0.5, 1, 0.95, 0.8, 0)
    g.add_color_stop_rgba(1, 0.12, 0.05, 0.02, 0.26)
    c.set_source(g)
    c.paint()
    c.restore()

    bark = cairo.ImageSurface(cairo.FORMAT_ARGB32, D, D)
    c = cairo.Context(bark)
    c.set_fill_rule(cairo.FILL_RULE_EVEN_ODD)
    outer = [at(i, 1 + 0.018 * R.uniform(-1, 1) - (0.03 if R.random() < 0.07 else 0)) for i in range(360)]
    inner = [at(i, 0.905 + 0.006 * R.uniform(-1, 1)) for i in range(360)]

    def band():
        c.new_path()
        for path in (outer, inner):
            c.move_to(*path[0])
            for p in path[1:]:
                c.line_to(*p)
            c.close_path()

    band()
    c.set_source_rgba(*INK, 0.95)
    c.set_line_width(7)
    c.stroke()
    band()
    c.set_source(lin(C - r, C - r, C + r, C + r, "#9A7A55", "#664A31", "#37251A"))
    c.fill()
    band()
    c.save()
    c.clip()
    for _ in range(2600):  # plates and furrows
        i, q = R.randrange(360), R.uniform(0.9, 1.02)
        a, b = at(i, q), at((i + R.choice((-1, 1, 1, 2))) % 360, q + R.uniform(0.008, 0.04))
        c.move_to(*a)
        c.line_to(*b)
        light = R.random() < 0.32
        c.set_source_rgba(*rgb("#C9A97C" if light else "#1D110A"), R.uniform(0.18, 0.5) if light else R.uniform(0.25, 0.7))
        c.set_line_width(R.uniform(1.0, 3.4))
        c.stroke()
    for i in range(360):  # the thin red inner bark
        c.move_to(*at(i, 0.909))
        c.line_to(*at(i + 1, 0.909))
    c.set_source_rgba(*rgb("#7A2F16"), 0.75)
    c.set_line_width(7)
    c.stroke()
    c.restore()
    return wood, bark
