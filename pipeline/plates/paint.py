"""Ink and watercolour, painted by script: trees in the manner of the opening plate.

Everything is drawn with cairo from a seeded random generator, so the same call always paints the same
tree. Sizes are in user units; k is how many pixels one unit becomes, which decides how much detail is
worth drawing. Light comes from the upper left.
"""

import math
import random
import cairocffi as cairo


def rgb(h):
    return tuple(int(h[i : i + 2], 16) / 255 for i in (1, 3, 5))


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


class Pal:
    def __init__(s, light, mid, dark, deep, ink="#2B261A", bark=("#BDA37C", "#8F7350", "#5A4430"), ia=0.62):
        s.l, s.m, s.d, s.dd, s.ink = map(rgb, (light, mid, dark, deep, ink))
        s.bk = [rgb(b) for b in bark]
        s.ia = ia


GREENS = [
    Pal("#C2C695", "#98A272", "#6B7750", "#47523A"),
    Pal("#B7C08F", "#87986A", "#5C6E4A", "#3C4C35"),
    Pal("#CBC792", "#A5A369", "#777A48", "#4F5534"),
    Pal("#AEBB94", "#7D926F", "#556B51", "#37493A"),
]
HEART = [Pal("#EDBE7E", "#D0803A", "#97481F", "#622C14"), Pal("#E9AE6C", "#C36D30", "#8A3D1C", "#572512")]
PALE = [
    Pal(
        "#E6E2C9",
        "#D6D3B7",
        "#BDBB9D",
        "#A4A387",
        ink="#6E6852",
        bark=("#DCCFB4", "#C4B598", "#A3957A"),
        ia=0.42,
    )
]


def circ(c, x, y, r):
    c.new_sub_path()
    c.arc(x, y, r, 0, 2 * math.pi)


def clump(c, R, x, y, r, p, k, shade=0.0):
    """One mass of leaves: scalloped edge, ink outline, light from the upper left, stipple below."""
    n = max(6, int(7 + r * k / 4))
    n = min(n, 15)
    a0 = R.random() * 6.28
    rim = [
        (
            x + math.cos(a0 + i * 2 * math.pi / n) * r * (0.80 + R.random() * 0.16),
            y + math.sin(a0 + i * 2 * math.pi / n) * r * 0.86 * (0.80 + R.random() * 0.16),
            r * (0.27 + R.random() * 0.12),
        )
        for i in range(n)
    ]
    lw = max(0.35, min(1.1, 0.022 * r + 0.3)) / 1
    c.set_source_rgba(*p.ink, p.ia)
    circ(c, x, y, r * 0.88 + lw)
    for a, b, q in rim:
        circ(c, a, b, q + lw)
    c.fill()
    base = mix(p.m, p.d, shade)
    c.save()
    circ(c, x, y, r * 0.88)
    for a, b, q in rim:
        circ(c, a, b, q)
    c.clip()
    g = cairo.LinearGradient(x - r * 0.7, y - r * 1.05, x + r * 0.5, y + r * 1.05)
    g.add_color_stop_rgba(0, *mix(p.l, p.m, shade * 0.8), 1)
    g.add_color_stop_rgba(0.42, *base, 1)
    g.add_color_stop_rgba(1, *mix(p.d, p.dd, 0.25 + shade * 0.4), 1)
    c.set_source(g)
    c.paint()
    if r * k > 7:  # washes: a few soft blooms of lighter and darker pigment
        for _ in range(5):
            a, b, q = x + R.uniform(-0.7, 0.6) * r, y + R.uniform(-0.9, 0.5) * r, r * R.uniform(0.25, 0.55)
            up = b < y - 0.1 * r
            g = cairo.RadialGradient(a, b, 0, a, b, q)
            col = p.l if up else p.d
            g.add_color_stop_rgba(0, *col, 0.34)
            g.add_color_stop_rgba(1, *col, 0)
            c.set_source(g)
            circ(c, a, b, q)
            c.fill()
        # stipple, thickening towards the shaded side
        m = int(min(150, (r * k) ** 1.45 * 0.55))
        c.set_source_rgba(*p.dd, 0.62)
        for _ in range(m):
            t = R.random() ** 0.55
            a = x + R.uniform(-1, 1) * r * 0.98 + r * 0.10 * t
            b = y - r * 0.75 + t * r * 1.75
            d = max(0.32, 0.50 * min(1.3, r / 22))
            circ(c, a, b, d * R.uniform(0.7, 1.35) / max(1, k * 0.5))
        c.fill()
    c.restore()
    if r * k > 9:  # curls of leaf edge, drawn with the pen
        c.set_source_rgba(*p.ink, 0.55)
        c.set_line_width(max(0.3, lw * 0.62))
        c.set_line_cap(cairo.LINE_CAP_ROUND)
        for _ in range(int(3 + r * k / 7)):
            a, b = x + R.uniform(-0.62, 0.62) * r, y + R.uniform(-0.5, 0.62) * r
            q = r * R.uniform(0.07, 0.13)
            s = R.uniform(-0.5, 0.5)
            c.new_path()
            c.arc(a - q, b, q, math.pi + s, 2 * math.pi + s * 0.4)
            c.arc(a + q, b, q, math.pi - s * 0.4, 2 * math.pi - s)
            c.stroke()


def limb(c, x0, y0, x1, y1, w0, w1, bend, p, k):
    mx, my = (x0 + x1) / 2 + bend, (y0 + y1) / 2
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy) or 1
    nx, ny = -dy / L, dx / L

    def shape(e):
        c.new_path()
        c.move_to(x0 + nx * (w0 / 2 + e), y0 + ny * (w0 / 2 + e))
        c.curve_to(
            mx + nx * ((w0 + w1) / 4 + e),
            my + ny * ((w0 + w1) / 4 + e),
            mx + nx * ((w0 + w1) / 4 + e),
            my + ny * ((w0 + w1) / 4 + e),
            x1 + nx * (w1 / 2 + e),
            y1 + ny * (w1 / 2 + e),
        )
        c.line_to(x1 - nx * (w1 / 2 + e), y1 - ny * (w1 / 2 + e))
        c.curve_to(
            mx - nx * ((w0 + w1) / 4 + e),
            my - ny * ((w0 + w1) / 4 + e),
            mx - nx * ((w0 + w1) / 4 + e),
            my - ny * ((w0 + w1) / 4 + e),
            x0 - nx * (w0 / 2 + e),
            y0 - ny * (w0 / 2 + e),
        )
        c.close_path()

    shape(max(0.3, 0.5 / k))
    c.set_source_rgba(*p.ink, 0.8 * p.ia / 0.62)
    c.fill()
    shape(0)
    g = cairo.LinearGradient(min(x0, x1) - w0, 0, max(x0, x1) + w0, 0)
    g.add_color_stop_rgb(0, *p.bk[0])
    g.add_color_stop_rgb(0.55, *p.bk[1])
    g.add_color_stop_rgb(1, *p.bk[2])
    c.set_source(g)
    c.fill()


def scallop(c, x, y, rx, ry, n, ph, amp=0.13):
    """A closed leaf-edge: n small lobes with cusps between them."""
    m = n * 7
    first = True
    for i in range(m + 1):
        a = i * 2 * math.pi / m
        q = 1 - amp + amp * 1.25 * abs(math.sin(n * a / 2 + ph)) + 0.035 * math.sin(3 * a + ph * 2)
        X, Y = x + math.cos(a) * rx * q, y + math.sin(a) * ry * q
        (c.move_to if first else c.line_to)(X, Y)
        first = False
    c.close_path()


def bough(c, R, x, y, w, h, p, k, shade):
    """A mass of foliage: a dome of overlapping sprays, flat underneath, inked round the outside only."""
    n = max(4, min(9, int(3 + w * k / 9)))
    B = []
    for i in range(n):
        u = (i + 0.5) / n * 2 - 1
        B.append(
            (
                x + u * w * 0.36 + R.uniform(-0.03, 0.03) * w,
                y - math.sqrt(max(0, 1 - u * u)) * h * 0.20 + R.uniform(-0.06, 0.06) * h,
                w * R.uniform(0.17, 0.23),
                h * R.uniform(0.30, 0.40),
            )
        )
    for i in range(max(2, n // 2)):
        B.append(
            (
                x + R.uniform(-0.28, 0.28) * w,
                y + R.uniform(-0.02, 0.16) * h,
                w * R.uniform(0.16, 0.23),
                h * R.uniform(0.24, 0.32),
            )
        )
    S = [(a, b, q, s, max(5, min(19, int(4 + q * k * 1.0))), R.random() * 6) for a, b, q, s in B]

    def path():
        c.new_path()
        for a, b, q, s, n_, f in S:
            scallop(c, a, b, q, s, n_, f)

    lw = max(0.45 / k, min(1.0, 0.010 * w + 0.28))
    path()
    c.set_line_width(lw * 2)
    c.set_line_join(cairo.LINE_JOIN_ROUND)
    c.set_source_rgba(*p.ink, p.ia + 0.12)
    c.stroke()
    path()
    c.save()
    c.clip()
    g = cairo.LinearGradient(x - w * 0.16, y - h * 0.60, x + w * 0.12, y + h * 0.52)
    g.add_color_stop_rgb(0, *mix(p.l, p.m, shade * 0.7))
    g.add_color_stop_rgb(0.40, *mix(mix(p.l, p.m, 0.62), p.d, shade * 0.8))
    g.add_color_stop_rgb(0.78, *mix(p.d, p.m, 0.35 - 0.3 * shade))
    g.add_color_stop_rgb(1, *mix(p.d, p.dd, 0.45 + 0.4 * shade))
    c.set_source(g)
    c.paint()
    for a, b, q, s, n_, f in S:  # each spray turned towards the light
        g = cairo.RadialGradient(a - q * 0.30, b - s * 0.62, 0, a - q * 0.2, b - s * 0.4, q * 1.05)
        hi = mix(p.l, (1, 1, 0.92), 0.10) if b < y else p.m
        g.add_color_stop_rgba(0, *hi, 0.46 * (1 - shade))
        g.add_color_stop_rgba(1, *hi, 0)
        c.set_source(g)
        c.paint()
        g = cairo.LinearGradient(0, b + s * 0.1, 0, b + s)
        g.add_color_stop_rgba(0, *p.dd, 0)
        g.add_color_stop_rgba(1, *p.dd, 0.30)
        c.set_source(g)
        scallop(c, a, b, q, s, n_, f)
        c.fill()
    if w * k > 16:
        m = int(min(900, (w * k) * (h * k) * 0.075))
        c.set_source_rgba(*mix(p.dd, p.ink, 0.35), 0.72)
        r0 = max(0.40 / k, min(0.62, 0.0042 * w * k / k + 0.36 / k * 1.0))
        for _ in range(m):  # stipple: denser towards the underside
            v = R.random() ** 0.52
            a = x + R.uniform(-0.52, 0.52) * w
            b = y - h * 0.50 + v * h * 1.0
            circ(c, a, b, r0 * R.uniform(0.6, 1.25))
        c.fill()
        c.set_source_rgba(*p.ink, 0.50)
        c.set_line_width(lw * 0.62)
        c.set_line_cap(cairo.LINE_CAP_ROUND)
        for _ in range(int(4 + w * k / 6)):  # leaf edges inside the mass
            a, b = x + R.uniform(-0.42, 0.42) * w, y + R.uniform(-0.36, 0.30) * h
            q = max(1.1 / k, w * R.uniform(0.018, 0.032))
            s0 = R.uniform(-0.5, 0.5)
            c.new_path()
            for z in range(R.choice((2, 3, 3, 4))):
                c.new_sub_path()
                c.arc(
                    a + z * q * 1.8,
                    b + math.sin(z + s0) * q * 0.7,
                    q,
                    math.pi + s0 * 0.4,
                    2 * math.pi + s0 * 0.4,
                )
            c.stroke()
    c.restore()


def tree(c, x, y, h, seed, p, k=1.0, trunk=None):
    """A broadleaved tree of height h (user units) standing at (x, y). k: device pixels per user unit."""
    R = random.Random(seed)
    px = h * k
    w = h * R.uniform(0.95, 1.16)
    tw = trunk or h * R.uniform(0.080, 0.100)
    if px < 5:
        r = h * 0.42
        clump(c, R, x, y - r * 0.95, r, p, k, R.random() * 0.3)
        return
    if px < 16:
        t = max(tw, 0.8 / k)
        c.set_source_rgba(*p.bk[2], 1)
        c.rectangle(x - t / 2, y - h * 0.45, t, h * 0.45)
        c.fill()
        for dx, dy, r in ((-0.2, -0.50, 0.24), (0.21, -0.48, 0.23), (0.0, -0.72, 0.27), (0.02, -0.46, 0.22)):
            clump(c, R, x + (dx + R.uniform(-0.05, 0.05)) * w, y + dy * h, r * h, p, k, R.random() * 0.35)
        return
    fork = y - h * R.uniform(0.25, 0.31)
    big = px > 70
    n = 6 if px < 30 else 8 if px < 60 else 10 if px < 110 else 12
    m = 2 if px < 30 else 4 if px < 60 else 5 if px < 110 else 8
    cx, cy, rx, ry = x + R.uniform(-0.03, 0.03) * w, y - h * 0.635, w * 0.43, h * 0.335
    M = []
    lop = R.uniform(-0.25, 0.25)
    for i in range(n):  # the outline of the crown, uneven on purpose
        a = math.radians(-205 + 230 * i / (n - 1)) + R.uniform(-0.13, 0.13)
        q = R.uniform(0.70, 0.86)
        s = w * (0.40 if n == 6 else 0.36 if n == 8 else 0.325 if n == 10 else 0.295) * R.uniform(0.80, 1.22)
        M.append(
            (
                cx + math.cos(a) * rx * q,
                cy + math.sin(a) * ry * q * (1 + lop * math.cos(a) * 0.4),
                s,
                s * R.uniform(0.60, 0.78),
            )
        )
    for i in range(m):  # and its middle
        a = R.random() * 6.283
        q = 0 if i == 0 else math.sqrt(R.random()) * 0.52
        s = w * (0.44 if n == 6 else 0.36 if n == 8 else 0.33 if n == 10 else 0.30) * R.uniform(0.85, 1.2)
        M.append(
            (cx + math.cos(a) * rx * q, cy + math.sin(a) * ry * q + ry * 0.10, s, s * R.uniform(0.58, 0.74))
        )
    lit = lambda a, b: max(
        0,
        min(
            0.95, 0.10 + 0.34 * ((a - cx) / rx * 0.5 + 0.5) + 0.52 * ((b - cy) / ry * 0.5 + 0.5) ** 1.4 - 0.10
        ),
    )
    idx = sorted(range(len(M)), key=lambda i: M[i][1])
    back = [i for q, i in enumerate(idx) if q % 3 == 1]
    front = [i for i in idx if i not in back]
    c.save()
    for i in back:
        a, b, s, q = M[i]
        bough(c, R, a, b + q * 0.10, s * 1.10, q * 1.1, p, k, min(0.95, lit(a, b) + 0.40))
    e0 = max(0.45 / k, 0.006 * h)

    def tr(e):
        c.new_path()
        f = 1.45
        c.move_to(x - tw * f - e, y + tw * 0.16 + e)
        c.curve_to(
            x - tw * 0.66 - e,
            y - tw * 0.20,
            x - tw * 0.52 - e,
            y - h * 0.08,
            x - tw * 0.45 - e,
            fork + h * 0.03,
        )
        c.curve_to(
            x - tw * 0.40 - e,
            fork - h * 0.01,
            x - tw * 0.22 - e,
            fork - h * 0.03,
            x - e * 0.2,
            fork - h * 0.05,
        )
        c.curve_to(
            x + tw * 0.22 + e,
            fork - h * 0.03,
            x + tw * 0.40 + e,
            fork - h * 0.01,
            x + tw * 0.45 + e,
            fork + h * 0.03,
        )
        c.curve_to(
            x + tw * 0.52 + e,
            y - h * 0.08,
            x + tw * 0.68 + e,
            y - tw * 0.20,
            x + tw * f + e,
            y + tw * 0.2 + e,
        )
        c.curve_to(x + tw * 0.7, y + tw * 0.02, x + tw * 0.35, y + tw * 0.22, x + tw * 0.05, y + tw * 0.06)
        c.curve_to(
            x - tw * 0.3, y + tw * 0.20, x - tw * 0.8, y + tw * 0.02, x - tw * f - e, y + tw * 0.16 + e
        )
        c.close_path()

    tr(min(1.0, e0))
    c.set_source_rgba(*p.ink, min(1, 0.92 * p.ia / 0.62))
    c.fill()
    tr(0)
    c.save()
    c.clip()
    g = cairo.LinearGradient(x - tw * 0.75, 0, x + tw * 0.85, 0)
    g.add_color_stop_rgb(0, *p.bk[0])
    g.add_color_stop_rgb(0.42, *mix(p.bk[0], p.bk[1], 0.7))
    g.add_color_stop_rgb(1, *p.bk[2])
    c.set_source(g)
    c.paint()
    if px > 26:  # bark
        c.set_source_rgba(*p.ink, 0.46 * p.ia / 0.62)
        for i in range(int(5 + tw * k * 0.55)):
            a = R.uniform(-0.55, 0.6) * tw
            b = y - h * R.uniform(-0.01, 0.22)
            H = h * R.uniform(0.05, 0.12)
            c.set_line_width(max(0.35 / k, tw * 0.016) * R.uniform(0.7, 1.5))
            sp = 1 + max(0, (b - (y - h * 0.06)) / (h * 0.06)) * 0.9
            c.move_to(x + a * sp, b)
            c.curve_to(
                x + a * (sp + 1) / 2,
                b - H * 0.4,
                x + a * 0.98 + R.uniform(-0.05, 0.05) * tw,
                b - H * 0.7,
                x + a * 0.95,
                b - H,
            )
            c.stroke()
    c.restore()
    L = [i for i in idx if M[i][1] > cy - ry * 0.75]
    R.shuffle(L)
    for z, i in enumerate(
        L[: 4 if px < 60 else 6 if px < 110 else 8]
    ):  # limbs, each bending towards its bough
        a, b, s, q = M[i]
        mx, my = x + (a - x) * R.uniform(0.34, 0.46), fork - (fork - b) * R.uniform(0.46, 0.62)
        w0 = tw * R.uniform(0.36, 0.52)
        sx = max(-0.30, min(0.30, (a - x) / (w * 0.42) * 0.34)) * tw
        limb(c, x + sx, fork + h * 0.045, mx, my, w0, w0 * 0.55, (a - x) * 0.10, p, k)
        limb(c, mx, my, a, b, w0 * 0.55, w0 * 0.20, (a - x) * 0.05, p, k)
        if big:
            limb(
                c,
                mx,
                my,
                a + R.uniform(-0.12, 0.12) * w,
                b - R.uniform(0.02, 0.10) * h,
                w0 * 0.38,
                w0 * 0.12,
                (a - x) * 0.04,
                p,
                k,
            )
    for i in front:
        a, b, s, q = M[i]
        bough(c, R, a, b, s, q, p, k, lit(a, b))
    c.restore()
