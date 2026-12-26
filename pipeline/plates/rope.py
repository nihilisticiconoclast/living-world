"""One rope spun from the Wytham wood: a thread from every crown, twisted, then parted in two (Act II coda).

The layout comes from pipeline/rope.mjs, which runs the page's own geometry. This module only paints it:
each thread as a round cord with a dark edge and a lit side, the near side of the rope over the far side.
"""

import math
import random

import wood
from paint import GREENS, HEART, PALE, cairo, circ, mix, rgb

PAPER = "#E8DEC4"  # --map-sea-buff, the same sheet the maps are painted on
INK = rgb("#2A1B10")
# By trunk width, thin to thick. Giants in heartwood, everything else in leaf.
LEAF = ((0.0, "#86A548"), (0.2, "#6C9A45"), (0.42, "#4B8245"), (0.68, "#356B43"), (1.0, "#2A553D"))
RUST = ((0.0, "#D9802F"), (0.3, "#C4622A"), (0.65, "#A23F1E"), (1.0, "#762715"))
JOIN = 9  # points before the rope over which a thread settles into its place in it
FADE = 6  # points over which a run of thread comes into view, or goes out of it
GHOST = rgb("#DCCFA9")


def _ramp(stops, v):
    v = min(1.0, max(0.0, v))
    for (a, x), (b, y) in zip(stops, stops[1:]):
        if v <= b:
            return mix(rgb(x), rgb(y), (v - a) / (b - a))
    return rgb(stops[-1][1])


def _shade(z, b):
    """Lighter or darker, warm in the light and cool in the shadow. b = 1 leaves the colour alone."""
    if b >= 1:
        return mix(z, (1.0, 0.95, 0.80), min(0.75, (b - 1) * 0.9))
    return mix(rgb("#1E130B"), z, max(0.0, b))


class Thread:
    def __init__(self, s, model, giant_cm, most_cm, faded):
        R = random.Random(int.from_bytes(s["id"].encode(), "big") % 99991)
        self.s = s
        self.n = len(s["depth"])
        self.loose = model["loose"]
        self.joins = self.loose - JOIN + R.randrange(-2, 5)  # each at its own place, so there is no seam
        self.settles = R.randrange(2, 22)
        p = s["points"]
        self.p = [(p[2 * k], p[2 * k + 1]) for k in range(self.n)]
        self.h = [s["width"] * q / 2 for q in model["taper"]]
        if s["group"] == "giants":
            z = _ramp(RUST, (s["dbh"] - giant_cm) / (most_cm - giant_cm) * 1.15)
        else:
            z = _ramp(LEAF, s["dbh"] / giant_cm)
        k = R.uniform(-0.10, 0.10)
        z = mix(z, (1, 0.93, 0.7) if k > 0 else (0.1, 0.12, 0.05), abs(k))
        self.faded = faded
        self.z = GHOST if faded else z
        # a normal at every point, across the thread
        self.nrm = []
        for k in range(self.n):
            (x0, y0), (x1, y1) = self.p[max(0, k - 1)], self.p[min(self.n - 1, k + 1)]
            d = math.hypot(x1 - x0, y1 - y0) or 1
            self.nrm.append((-(y1 - y0) / d, (x1 - x0) / d))

    def ribbon(self, c, a, b, lo, hi, extra=0.0):
        """The strip between two offsets across the thread (−1 to 1), from point a to point b."""
        c.new_path()
        for k in range(a, b + 1):
            (x, y), (u, v), h = self.p[k], self.nrm[k], self.h[k]
            q = h * hi + (extra if hi > 0 else -extra)
            c.line_to(x + u * q, y + v * q)
        for k in range(b, a - 1, -1):
            (x, y), (u, v), h = self.p[k], self.nrm[k], self.h[k]
            q = h * lo + (extra if lo > 0 else -extra)
            c.line_to(x + u * q, y + v * q)
        c.close_path()

    def cord(self, c, a, b, K, lit=None):
        """Paints the thread from point a to point b. lit(k): how much light falls on it there."""
        fat = self.h[b] * 2 * K
        edge = 0.34 + 0.05 * self.h[b]
        quiet = 0.45 if self.faded else 1.0
        self.ribbon(c, a, b, -1, 1, edge)
        c.set_source_rgba(*(rgb("#8E7C55") if self.faded else INK), 0.86 * quiet)
        c.fill()
        if lit is None:
            self.ribbon(c, a, b, -1, 1)
            c.set_source_rgb(*self.z)
            c.fill()
        else:
            k = a
            while k < b:  # one strip for as long as the light on it hardly changes
                q, e = lit(k), k + 1
                while e < b and abs(lit(e) - q) < 0.012:
                    e += 1
                self.ribbon(c, k, e, -1, 1, 0.0)
                c.set_source_rgb(*_shade(self.z, (q + lit(min(e, b))) / 2))
                c.fill_preserve()
                c.set_line_width(0.35)
                c.stroke()
                k = e
        if fat < 1.6:
            return
        # The light comes from the upper left: find which side of the thread that is, along its middle.
        u, v = self.nrm[(a + b) // 2]
        side = 1 if u * -0.6 + v * -0.8 > 0 else -1
        lo, hi = sorted((-side * 0.18, -side * 1.0))
        self.ribbon(c, a, b, lo, hi)
        c.set_source_rgba(*mix(self.z, INK, 0.72), 0.40 * quiet)
        c.fill()
        lo, hi = sorted((side * 0.22, side * 0.72))
        self.ribbon(c, a, b, lo, hi)
        c.set_source_rgba(1, 0.95, 0.80, (0.30 if lit is None else 0.20) * quiet)
        c.fill()
        if fat > 9 and not self.faded:  # fibres, winding along a thick cord
            R = random.Random(a * 7 + b)
            c.set_line_width(0.45)
            for _ in range(int(fat * 0.7)):
                q, k0 = R.uniform(-0.9, 0.9), R.randrange(a, max(a + 1, b - 3))
                k1 = min(b, k0 + R.randrange(3, 9))
                c.new_path()
                for k in range(k0, k1 + 1):
                    (x, y), (nu, nv), h = self.p[k], self.nrm[k], self.h[k]
                    w = q + 0.35 * (k - k0) / (k1 - k0 + 1)
                    c.line_to(x + nu * h * w, y + nv * h * w)
                c.set_source_rgba(*(rgb("#FFE9BE") if R.random() < 0.45 else INK), R.uniform(0.10, 0.28))
                c.stroke()


    def surface(self, c, a, b, K, lit, starts, ends):
        """A run that begins or ends in plain view, not round the edge of the rope: let it rise from among
        the others, or sink back, instead of showing a cut end."""
        x, y = [q[0] for q in self.p[a : b + 1]], [q[1] for q in self.p[a : b + 1]]
        m = self.h[b] + 3
        c.save()
        c.rectangle(min(x) - m, min(y) - m, max(x) - min(x) + 2 * m, max(y) - min(y) + 2 * m)
        c.clip()
        c.push_group()
        self.cord(c, a, b, K, lit)
        c.set_operator(cairo.OPERATOR_DEST_IN)
        for wanted, k, step in ((starts, a, 1), (ends, b, -1)):
            if wanted and b - a >= 3:
                g = cairo.LinearGradient(*self.p[k], *self.p[k + step * min(FADE, b - a)])
                for at, alpha in ((0, 0), (0.12, 0), (1, 1)):
                    g.add_color_stop_rgba(at, 0, 0, 0, alpha)
                c.set_source(g)
                c.paint()
        c.set_operator(cairo.OPERATOR_OVER)
        c.pop_group_to_source()
        c.paint()
        c.restore()


def paint(model, trees, giant_cm, K, state="all", ten=(), many=()):
    """state "all": giants in rust, the rest in green. "few": only the trees named in ten and many keep their colour."""
    W, H = model["width"], model["height"]
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, round(W * K), round(H * K))
    c = cairo.Context(s)
    c.set_line_join(cairo.LINE_JOIN_ROUND)
    c.set_source_rgb(*rgb(PAPER))
    c.paint()
    c.scale(K, K)
    base = c.get_matrix()
    ten, many = set(ten), set(many)
    faded = lambda i: state == "few" and i not in ten and i not in many
    most = max(q["dbh"] for q in model["strands"])
    threads = {q["id"]: Thread(q, model, giant_cm, most, faded(q["id"])) for q in model["strands"]}
    loose = model["loose"]

    def before(t):
        c.save()
        c.set_matrix(base)
        q = threads[t["tree_id"]]
        q.cord(c, 0, q.joins + FADE, K)
        c.restore()

    def colour(t):
        i = t["tree_id"]
        seed = int.from_bytes(i.encode(), "big") % 99991
        if faded(i):
            return seed, PALE[0]
        return seed, HEART[seed % 2] if t["dbh_cm"] > giant_cm else GREENS[seed % 4]

    slab = model["slab"]
    c.save()
    c.translate(slab["x"], slab["y"])
    c.scale(slab["scale"], slab["scale"])
    wood.grow(c, trees, colour, K * slab["scale"], before=before)
    c.restore()

    # The rope: cut each thread where it passes from the near side to the far side and back, then paint the
    # far runs first, outermost first of all, and the near runs last, outermost last of all.
    wide = model["orientation"] == "wide"
    runs = []
    for t in threads.values():
        d, a = t.s["depth"], t.s["across"]
        k0 = t.joins
        for k in range(k0 + 1, t.n):
            last = k == t.n - 1
            if last or (d[k] >= 0) != (d[k0 + 1] >= 0):
                if k > k0:
                    mid = (k0 + k) // 2
                    reach = math.hypot(d[mid], a[mid])
                    near = d[mid] >= 0
                    runs.append((near, reach if near else -reach, t.s["id"], k0, min(t.n - 1, k + (0 if last else 1))))
                k0 = k
    light = (-0.60, 0.80) if wide else (-0.50, 0.87)
    for near, _, i, a, b in sorted(runs):
        t = threads[i]
        d, x = t.s["depth"], t.s["across"]

        def lit(k):
            here = 0.40 + 0.80 * max(0.0, light[0] * x[k] + light[1] * d[k]) if near else 0.34
            into = min(1.0, max(0.0, (k - t.joins) / (loose - t.joins + t.settles)))
            return 1 + (here - 1) * into * into * (3 - 2 * into)

        starts = a == t.joins or abs(x[a]) < 0.94
        ends = b < t.n - 1 and abs(x[b]) < 0.94
        if starts or ends:
            t.surface(c, a, b, K, lit, starts, ends)
        else:
            t.cord(c, a, b, K, lit)

    for f in model["faces"]:
        mine = [t for t in threads.values() if t.s["group"] == f["group"]]
        c.save()
        c.translate(f["cx"], f["cy"])
        c.scale(f["rx"] + 3.2, f["ry"] + 3.2)
        circ(c, 0, 0, 1)
        c.restore()
        c.set_source_rgb(*rgb("#241509"))
        c.fill()
        c.save()
        c.translate(f["cx"], f["cy"])
        c.scale(f["rx"] + 0.6, f["ry"] + 0.6)
        circ(c, 0, 0, 1)
        c.restore()
        c.set_source_rgb(*(rgb("#C9B98D") if state == "few" else rgb("#8E4A22" if f["group"] == "giants" else "#35603C")))
        c.fill()
        for t in sorted(mine, key=lambda t: -t.s["volume"]):
            q = t.s["face"]
            big = q["ry"] * K

            def disc(r):
                c.new_path()
                c.save()
                c.translate(q["cx"], q["cy"])
                c.scale(max(0.3, q["rx"] * r), max(0.3, q["ry"] * r))
                circ(c, 0, 0, 1)
                c.restore()

            disc(1.0)
            c.set_source_rgb(*(_shade(t.z, 0.62) if not t.faded else rgb("#B7A67C")))
            c.fill()
            disc(0.86)
            wood_colour = mix(t.z, rgb("#F6DDA6"), 0.62) if not t.faded else rgb("#EADFBE")
            c.set_source_rgb(*wood_colour)
            c.fill()
            if t.faded or big < 3:
                continue
            for r, a in ((0.66, 0.55), (0.45, 0.6), (0.25, 0.7)):
                disc(r)
                c.set_source_rgba(*_shade(t.z, 0.8), a)
                c.set_line_width(max(0.4, q["ry"] * 0.05))
                c.stroke()
            disc(0.52)
            c.set_source_rgba(*t.z, 0.42)
            c.fill()
    return s
