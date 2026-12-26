"""Tom Patterson's public-domain relief map, re-inked in atlas colours and projected for the page.

The source is an equirectangular JPEG, 10,800 x 5,400 pixels, whose tints blend elevation with natural
environment: green for humid land, tan for dry land and mountains, white for ice. This module keeps its
relief and its green/tan/white balance, and replaces every colour. No blue survives: the sea is paper,
with an engraver's water lines round the coasts.

Land is cut out with the same Natural Earth outlines the page draws, so coast and paint line up.
"""

import json
import math
from pathlib import Path
import numpy as np
import cv2

SEA, INK = (0xE8, 0xDE, 0xC4), (0x59, 0x4D, 0x40)  # --map-sea-buff and --ink-walnut
ATLAS = Path(__file__).resolve().parents[2] / "node_modules" / "world-atlas"
A1, A2, A3, A4, M = 1.340264, -0.081106, 0.000893, 0.003796, math.sqrt(3) / 2


def ee_fwd(lon, lat):
    l, p = np.radians(lon), np.radians(lat)
    t = np.arcsin(M * np.sin(p))
    t2 = t * t
    t6 = t2**3
    return l * np.cos(t) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2))), t * (
        A1 + A2 * t2 + t6 * (A3 + A4 * t2)
    )


def ee_inv(x, y):
    t = y / A1 * 1.0
    for _ in range(9):
        t2 = t * t
        t6 = t2**3
        t = t - (t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2)) - y) / (
            A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)
        )
    t2 = t * t
    t6 = t2**3
    s = np.sin(t) / M
    ok = np.abs(s) <= 1
    lat = np.arcsin(np.clip(s, -1, 1))
    lon = M * x * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)) / np.cos(t)
    return np.degrees(lon), np.degrees(lat), ok & (np.abs(lon) <= math.pi)


def laea(c):
    l0, p0 = map(math.radians, c)

    def f(lon, lat):
        l, p = np.radians(lon) - l0, np.radians(lat)
        k = np.sqrt(2 / (1 + math.sin(p0) * np.sin(p) + math.cos(p0) * np.cos(p) * np.cos(l)))
        return k * np.cos(p) * np.sin(l), k * (
            math.cos(p0) * np.sin(p) - math.sin(p0) * np.cos(p) * np.cos(l)
        )

    def g(x, y):
        r = np.hypot(x, y)
        a = 2 * np.arcsin(np.clip(r / 2, 0, 1))
        s, co = np.sin(a), np.cos(a)
        r = np.where(r == 0, 1e-12, r)
        return (
            np.degrees(l0 + np.arctan2(x * s, r * math.cos(p0) * co - y * math.sin(p0) * s)),
            np.degrees(np.arcsin(np.clip(co * math.sin(p0) + y * s * math.cos(p0) / r, -1, 1))),
            np.hypot(x, y) < 2,
        )

    return f, g


def merc(c):
    l0 = math.radians(c[0])
    y0 = math.log(math.tan(math.pi / 4 + math.radians(c[1]) / 2))
    return (
        lambda lon, lat: (
            np.radians(lon) - l0,
            np.log(np.tan(np.pi / 4 + np.radians(np.clip(lat, -85, 85)) / 2)) - y0,
        )
    ), (
        lambda x, y: (
            np.degrees(x + l0),
            np.degrees(2 * np.arctan(np.exp(y + y0)) - np.pi / 2),
            np.abs(x + l0) <= math.pi,
        )
    )


def rings(name, obj="land", keep=None):
    """Every polygon in a world-atlas file, as rings of longitude and latitude. keep: only these ISO numbers."""
    T = json.loads((ATLAS / name).read_text())
    sx, sy = T["transform"]["scale"]
    tx, ty = T["transform"]["translate"]
    arcs = []
    for a in T["arcs"]:
        x = y = 0
        o = []
        for dx, dy in a:
            x += dx
            y += dy
            o.append((x * sx + tx, y * sy + ty))
        arcs.append(np.array(o))

    def line(ix):
        return np.concatenate(
            [(arcs[i] if i >= 0 else arcs[~i][::-1])[0 if k == 0 else 1 :] for k, i in enumerate(ix)]
        )

    out = []

    def geo(g):
        if keep is not None and g["type"] != "GeometryCollection" and g.get("id") not in keep:
            return
        if g["type"] == "GeometryCollection":
            [geo(q) for q in g["geometries"]]
        elif g["type"] == "Polygon":
            out.append([line(r) for r in g["arcs"]])
        elif g["type"] == "MultiPolygon":
            [out.append([line(r) for r in p]) for p in g["arcs"]]

    geo(T["objects"][obj])
    return out


def dense(r, step=0.4):
    o = []
    for (a, b), (c, d) in zip(r[:-1], r[1:]):
        n = max(1, int(max(abs(c - a), abs(d - b)) / step))
        o += [(a + (c - a) * i / n, b + (d - b) * i / n) for i in range(n)]
    return np.array(o + [tuple(r[-1])])


def wrap(r):
    """Rings that cross the date line are followed past 180 degrees, and drawn once on each side."""
    o = [tuple(r[0])]
    k = 0
    hit = False
    for (a, b), (c, d) in zip(r[:-1], r[1:]):
        if abs(c - a) > 180 and abs(b) < 85 and abs(d) < 85:
            k += -360 if c > a else 360
            hit = True
        o.append((c + k, d))
    o = np.array(o)
    return [o + np.array([s, 0]) for s in ((-360, 0, 360) if hit else (0,))]


def ramp(v, stops):
    v = np.clip(v, 0, 1)
    x = [s[0] for s in stops]
    C = np.array([[int(s[1][i : i + 2], 16) for i in (1, 3, 5)] for s in stops], float)
    return np.stack([np.interp(v, x, C[:, i]) for i in range(3)], -1)


def strokes(rgb, passes=4, strength=0.9):
    """Turns soft, enlarged relief into brush strokes that run along its ridges (a coherence-enhancing shock
    filter). Only slopes that are already there are sharpened: flat country is left as it was."""
    big = cv2.resize(rgb, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    h, w = big.shape[:2]
    for _ in range(passes):
        grey = cv2.cvtColor(big, cv2.COLOR_RGB2GRAY)
        along = cv2.cornerEigenValsAndVecs(grey, 13, 3).reshape(h, w, 3, 2)[:, :, 1]
        x, y = along[..., 0], along[..., 1]
        bend = (
            x * x * cv2.Sobel(grey, cv2.CV_32F, 2, 0, ksize=9)
            + 2 * x * y * cv2.Sobel(grey, cv2.CV_32F, 1, 1, ksize=9)
            + y * y * cv2.Sobel(grey, cv2.CV_32F, 0, 2, ksize=9)
        )
        sharp = np.where(bend[..., None] < 0, cv2.dilate(big, None), cv2.erode(big, None))
        big = cv2.addWeighted(big, 0.45, sharp, 0.55, 0)
    painted = cv2.resize(big, (rgb.shape[1], rgb.shape[0]), interpolation=cv2.INTER_AREA).astype(np.float32)
    grey = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32)
    mean = cv2.GaussianBlur(grey, (0, 0), 7)
    rough = np.sqrt(np.maximum(cv2.GaussianBlur(grey * grey, (0, 0), 7) - mean * mean, 0))
    k = (strength * np.clip((rough - 8) / 14, 0, 1))[..., None]
    return rgb * (1 - k) + painted * k


def water_lining(m, W, H, spread):
    """The fine rings engravers draw round a coast, fainter as they leave it. m: the land, oversampled."""
    k = m.shape[1] / W
    away = cv2.distanceTransform((m < 128).astype(np.uint8), cv2.DIST_L2, 5) / k
    ink = np.zeros_like(away)
    for d, a in ((3.0, 0.40), (5.7, 0.30), (8.9, 0.21), (12.8, 0.13)):
        ink = np.maximum(ink, a * np.clip(1.15 - np.abs(away - d * spread) / 0.62, 0, 1))
    shade = 0.10 * np.exp(-away / (5.0 * spread))  # and a breath of shadow under them all
    return cv2.resize(np.maximum(ink, shade) * (away > 0), (W, H), interpolation=cv2.INTER_AREA)


def cut(polygons, f, S, W, H, ox, oy, SS=3, bounds=None):
    """Polygons cut out of card: white on black, SS times oversize so their edges can be made smooth."""
    m = np.zeros((H * SS, W * SS), np.uint8)
    for poly in polygons:
        P = []
        for r in [q for r in poly for q in wrap(r)]:
            r = dense(r)
            if bounds and (
                r[:, 0].max() < bounds[0]
                or r[:, 0].min() > bounds[2]
                or r[:, 1].max() < bounds[1]
                or r[:, 1].min() > bounds[3]
            ):
                continue
            x, y = f(r[:, 0], r[:, 1])
            q = np.stack([(ox + x * S) * SS, (oy - y * S) * SS], -1)
            q = q[np.isfinite(q).all(1)]
            P.append((q * 16).astype(np.int32))
        if P:
            cv2.fillPoly(m, P, 255, cv2.LINE_AA, 4)
    return m


def view(
    src, kind, S, W, H, ox, oy, c=(0, 0), name="land-50m.json", SS=3, bounds=None, contrast=1.5, brush=False, spread=1.0, tint=None
):
    """S: pixels per projection unit. (ox, oy): where the projection's origin falls, in pixels.
    tint: called with the shading (0 dark to 1 light) and the finished land, to colour it some other way."""
    f, g = (
        (ee_fwd, ee_inv) if kind == "ee" else laea(c) if kind == "laea" else merc(c)
    )  # c: the centre, in degrees
    m = cut(rings(name), f, S, W, H, ox, oy, SS, bounds)
    # Islands too small to draw would only leave smudges of water line, so they go.
    count, tag, box, _ = cv2.connectedComponentsWithStats((m > 127).astype(np.uint8), connectivity=8)
    small = np.flatnonzero(np.maximum(box[:, 2], box[:, 3]) < 3 * SS)
    m = np.where(np.isin(tag, small), 0, m).astype(np.uint8)
    mask = cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA).astype(float) / 255
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float64)
    lon, lat, ok = g((xx + 0.5 - ox) / S, (oy - yy - 0.5) / S)
    q = 57.3 * 30 / S / 2.0  # source pixels per painted pixel, halved: blur first where we shrink
    if q > 0.6:
        src = cv2.GaussianBlur(src, (0, 0), q * 0.62)
    src = cv2.copyMakeBorder(src, 0, 0, 8, 8, cv2.BORDER_WRAP)
    h, w = src.shape[:2]
    w -= 16
    u = ((lon + 180) % 360) / 360 * w - 0.5 + 8
    v = (90 - lat) / 180 * h - 0.5
    rgb = cv2.remap(
        src, u.astype(np.float32), v.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE
    )[:, :, ::-1].astype(float)
    # where the source thinks it is sea (blue), borrow the nearest land colour so coasts don't show a pale rim
    sea = ((rgb[:, :, 2] > rgb[:, :, 0] + 20) & (rgb[:, :, 2] > rgb[:, :, 1] + 3)).astype(np.uint8)
    sea = cv2.dilate(sea, np.ones((3, 3), np.uint8))
    _, lab = cv2.distanceTransformWithLabels(sea, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    idx = np.full(lab.max() + 1, 0, np.int64)
    z = np.flatnonzero(sea.ravel() == 0)
    idx[lab.ravel()[z]] = z
    near = rgb.reshape(-1, 3)[idx[lab]]
    rgb = np.where(sea[..., None] == 1, near, rgb)
    L = rgb @ np.array([0.299, 0.587, 0.114])
    green = np.clip((rgb[:, :, 1] - (rgb[:, :, 0] * 0.62 + rgb[:, :, 2] * 0.38)) / 26 + 0.10, 0, 1)
    ice = np.clip((L - 205) / 28, 0, 1) * np.clip(1 - np.abs(rgb[:, :, 0] - rgb[:, :, 2]) / 38, 0, 1)
    k = max(3, S / (57.3 * 30) * 6)
    loc = cv2.GaussianBlur(L, (0, 0), k * 2.2)
    T = np.clip(0.52 + (L - loc) / 255 * contrast * 1.9 + (loc - 165) / 255 * 0.8, 0, 1)
    G = ramp(T, [(0, "#3C4F33"), (0.28, "#66794B"), (0.52, "#93A068"), (0.76, "#BBC08A"), (1, "#E0DDB2")])
    B = ramp(T, [(0, "#7C5B38"), (0.28, "#AF8A57"), (0.52, "#D3B47E"), (0.76, "#E6CF9F"), (1, "#F6EAC8")])
    I = ramp(T, [(0, "#A9A08B"), (0.5, "#E3DAC4"), (1, "#FBF6E9")])
    C = B + (G - B) * green[..., None]
    C = C + (I - C) * ice[..., None]
    if tint:
        C = tint(T, C)
    if brush:
        C = strokes(np.clip(C, 0, 255).astype(np.uint8))
    R = np.random.default_rng(7)
    n = (
        cv2.GaussianBlur(R.normal(size=(H, W)), (0, 0), 1.1) * 2.4
        + cv2.GaussianBlur(R.normal(size=(H, W)), (0, 0), 16) * 26
    )
    C = np.clip(C * (1 + n[..., None] * 0.012), 0, 255)
    if kind == "ee":
        mask = np.where(lat < -60, 0, mask)  # Antarctica is off the bottom of the sheet
        m = np.where(cv2.resize((lat < -60).astype(np.uint8), (W * SS, H * SS), interpolation=0) == 1, 0, m)
    paper, ink = np.array(SEA, float), np.array(INK, float)
    land = (mask * ok)[..., None]
    line = (water_lining(m, W, H, spread) * ok)[..., None]
    water = paper + (ink - paper) * line
    return np.clip(water + (C - water) * land + 0.5, 0, 255).astype(np.uint8)


def grain(n=160, seed=5):
    """The tooth of the paper: a tile of faint light and dark flecks, laid over a map so it reads as print."""
    rng = np.random.default_rng(seed)
    flecks = np.tile(rng.normal(size=(n, n)).astype(np.float32), (3, 3))
    flecks = cv2.GaussianBlur(flecks, (0, 0), 0.7) + 0.5 * cv2.GaussianBlur(flecks, (0, 0), 2.2)
    flecks = flecks[n : 2 * n, n : 2 * n]
    flecks /= flecks.std()
    out = np.zeros((n, n, 4), np.uint8)
    out[..., :3] = np.where(flecks[..., None] > 0, (255, 250, 232), (58, 40, 22))
    out[..., 3] = np.minimum(np.round(np.abs(flecks) * 0.034 * 255 / 6) * 6, 36)  # few levels, so it packs small
    return out
