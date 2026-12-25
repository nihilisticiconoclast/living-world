"""Seven and a bit radar pictures, as prints on a contact sheet (Act III).

Painted, not data: rivers dark (smooth water sends little back), forest green, open ground ochre, and the
grain every radar picture has. Only each print's shape, 100 x 60 km, is a figure.
"""

import cv2
import numpy as np

PRINTS = 8
COLUMNS, ROWS = 4, 2
W, H = 300, 180  # one print, 100 x 60 km at 3 px to the kilometre


def _noise(rng, w, h, cell, octaves=4):
    """Smooth noise between 0 and 1, `cell` pixels to its largest bump."""
    total, weight = np.zeros((h, w), np.float32), 0.0
    for o in range(octaves):
        c = cell / 2**o
        grid = rng.random((int(h / c) + 3, int(w / c) + 3), dtype=np.float32)
        big = cv2.resize(grid, (int(grid.shape[1] * c), int(grid.shape[0] * c)), interpolation=cv2.INTER_CUBIC)
        total += big[:h, :w] / 2**o
        weight += 1 / 2**o
    total /= weight
    lo, hi = np.percentile(total, (1, 99))
    return np.clip((total - lo) / (hi - lo), 0, 1)


def _colour(hexes, stops, v):
    rgb = np.array([[int(h[i : i + 2], 16) for i in (1, 3, 5)] for h in hexes], np.float32)
    return np.stack([np.interp(v, stops, rgb[:, i]) for i in range(3)], -1)


def _river(rng, water, x, y, heading, length, width, bend):
    """One river, walked out from its mouth: it swings from side to side and thins as it goes."""
    phase, swing, spots = rng.uniform(0, 6.28), rng.uniform(0.7, 1.05), [(x, y)]
    for s in range(length):
        a = heading + swing * np.sin(phase + s * 2 / bend) + 0.35 * np.sin(phase * 2 + s * 0.83 / bend)
        x, y = x + 2 * np.cos(a), y + 2 * np.sin(a)
        spots.append((x, y))
    fixed = (np.array(spots) * 16).round().astype(np.int32)  # sixteenths of a pixel
    for k in range(len(fixed) - 1):
        w = width * (1 - 0.72 * k / len(fixed))
        soft = min(1.0, w)
        cv2.line(water, fixed[k].tolist(), fixed[k + 1].tolist(), soft, max(1, round(w)), cv2.LINE_AA, 4)
    return spots


def _print(rng):
    land, clearings, ridge = _noise(rng, W, H, 120), _noise(rng, W, H, 58, 5), _noise(rng, W, H, 40, 5)
    tone = 0.5 * land + 0.5 * ridge
    forest = _colour(("#2B3A1C", "#4B6330", "#7B8C4A", "#B4B777"), (0, 0.4, 0.75, 1), tone)
    bare = _colour(("#7A4A22", "#B9813F", "#E2BC7C", "#F1DDB0"), (0, 0.35, 0.7, 1), tone)
    k = np.clip((clearings - rng.uniform(0.62, 0.74)) / 0.05, 0, 1)[..., None]
    a = forest * (1 - k) + bare * k
    gy, gx = np.gradient(cv2.GaussianBlur(ridge, (0, 0), 1.3))
    a *= (1 + np.clip((gx - gy) * 6, -0.45, 0.55))[..., None]  # lit from one side, as a radar is

    big = np.zeros((H, W), np.float32)
    down = rng.uniform(-0.5, 0.5)
    main = _river(rng, big, -12, rng.uniform(0.25, 0.75) * H, down, 190, rng.uniform(4, 6.5), rng.uniform(11, 17))
    for _ in range(5):
        x, y = main[rng.integers(12, 150)]
        side = rng.choice((-1, 1))
        branch = _river(rng, big, x, y, down + side * rng.uniform(0.6, 1.2), 95, rng.uniform(1.8, 3), rng.uniform(6, 10))
        x, y = branch[rng.integers(14, 50)]
        _river(rng, big, x, y, down + side * rng.uniform(0.1, 1.9), 46, 1.2, rng.uniform(4, 7))
    big = np.clip(big, 0, 1)[..., None]
    a = a * (1 - big * 0.92) + np.array([34, 27, 19], np.float32) * big * 0.92
    grain = cv2.GaussianBlur(rng.gamma(5.0, 0.2, (H, W)).astype(np.float32), (0, 0), 0.62)
    return a * (0.52 + 0.48 * grain / grain.mean())[..., None]


def sheet(seed=29):
    rng = np.random.default_rng(seed)
    out = np.zeros((ROWS * H, COLUMNS * W, 3), np.float32)
    for i in range(PRINTS):
        r, c = divmod(i, COLUMNS)
        p = _print(rng)
        p[:5], p[-5:], p[:, :5], p[:, -5:] = ((244, 236, 214),) * 4  # the paper's white edge
        out[r * H : (r + 1) * H, c * W : (c + 1) * W] = p
    return np.clip(out + 0.5, 0, 255).astype(np.uint8)
