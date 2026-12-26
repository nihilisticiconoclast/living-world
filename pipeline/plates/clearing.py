"""A clearing the size of a year's loss: bare ground and one stump for every ten square kilometres (Act III)."""

import math
import random
from paint import cairo, circ, mix, rgb


def clearing(n, D=1240, seed=11):
    """Bare ground the size of the loss. n stumps, evenly scattered, never touching."""
    K = 1
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, D, D)
    c = cairo.Context(s)
    R = random.Random(seed)
    C = D / 2
    r = D / 2 - 6
    circ(c, C, C, r)
    c.save()
    c.clip()
    g = cairo.RadialGradient(C - r * 0.15, C - r * 0.2, r * 0.1, C, C, r)
    for a, h in ((0, "#A8713F"), (0.55, "#8A5328"), (0.86, "#5E331A"), (1, "#2C160B")):
        g.add_color_stop_rgb(a, *rgb(h))
    c.set_source(g)
    c.paint()
    for _ in range(420):  # ash, scorched earth and bare clay
        a, b, q = C + R.uniform(-1, 1) * r, C + R.uniform(-1, 1) * r, R.uniform(18, 110)
        z = rgb(R.choice(("#C99A63", "#3A1E10", "#6E3C1C", "#D9B78A", "#4A2814")))
        g = cairo.RadialGradient(0, 0, 0, 0, 0, 1)
        g.add_color_stop_rgba(0, *z, R.uniform(0.10, 0.30))
        g.add_color_stop_rgba(1, *z, 0)
        c.save()
        c.translate(a, b)
        c.scale(q, q * 0.62)
        c.set_source(g)
        circ(c, 0, 0, 1)
        c.fill()
        c.restore()
    # points: best candidate, on a grid
    sp = r * math.sqrt(math.pi / n)
    cell = sp * 0.8
    G = {}
    P = []
    near = lambda x, y, d: any(
        math.hypot(x - u, y - v) < d
        for i in range(-2, 3)
        for j in range(-2, 3)
        for u, v in G.get((int(x // cell) + i, int(y // cell) + j), ())
    )
    d = sp * 0.80
    miss = 0
    while len(P) < n:
        a = R.random() * 2 * math.pi
        q = math.sqrt(R.random()) * (r - 7)
        x, y = C + math.cos(a) * q, C + math.sin(a) * q
        if near(x, y, d):
            miss += 1
            d *= 0.99995 if miss > 4000 else 1
            continue
        P.append((x, y))
        G.setdefault((int(x // cell), int(y // cell)), []).append((x, y))
    P.sort(key=lambda t: t[1])
    for x, y in P:
        q = sp * R.uniform(0.20, 0.42) * (1.12 if R.random() < 0.12 else 1)
        h = q * R.uniform(0.55, 1.0)
        f = 0.56
        c.set_source_rgba(0.10, 0.05, 0.02, 0.42)
        c.save()
        c.translate(x + q * 0.75, y + h * 0.55)
        c.scale(q * 1.35, q * f * 0.8)
        circ(c, 0, 0, 1)
        c.restore()
        c.fill()
        c.new_path()
        c.save()
        c.translate(x, y + h * 0.5)
        c.scale(q, q * f)
        c.arc(0, 0, 1, 0, math.pi)
        c.restore()
        c.save()
        c.translate(x, y - h * 0.5)
        c.scale(q, q * f)
        c.arc(0, 0, 1, math.pi, 2 * math.pi)
        c.restore()
        c.close_path()
        g = cairo.LinearGradient(x - q, 0, x + q, 0)
        g.add_color_stop_rgb(0, *rgb("#8C6238"))
        g.add_color_stop_rgb(1, *rgb("#33190B"))
        c.set_source(g)
        c.fill()
        c.save()
        c.translate(x, y - h * 0.5)
        c.scale(q, q * f)
        circ(c, 0, 0, 1)
        c.restore()
        c.set_source_rgb(*mix(rgb("#EBC88F"), rgb("#C98F52"), R.random() * 0.7))
        c.fill_preserve()
        c.set_source_rgba(0.16, 0.08, 0.03, 0.85)
        c.set_line_width(max(0.7, q * 0.16))
        c.stroke()
        c.save()
        c.translate(x, y - h * 0.5)
        c.scale(q * 0.5, q * f * 0.5)
        circ(c, 0, 0, 1)
        c.restore()
        c.set_source_rgba(*rgb("#8A4218"), 0.8)
        c.set_line_width(max(0.6, q * 0.13))
        c.stroke()
    c.restore()
    for w, a, h in (
        (16, 0.20, "#1A0C05"),
        (9, 0.42, "#1A0C05"),
        (4.2, 0.95, "#8E2D12"),
        (1.6, 0.95, "#E48A3A"),
    ):
        circ(c, C, C, r - w * 0.5 + 1.5)
        c.set_source_rgba(*rgb(h), a)
        c.set_line_width(w)
        c.stroke()
    return s
