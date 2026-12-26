"""The hanging balance, its platforms, a London bus, and the end of a log (Acts II and III)."""

import math
import random
from paint import cairo, circ, mix, rgb

INK = rgb("#2B2117")


def surf(w, h, K):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, int(w * K), int(h * K))
    c = cairo.Context(s)
    c.scale(K, K)
    c.set_line_join(cairo.LINE_JOIN_ROUND)
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    return s, c


def inked(c, path, fill, lw=1.0, a=0.85):
    path()
    c.set_source_rgba(*INK, a)
    c.set_line_width(lw * 2)
    c.stroke()
    path()
    c.set_source(fill) if hasattr(fill, "get_extend") else c.set_source_rgb(*fill)
    c.fill()


def lin(x0, y0, x1, y1, *st):
    g = cairo.LinearGradient(x0, y0, x1, y1)
    for i, h in enumerate(st):
        g.add_color_stop_rgb(i / (len(st) - 1), *rgb(h))
    return g


def poly(c, P):
    c.new_path()
    [c.line_to(*q) for q in P]
    c.close_path()


def grain(c, R, x0, y0, x1, y1, n, col, wob=2.0, lw=(0.35, 1.0), a=(0.2, 0.5)):
    for _ in range(n):
        y = R.uniform(y0, y1)
        a0 = R.uniform(x0, x1)
        L = R.uniform(0.15, 0.7) * (x1 - x0)
        c.set_source_rgba(*rgb(col), R.uniform(*a))
        c.set_line_width(R.uniform(*lw))
        c.move_to(a0, y)
        s = R.random() * 6
        for i in range(1, 13):
            c.line_to(a0 + L * i / 12, y + math.sin(i * 0.8 + s) * wob * R.uniform(0.5, 1) * 0.4)
        c.stroke()


def slice_(c, R, x, y, r, bark=0.10, sap=0.72, rings=15, tilt=1.0, cracks=5):
    """The end of a log: bark, pale sapwood, dark heartwood, uneven rings, drying cracks."""
    w = [
        1
        + 0.025 * math.sin(2 * a * math.pi / 90 + 1)
        + 0.018 * math.sin(5 * a * math.pi / 90)
        + R.uniform(-0.006, 0.006)
        for a in range(180)
    ]

    def ring(q, j=0):
        c.new_path()
        [
            c.line_to(
                x
                + math.cos(a * math.pi / 90)
                * r
                * q
                * (1 + (w[a] - 1) * (0.4 + q * 0.9) + j * math.sin(a * 0.35 + q * 20)),
                y + math.sin(a * math.pi / 90) * r * q * tilt * (1 + (w[a] - 1) * (0.4 + q * 0.9)),
            )
            for a in range(180)
        ]
        c.close_path()

    ring(1, 0.006)
    c.set_source_rgba(*INK, 0.9)
    c.set_line_width(max(0.8, r * 0.03))
    c.stroke()
    ring(1, 0.006)
    c.set_source(lin(x - r, y - r, x + r, y + r, "#8A6A48", "#5B4029", "#3A2818"))
    c.fill()
    c.save()
    ring(1, 0.006)
    c.clip()
    for i in range(int(r * 3.2)):
        a = R.random() * 6.283
        q = R.uniform(1 - bark, 1)
        c.set_source_rgba(*INK, 0.45)
        c.set_line_width(max(0.3, r * 0.008))
        c.move_to(x + math.cos(a) * r * q, y + math.sin(a) * r * q * tilt)
        c.line_to(x + math.cos(a + 0.05) * r * (q + 0.04), y + math.sin(a + 0.05) * r * (q + 0.04) * tilt)
        c.stroke()
    c.restore()
    q0 = 1 - bark
    ring(q0)
    c.save()
    c.clip()
    g = cairo.RadialGradient(x - r * 0.12, y - r * 0.12, 0, x, y, r * q0)
    for a, h in (
        (0, "#7A3A1B"),
        (0.25, "#A2542A"),
        (sap - 0.06, "#B9682F"),
        (sap, "#D9A05A"),
        (0.9, "#EBC68A"),
        (1, "#D9AE72"),
    ):
        g.add_color_stop_rgb(a, *rgb(h))
    c.set_source(g)
    c.paint()
    k = 0
    q = 0.05
    while q < q0 * 0.985:
        ring(q, 0.003)
        c.set_source_rgba(*rgb("#5a2a12" if q < sap * q0 else "#8a5a2a"), R.uniform(0.45, 0.85))
        c.set_line_width(max(0.3, r * R.uniform(0.006, 0.014)))
        c.stroke()
        q += q0 / rings * R.uniform(0.55, 1.45)
    for i in range(cracks):
        a = R.random() * 6.283
        L = R.uniform(0.25, 0.8) * q0
        c.move_to(x + math.cos(a) * r * 0.04, y + math.sin(a) * r * 0.04 * tilt)
        c.line_to(x + math.cos(a + 0.02) * r * L * 0.6, y + math.sin(a + 0.02) * r * L * 0.6 * tilt)
        c.line_to(x + math.cos(a - 0.02) * r * L, y + math.sin(a - 0.02) * r * L * tilt)
        c.set_source_rgba(*rgb("#3a1a0c"), 0.55)
        c.set_line_width(max(0.35, r * 0.009))
        c.stroke()
    c.restore()
    ring(q0)
    c.set_source_rgba(*INK, 0.55)
    c.set_line_width(max(0.4, r * 0.012))
    c.stroke()


def beam(L=440, K=2):
    w, h = 2 * L + 70, 150
    s, c = surf(w, h, K)
    R = random.Random(8)
    x, y = w / 2, 100
    # pointer, standing up from the pivot
    inked(
        c,
        lambda: poly(c, [(x - 3.4, y - 20), (x - 0.9, y - 92), (x + 0.9, y - 92), (x + 3.4, y - 20)]),
        lin(x - 3, 0, x + 3, 0, "#8b8272", "#4b453b"),
        0.6,
    )
    top = lambda u: y - 6 - 9.5 * (1 - abs(u) ** 1.6)
    bot = lambda u: y + 6 + 6.5 * (1 - abs(u) ** 1.6)
    P = [(x + u * L, top(u)) for u in [i / 40 - 1 for i in range(81)]] + [
        (x + u * L, bot(u)) for u in [1 - i / 40 for i in range(81)]
    ]
    path = lambda: poly(c, P)
    inked(c, path, lin(0, y - 16, 0, y + 14, "#D9AE74", "#B27C45", "#7E4F28"), 1.0)
    path()
    c.save()
    c.clip()
    grain(c, R, x - L, y - 15, x + L, y + 12, 150, "#4f2c12", 2.6)
    grain(c, R, x - L, y - 15, x + L, y - 4, 40, "#f1d3a0", 2, a=(0.2, 0.45))
    c.restore()
    for sg in (-1, 1):  # iron ends, and the ring each platform hangs from
        ex = x + sg * L
        inked(
            c,
            lambda: poly(
                c,
                [
                    (ex - sg * 30, y - 10.5),
                    (ex + sg * 7, y - 7.5),
                    (ex + sg * 7, y + 7.5),
                    (ex - sg * 30, y + 9.5),
                ],
            ),
            lin(0, y - 10, 0, y + 10, "#9b9382", "#5e574b", "#37322a"),
            0.8,
        )
        for q in (8, 22):
            c.set_source_rgb(*rgb("#cfc6b2"))
            circ(c, ex - sg * q, y, 1.7)
            c.fill()
            c.set_source_rgba(*INK, 0.8)
            c.set_line_width(0.6)
            circ(c, ex - sg * q, y, 1.7)
            c.stroke()
        c.set_source_rgba(*INK, 0.9)
        c.set_line_width(4.6)
        circ(c, ex, y + 13, 7.2)
        c.stroke()
        c.set_source_rgb(*rgb("#8b8272"))
        c.set_line_width(2.8)
        circ(c, ex, y + 13, 7.2)
        c.stroke()
    slice_(c, R, x, y, 30, rings=13)
    return s


def hanger(K=2):
    w, h = 120, 124
    s, c = surf(w, h, K)
    x = 60
    iron = lambda a, b: lin(a, 0, b, 0, "#a49b88", "#6b6456", "#3b362d")
    c.set_source_rgba(*INK, 0.9)
    c.set_line_width(8.4)
    circ(c, x, 15, 10.5)
    c.stroke()
    c.set_source(iron(x - 14, x + 14))
    c.set_line_width(6)
    circ(c, x, 15, 10.5)
    c.stroke()

    def fork():
        c.new_path()
        c.move_to(x - 5, 28)
        c.curve_to(x - 6, 34, x - 17, 33, x - 17.5, 44)
        c.line_to(x - 15, 110)
        c.line_to(x - 9, 110)
        c.line_to(x - 10.5, 46)
        c.curve_to(x - 9, 41, x + 9, 41, x + 10.5, 46)
        c.line_to(x + 9, 110)
        c.line_to(x + 15, 110)
        c.line_to(x + 17.5, 44)
        c.curve_to(x + 17, 33, x + 6, 34, x + 5, 28)
        c.close_path()

    inked(c, fork, iron(x - 17, x + 17), 0.9)
    c.set_source_rgba(*rgb("#8A2F1E"), 1)
    poly(c, [(x - 3.2, 43.5), (x + 3.2, 43.5), (x, 49.5)])
    c.fill()
    return s


def deck(W=600, dep=132, K=2):
    """A plank platform seen from the front and a little above."""
    w, h = W + 16, dep + 34
    s, c = surf(w, h, K)
    R = random.Random(4)
    x, y = 8, 8
    P = lambda: poly(c, [(x, y), (x + W, y), (x + W, y + dep), (x, y + dep)])
    inked(c, P, lin(0, y, 0, y + dep, "#B98A55", "#D3A76C"), 0.9)
    P()
    c.save()
    c.clip()
    n = 6
    for i in range(1, n):
        c.set_source_rgba(*INK, 0.55)
        c.set_line_width(0.8)
        c.move_to(x, y + dep * i / n)
        c.line_to(x + W, y + dep * i / n)
        c.stroke()
    grain(c, R, x, y, x + W, y + dep, 170, "#5a3316", 1.6, a=(0.15, 0.4))
    c.restore()
    F = lambda: poly(
        c, [(x - 3, y + dep), (x + W + 3, y + dep), (x + W + 3, y + dep + 17), (x - 3, y + dep + 17)]
    )
    inked(c, F, lin(0, y + dep, 0, y + dep + 17, "#A8713C", "#6E4322"), 1.0)
    F()
    c.save()
    c.clip()
    grain(c, R, x, y + dep, x + W, y + dep + 17, 70, "#2f1808", 1.4, a=(0.25, 0.55))
    c.restore()
    for ex in (x - 3, x + W - 15):
        inked(
            c,
            lambda: poly(
                c, [(ex, y + dep - 1), (ex + 18, y + dep - 1), (ex + 18, y + dep + 18), (ex, y + dep + 18)]
            ),
            lin(0, y + dep, 0, y + dep + 18, "#9b9382", "#443e35"),
            0.8,
        )
        c.set_source_rgb(*rgb("#d9d0bc"))
        circ(c, ex + 9, y + dep + 8.5, 2)
        c.fill()
    return s


def bus(K=6, red=("#D4553C", "#B93A27", "#8E2617")):
    """A red double-decker from the side: any London bus, not one model."""
    w, h = 66, 28
    s, c = surf(w, h, K)
    R = random.Random(2)
    x, y, W, H = 1.6, 1.4, 62.4, 22.6

    def body():
        c.new_path()
        c.move_to(x + 1.6, y + H)
        c.line_to(x + 0.5, y + 3.4)
        c.curve_to(x + 0.6, y + 0.8, x + 2, y + 0.2, x + 4, y)
        c.line_to(x + W - 6.5, y)
        c.curve_to(x + W - 2.6, y + 0.2, x + W - 1.2, y + 2, x + W - 0.8, y + 6)
        c.line_to(x + W, y + H - 4)
        c.curve_to(x + W, y + H - 1, x + W - 0.8, y + H, x + W - 2, y + H)
        c.close_path()

    inked(c, body, lin(0, y, 0, y + H, *red), 0.5)
    body()
    c.save()
    c.clip()
    c.set_source_rgba(*rgb("#F2B49A"), 0.35)
    c.rectangle(x, y + 0.5, W, 1.2)
    c.fill()
    c.set_source_rgb(*rgb("#F0E2BE"))
    c.rectangle(x, y + 10.1, W, 1.15)
    c.fill()
    c.set_source_rgba(*INK, 0.5)
    c.set_line_width(0.22)
    c.rectangle(x - 1, y + 10.1, W + 2, 1.15)
    c.stroke()
    c.set_source_rgba(*rgb("#5b160c"), 0.35)
    c.rectangle(x, y + H - 2.6, W, 3)
    c.fill()
    c.restore()

    def win(a, b, ww, hh, r=0.7):
        def p():
            c.new_path()
            c.arc(a + r, b + r, r, math.pi, 1.5 * math.pi)
            c.arc(a + ww - r, b + r, r, 1.5 * math.pi, 0)
            c.arc(a + ww - r, b + hh - r, r, 0, 0.5 * math.pi)
            c.arc(a + r, b + hh - r, r, 0.5 * math.pi, math.pi)
            c.close_path()

        inked(c, p, lin(a, b, a + ww * 0.6, b + hh, "#E9E3C8", "#9DA48F", "#5F6A5C"), 0.32, 0.8)
        p()
        c.save()
        c.clip()
        c.set_source_rgba(1, 1, 0.93, 0.38)
        poly(c, [(a + ww * 0.12, b + hh), (a + ww * 0.5, b), (a + ww * 0.72, b), (a + ww * 0.34, b + hh)])
        c.fill()
        c.restore()

    for i in range(7):
        win(x + 3 + i * 7.55, y + 2.9, 6.5, 5.4)
    win(x + W - 5.4, y + 3.1, 3.9, 5.3, 0.9)
    for i in range(5):
        win(x + 3 + i * 7.55, y + 12.6, 6.5, 5.0)
    win(x + 42.2, y + 12.6, 5.0, 8.6, 0.6)
    win(x + 49.0, y + 12.6, 6.2, 5.0)
    win(x + W - 5.0, y + 12.4, 4.1, 6.0, 0.9)
    for a in (x + 13.4, x + W - 13.6):
        c.set_source_rgb(*rgb("#2a231b"))
        circ(c, a, y + H - 0.2, 4.1)
        c.fill()
        c.set_source_rgb(*rgb("#8a8172"))
        circ(c, a, y + H - 0.2, 2.1)
        c.fill()
        c.set_source_rgba(*INK, 0.9)
        c.set_line_width(0.35)
        circ(c, a, y + H - 0.2, 2.1)
        c.stroke()
        circ(c, a, y + H - 0.2, 0.7)
        c.fill()
    c.set_source_rgb(*rgb("#F6DF9A"))
    circ(c, x + W - 1.5, y + H - 3.4, 0.75)
    c.fill()
    return s
