"""The Wytham Woods plot as a slab of ground with its 815 living trees on it (Act II)."""

import json
import math
import random
from pathlib import Path
from paint import GREENS, HEART, PALE, cairo, circ, rgb, tree

ROOT = Path(__file__).resolve().parents[2]
PLOT_W, PLOT_D = 140, 100


def living():
    data = json.loads((ROOT / "static/data/wytham_trees.json").read_text())
    return [t for t in data["trees"] if t["live"]]


def on_sheet(t, W=560, f=0.36, pad=(40, 120, 40, 26)):
    """Where a tree's foot lands on the painted sheet, and the sheet's size, in drawing units."""
    m = W / PLOT_W
    left, top, right, foot = pad
    dep = PLOT_D * m * f
    return left + t["x"] * m, top + dep - t["y"] * m * f, W + left + right, dep + top + foot


def soil(c, R, x, y, W, dep, k):
    top = [(x, y), (x, y - dep), (x + W, y - dep), (x + W, y)]
    # the cut face, ragged underneath
    n = 44
    low = [(x + W * i / n, y + 22 + 0.5 * math.sin(i * 1.3)) for i in range(n + 1)]
    low[0] = (x + 1.5, y + 21)
    low[-1] = (x + W - 1.5, y + 21)

    def face():
        c.new_path()
        c.move_to(x, y)
        for a, b in low:
            c.line_to(a, b)
        c.line_to(x + W, y)
        c.close_path()

    face()
    c.set_line_join(cairo.LINE_JOIN_ROUND)
    c.set_line_width(1.6)
    c.set_source_rgba(*rgb("#3b2a18"), 0.8)
    c.stroke()
    face()
    c.save()
    c.clip()
    g = cairo.LinearGradient(0, y, 0, y + 24)
    for a, h in ((0, "#4b3420"), (0.16, "#6b4626"), (0.45, "#9a6a39"), (1, "#c79a5e")):
        g.add_color_stop_rgb(a, *rgb(h))
    c.set_source(g)
    c.paint()
    for _ in range(int(W * 1.6)):
        c.set_source_rgba(*rgb(R.choice(("#2f1f10", "#e0bd85", "#3b2814"))), R.uniform(0.25, 0.6))
        circ(c, x + R.random() * W, y + R.uniform(1, 22), R.uniform(0.25, 0.9))
        c.fill()
    c.set_source_rgba(*rgb("#2f1f10"), 0.6)
    for _ in range(26):  # roots
        a = x + R.random() * W
        b = y + 1
        c.move_to(a, b)
        w = R.uniform(0.4, 1.1)
        c.set_line_width(w)
        for _ in range(3):
            a2, b2 = a + R.uniform(-9, 9), b + R.uniform(4, 9)
            c.curve_to(a + R.uniform(-3, 3), b + 3, a2, b2 - 3, a2, b2)
            a, b = a2, b2
        c.stroke()
    c.restore()
    c.new_path()
    [c.line_to(*q) for q in top]
    c.close_path()
    c.save()
    c.clip()
    g = cairo.LinearGradient(x, y - dep, x + W * 0.2, y)
    g.add_color_stop_rgb(0, *rgb("#C9C797"))
    g.add_color_stop_rgb(1, *rgb("#B3B27C"))
    c.set_source(g)
    c.paint()
    for _ in range(90):
        a, b, q = x + R.random() * W, y - R.random() * dep, R.uniform(14, 60)
        g = cairo.RadialGradient(0, 0, 0, 0, 0, 1)
        z = rgb(R.choice(("#8F9560", "#D8D0A0", "#A3A56C", "#C7B07A")))
        g.add_color_stop_rgba(0, *z, 0.30)
        g.add_color_stop_rgba(1, *z, 0)
        c.save()
        c.translate(a, b)
        c.scale(q, q * 0.36)
        c.set_source(g)
        circ(c, 0, 0, 1)
        c.fill()
        c.restore()
    c.set_source_rgba(*rgb("#4d5230"), 0.5)
    c.set_line_width(0.5)
    for _ in range(int(W * 2.2)):
        a, b = x + R.random() * W, y - R.random() * dep
        q = R.uniform(1.2, 2.8)
        c.move_to(a, b)
        c.line_to(a + R.uniform(-0.7, 0.7), b - q)
    c.stroke()
    c.restore()
    c.new_path()
    [c.line_to(*q) for q in top]
    c.close_path()
    c.set_source_rgba(*rgb("#3b2f1a"), 0.75)
    c.set_line_width(1.1)
    c.stroke()


def look(state, t, giant_cm):
    """The paint for one tree. "all": every tree green. "giants": giants in heartwood, the rest pale."""
    seed = int.from_bytes(t["tree_id"].encode(), "big") % 99991
    if state == "all" or (state == "both" and t["dbh_cm"] <= giant_cm):
        return seed, GREENS[seed % 4]
    return seed, HEART[seed % 2] if t["dbh_cm"] > giant_cm else PALE[0]


def grow(c, trees, colour, K, W=560, big=150, f=0.36, pad=(40, 120, 40, 26), before=None):
    """Draws the plot and its trees on a canvas already scaled to the sheet's own units, K pixels to a unit.
    colour(t) gives a tree's seed and palette. before(t), if given, is called as each tree's turn comes."""
    m = W / PLOT_W
    dep = PLOT_D * m * f
    x0, y0 = pad[0], pad[1] + dep
    soil(c, random.Random(3), x0, y0, W, dep, K)
    q = big / math.sqrt(max(t["volume_m3"] for t in trees))
    S = sorted(trees, key=lambda t: (-t["y"], t["tree_id"]))
    c.save()
    c.rectangle(x0, y0 - dep, W, dep)
    c.clip()
    c.set_source_rgba(0.20, 0.17, 0.08, 0.16)
    for t in S:
        z = q * math.sqrt(t["volume_m3"])
        X, Y = x0 + min(139.6, max(0.4, t["x"])) * m, y0 - t["y"] * m * f
        c.save()
        c.translate(X + z * 0.13, Y + z * 0.02)
        c.scale(z * 0.50, z * 0.13)
        circ(c, 0, 0, 1)
        c.restore()
        c.fill()
    c.restore()
    for t in S:
        if before:
            before(t)
        z = q * math.sqrt(t["volume_m3"])
        X, Y = x0 + min(139.6, max(0.4, t["x"])) * m, y0 - t["y"] * m * f
        seed, palette = colour(t)
        tree(c, X, Y, z, seed, palette, K)


def paint(trees, giant_cm, state, W=560, K=2, big=150, f=0.36, pad=(40, 120, 40, 26)):
    """The plot, W units wide. A tree's drawn area is in proportion to its wood: the biggest is `big` units tall."""
    dep = PLOT_D * W / PLOT_W * f
    w, h = W + pad[0] + pad[2], dep + pad[1] + pad[3]
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, int(w * K), int(h * K))
    c = cairo.Context(s)
    c.scale(K, K)
    grow(c, trees, lambda t: look(state, t, giant_cm), K, W, big, f, pad)
    return s
