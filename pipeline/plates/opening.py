"""The opening painting, taken apart so its stories can be told (Act I).

The painting is Gemini's (source/cross-section.webp). Nothing here repaints it. This module lifts it off its
own paper, so it can lie on the page's; picks out the trunks and boughs, for what radar sees; and finds
places on it for a hundred dots a forest, for where the carbon is kept.
"""

import math
import random
from pathlib import Path

import cv2
import numpy as np
from paint import cairo, rgb

SOURCE = Path(__file__).resolve().parent / "source" / "cross-section.webp"
PAPER = "#F7F0DF"  # --paper-vellum, the page's own
GROUND = 968  # the painted ground line, in the painting's own pixels
MENARA_TOP = 308  # the highest leaves of the painted Menara
LEAF_DEPTH = 46
SUN = 0.46  # how far right sunlight moves for each pixel it falls
LEAF_LIGHT = ((0.0, "#26300F"), (0.3, "#54701F"), (0.55, "#8DA632"), (0.78, "#CFCB57"), (0.92, "#F4E489"), (1.0, "#FFF6C4"))
AMBER = ((0.0, "#4A1605"), (0.35, "#A8430F"), (0.65, "#E27A1E"), (0.86, "#FFB347"), (1.0, "#FFE0A0"))


# Slips of the brush, painted out: a leaping dolphin in the undergrowth, and a tap on a tree trunk.
SLIPS = ((184, 876, 214, 900), (284, 814, 305, 836))


def painting():
    im = cv2.imread(str(SOURCE))
    ink = np.zeros(im.shape[:2], np.uint8)
    for x0, y0, x1, y1 in SLIPS:
        there = im[y0:y1, x0:x1].astype(np.float32).min(2)
        ink[y0:y1, x0:x1] = there < np.percentile(there, 60) - 14
    im = cv2.inpaint(im, cv2.dilate(ink, np.ones((5, 5), np.uint8)), 4, cv2.INPAINT_TELEA)
    return cv2.cvtColor(im, cv2.COLOR_BGR2RGB).astype(np.float32)


def true_to_scale(im, tree, tower):
    """The painted tower stands a little too tall beside Menara. Settle it down on its foot until the two are in
    the proportion of their measured heights. Returns the painting, the height its tip then has, and where the
    stone is."""
    H, W = im.shape[:2]
    ink = 1 - lifted(im).min(2)
    tip = int(np.nonzero((ink[290:420, 84:112] > 0.10).any(1))[0][0]) + 290
    due = GROUND - (GROUND - MENARA_TOP) * tower / tree
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    source = GROUND - (GROUND - y) * (GROUND - tip) / (GROUND - due)
    # Leaves hang in front of the tower's right side. They stay put, and none is carried down with the stone.
    green = cv2.GaussianBlur(im[..., 1] - im[..., 2], (0, 0), 1.5) > 34
    green[:, :106] = green[:, 170:] = green[:496] = green[640:] = False
    leaf = cv2.GaussianBlur(cv2.dilate(green.astype(np.float32), np.ones((7, 7), np.uint8)), (0, 0), 1.5)
    under = cv2.remap(leaf, x, source.astype(np.float32), cv2.INTER_LINEAR)
    move = np.clip((166 - x) / 12, 0, 1) * (1 - leaf) * (1 - under) * ((y > tip - 60) & (y < GROUND))
    out = cv2.remap(im, x, (y + (source - y) * move).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    return out.clip(0, 255), round(float(due), 1), move.astype(np.float32)


def lifted(im):
    """The painting on pure white: every pixel divided by the paper it was painted on. Multiplied by another
    paper, it looks as if it had been painted there. The old paper's colour, uneven at the edges, is measured
    where it shows and carried across where it doesn't."""
    H, W = im.shape[:2]
    top = im.max(2)
    grey = 1 - im.min(2) / np.maximum(top, 1)
    bare = cv2.erode(((top > 232) & (grey < 0.20)).astype(np.uint8), np.ones((9, 9), np.uint8)).astype(np.float32)
    k = 8
    a = cv2.resize(im * bare[..., None], (W // k, H // k), interpolation=cv2.INTER_AREA)
    b = cv2.resize(bare, (W // k, H // k), interpolation=cv2.INTER_AREA)
    num, den = np.zeros_like(a), np.zeros_like(b)
    for spread, weight in ((3, 1), (12, 0.02), (40, 0.0004)):  # near bare paper first, far paper if there is none
        num += weight * cv2.GaussianBlur(a, (0, 0), spread)
        den += weight * cv2.GaussianBlur(b, (0, 0), spread)
    paper = cv2.resize(num / np.maximum(den, 1e-9)[..., None], (W, H), interpolation=cv2.INTER_CUBIC)
    clean = np.clip(im / paper * 1.006, 0, 1)
    # Specks and fibres of the old paper would show as dirt on the new one.
    return np.where((clean.min(2) > 0.955)[..., None], 1.0, clean)


# Where the painted trunks and boughs run: (x, y, width) along each, in the painting's pixels, with room to spare.
# Inside these the painting's own colours decide; outside them nothing is wood, however brown the leaves.
SEEN = (
    # the far left tree
    ((277, 940, 30), (276, 850, 27), (272, 700, 23), (274, 655, 30)),
    ((268, 660, 26), (250, 632, 16), (214, 622, 13), (194, 602, 11), (166, 588, 9)),
    ((264, 650, 18), (244, 618, 14), (232, 604, 12)),
    ((272, 650, 22), (269, 606, 20)),
    ((282, 662, 20), (296, 636, 14), (312, 616, 12)),
    # the tree with the wide crown
    ((340, 920, 38), (340, 890, 35), (341, 780, 31), (339, 660, 31), (340, 618, 46)),
    ((326, 646, 26), (306, 618, 18), (270, 609, 14), (238, 606, 11), (212, 598, 9)),
    ((354, 646, 26), (372, 622, 18), (404, 613, 13), (436, 608, 11), (456, 598, 8)),
    ((332, 622, 26), (322, 584, 18), (304, 552, 12), (290, 536, 8)),
    ((330, 616, 20), (300, 592, 13), (268, 578, 10), (246, 566, 8)),
    ((343, 616, 24), (342, 570, 16), (330, 540, 9)),
    ((350, 616, 26), (366, 578, 16), (392, 552, 11), (420, 532, 8)),
    ((356, 614, 22), (396, 588, 13), (446, 564, 9)),
    # Menara, the tall one
    ((620, 915, 42), (620, 890, 40), (621, 780, 33), (621, 640, 29), (622, 548, 32), (622, 504, 40)),
    ((610, 524, 24), (588, 508, 15), (554, 505, 11), (528, 510, 10), (492, 499, 8)),
    ((612, 506, 26), (594, 470, 15), (562, 457, 12), (516, 456, 10), (476, 449, 8)),
    ((616, 498, 26), (602, 458, 16), (584, 430, 12), (566, 410, 8)),
    ((622, 496, 24), (618, 450, 16), (624, 408, 9)),
    ((628, 498, 26), (646, 456, 15), (662, 432, 10), (672, 412, 7)),
    ((634, 502, 26), (666, 476, 16), (694, 450, 11), (714, 424, 8)),
    ((636, 504, 24), (690, 482, 14), (738, 489, 12), (784, 484, 8)),
    ((650, 494, 16), (704, 466, 12), (760, 456, 10), (806, 444, 7)),
    ((636, 562, 18), (652, 544, 12), (680, 534, 10), (708, 527, 8)),
    # the young tree between them, and the trunks behind
    ((495, 969, 26), (494, 940, 20), (494, 860, 15), (493, 792, 18)),
    ((492, 800, 16), (474, 779, 12), (440, 774, 9), (416, 768, 7)),
    ((496, 800, 16), (516, 777, 12), (552, 770, 9), (580, 764, 7)),
    ((493, 796, 14), (478, 762, 9), (462, 748, 6)),
    ((495, 796, 14), (512, 758, 9), (530, 744, 6)),
    ((403, 912, 11), (402, 760, 11), (402, 604, 10)),
    ((561, 836, 15), (561, 720, 13), (561, 656, 14)),
    ((560, 684, 14), (534, 664, 10), (500, 652, 8)),
    ((583, 806, 9), (585, 660, 9)),
    ((735, 969, 19), (734, 860, 14), (735, 668, 14)),
    ((762, 900, 15), (762, 750, 16), (752, 730, 11), (740, 712, 7)),
    ((768, 752, 14), (796, 728, 10), (832, 708, 7)),
    ((665, 880, 11), (663, 776, 10)),
    ((214, 900, 14), (210, 852, 11)),
    # the near oak
    ((1138, 925, 46), (1137, 870, 46), (1136, 834, 40)),
    ((1122, 880, 24), (1086, 864, 14), (1056, 856, 11), (1012, 852, 8)),
    ((1090, 868, 12), (1062, 880, 10), (1024, 891, 8)),
    ((1122, 856, 16), (1096, 836, 11), (1078, 808, 8)),
    ((1154, 884, 20), (1172, 862, 13), (1190, 850, 9)),
    ((1152, 858, 20), (1188, 844, 13), (1222, 852, 9)),
    ((1186, 842, 12), (1236, 836, 10), (1272, 830, 7)),
    ((1152, 830, 16), (1178, 816, 11), (1200, 808, 8)),
    ((1132, 748, 24), (1130, 706, 19), (1116, 664, 13)),
    ((1112, 750, 18), (1094, 722, 13), (1078, 706, 9)),
    ((1134, 712, 13), (1160, 676, 9)),
    ((1154, 752, 16), (1174, 716, 12), (1204, 702, 10), (1240, 694, 7)),
    ((1042, 778, 14), (1016, 756, 10), (990, 742, 7)),
    ((1100, 640, 12), (1100, 590, 9)),
    ((1176, 642, 11), (1188, 592, 8)),
    # the trees behind the oaks
    ((1328, 956, 34), (1328, 896, 31)),
    ((1424, 960, 32), (1424, 890, 27), (1424, 838, 29)),
    ((1436, 858, 14), (1458, 834, 11), (1496, 824, 8)),
    ((1477, 946, 23), (1476, 880, 20)),
    # the great oak
    ((1569, 905, 76), (1565, 860, 76), (1566, 780, 78), (1578, 730, 66), (1584, 680, 42)),
    ((1548, 790, 60), (1534, 724, 40), (1512, 672, 24), (1492, 622, 16), (1476, 588, 9)),
    ((1540, 772, 34), (1500, 744, 22), (1450, 736, 14), (1410, 722, 9)),
    ((1512, 724, 20), (1480, 698, 13), (1462, 676, 8)),
    ((1544, 836, 40), (1512, 804, 20), (1474, 798, 15), (1436, 778, 11), (1398, 784, 8)),
    ((1470, 798, 12), (1450, 788, 10), (1424, 794, 7)),
    ((1582, 700, 46), (1572, 640, 36), (1556, 596, 26), (1546, 556, 17), (1556, 516, 12), (1572, 474, 8)),
    ((1548, 596, 18), (1514, 580, 12), (1476, 566, 9), (1444, 550, 7)),
    ((1546, 552, 13), (1534, 508, 9), (1512, 480, 6)),
    ((1572, 612, 16), (1578, 578, 11), (1592, 556, 7)),
    ((1590, 676, 34), (1610, 624, 19), (1617, 576, 13), (1612, 516, 10), (1602, 470, 7)),
    ((1616, 540, 12), (1634, 512, 9), (1656, 492, 6)),
    ((1602, 716, 34), (1626, 668, 22), (1662, 630, 16), (1702, 606, 11), (1746, 594, 7)),
    ((1700, 608, 11), (1712, 580, 7)),
    ((1660, 634, 13), (1664, 606, 8)),
    ((1604, 702, 18), (1636, 690, 11), (1658, 692, 7)),
    ((1602, 782, 30), (1630, 758, 18), (1664, 766, 13), (1702, 776, 8)),
    ((1656, 764, 13), (1690, 748, 10), (1730, 744, 8), (1752, 752, 6)),
    ((1634, 756, 13), (1650, 738, 8)),
    # the spruces' feet
    ((1981, 968, 17), (1981, 930, 13)),
    ((2142, 968, 23), (2142, 906, 20)),
    ((2293, 968, 17), (2293, 938, 14)),
    ((2060, 952, 16), (2060, 912, 14)),
    ((2210, 948, 15), (2210, 908, 13)),
    ((2377, 950, 17), (2377, 908, 15)),
)


# The flare of the big trunks at the ground.
FEET = (
    ((306, 970), (318, 952), (324, 925), (326, 890), (354, 890), (358, 925), (364, 952), (374, 970)),
    ((584, 970), (594, 950), (599, 920), (601, 885), (640, 885), (642, 920), (650, 950), (663, 970)),
    ((1088, 970), (1104, 960), (1112, 944), (1114, 900), (1161, 900), (1163, 944), (1172, 960), (1192, 970)),
    ((1476, 970), (1506, 963), (1524, 950), (1531, 928), (1530, 880), (1604, 880), (1606, 928), (1615, 950), (1640, 963), (1674, 970)),
)

# Where a painted bough goes in under the leaves, or a trunk does: (x, y, bearing in degrees, width, length),
# after the two edges its crown keeps between.
BUDS = (
    (890, 1300, (1100, 602, 96, 8, 74), (1186, 598, 80, 7, 66), (1078, 706, 140, 7, 84), (992, 744, 152, 6, 70), (1014, 853, 172, 5, 62)),
    (890, 1300, (1158, 678, 52, 7, 70), (1238, 694, 30, 6, 60), (1270, 830, 12, 5, 40), (1078, 808, 118, 6, 60), (1198, 808, 34, 6, 60)),
    (1200, 1400, (1337, 668, 116, 12, 84), (1338, 668, 90, 13, 98), (1340, 668, 62, 11, 84)),  # the tree behind
    (400, 850, (612, 420, 96, 8, 58), (568, 412, 128, 7, 66), (626, 412, 72, 8, 58), (714, 424, 42, 7, 66), (672, 412, 62, 6, 56)),  # Menara
    (400, 860, (478, 450, 164, 6, 48), (804, 444, 10, 5, 34), (782, 484, 14, 5, 30), (706, 527, 14, 5, 24)),
    (120, 505, (292, 538, 122, 7, 62), (330, 542, 102, 8, 58), (342, 566, 80, 9, 74), (420, 533, 58, 7, 54), (446, 564, 24, 7, 46), (248, 566, 158, 6, 46)),
    (1380, 1790, (1476, 590, 122, 7, 60), (1444, 550, 132, 6, 50), (1410, 722, 160, 6, 30), (1546, 520, 116, 5, 50), (1572, 476, 86, 7, 54)),  # the great oak
    (1380, 1790, (1602, 472, 76, 6, 48), (1656, 493, 42, 5, 40), (1744, 595, 26, 6, 36), (1712, 580, 66, 5, 44), (1462, 676, 126, 6, 56), (1750, 752, 20, 5, 30)),
    (480, 602, (561, 662, 98, 10, 58), (563, 662, 70, 9, 58), (502, 652, 152, 5, 30)),  # behind Menara
    (1385, 1500, (1424, 842, 104, 17, 54), (1424, 842, 72, 13, 50)),  # two behind the great oak
    (1440, 1530, (1476, 884, 108, 11, 40), (1476, 884, 70, 10, 40)),
    (110, 330, (168, 588, 156, 6, 34), (272, 610, 100, 9, 44), (311, 616, 62, 7, 44)),
)


def _fork(R, leaf, x, y, bearing, w, length, out):
    """One bough, then two smaller, for as long as there are leaves to hide them."""
    turn = R.uniform(-22, 22)
    a, b = math.radians(bearing), math.radians(bearing + turn)
    mx, my = x + math.cos(a) * length / 2, y - math.sin(a) * length / 2
    x1, y1 = mx + math.cos(b) * length / 2, my - math.sin(b) * length / 2
    if not (0 <= int(y1) < leaf.shape[0] and 0 <= int(x1) < leaf.shape[1] and leaf[int(y1), int(x1)]):
        if length < 16:
            return
        return _fork(R, leaf, x, y, bearing + R.uniform(-14, 14), w * 0.92, length * 0.72, out)
    w1 = w * 0.62
    out.append(((x, y, w), (mx, my, (w + w1) / 2), (x1, y1, w1)))
    if w1 > 1.5:
        for side in (-1, 1):
            _fork(R, leaf, x1, y1, bearing + turn + side * R.uniform(17, 38), w1 * R.uniform(0.8, 1), length * R.uniform(0.62, 0.84), out)


def _unseen(im):
    """Trunks and boughs that leaves hide in the painting. Radar would find them, so they are drawn, joined on to
    what can be seen. Spruces get a mast, and boughs that slope down as a spruce's do."""
    R = random.Random(6)
    leaf = cv2.GaussianBlur((lifted(im).min(2) < 0.80).astype(np.float32), (0, 0), 4) > 0.62
    out = [
        ((1137, 850, 44), (1134, 806, 37), (1129, 772, 29), (1131, 736, 21)),  # the near oak's trunk, behind its middle leaves
        ((1118, 676, 12), (1108, 640, 10), (1100, 602, 8)),
        ((1128, 690, 11), (1154, 650, 8), (1180, 630, 7)),
        ((1138, 822, 17), (1096, 808, 13), (1044, 779, 9)),  # and the boughs that leave it there
        ((1134, 796, 16), (1123, 772, 13), (1111, 748, 11)),
        ((1134, 796, 16), (1146, 774, 13), (1155, 750, 11)),
        ((1328, 910, 31), (1328, 806, 29), (1331, 740, 25), (1338, 664, 19)),  # the tree behind it
    ]
    # trunks that stand behind the undergrowth
    for x, y, w in ((277, 930, 25), (403, 900, 8), (561, 830, 11), (583, 800, 7), (762, 890, 12), (664, 870, 7), (213, 890, 9), (1477, 940, 18), (1424, 950, 24), (2060, 940, 9), (2210, 936, 9), (2377, 940, 12), (2335, 930, 9), (2243, 930, 6)):
        out.append(((x, y, w), (x, (y + GROUND + 8) / 2, w * 1.04), (x, GROUND + 8, w * 1.1)))
    for left, right, *buds in BUDS:
        crown = leaf.copy()
        crown[:, :left] = crown[:, right:] = False
        for x, y, bearing, w, length in buds:
            _fork(R, crown, x, y, bearing, w, length, out)
    spruces = ((1981, 652, 11, 1), (2142, 556, 15, 1), (2293, 622, 12, 1), (2377, 700, 10, 1), (2060, 674, 7, 0), (2210, 640, 7, 0), (2335, 530, 8, 0), (2243, 690, 5, 0))
    for x, top, w, near in spruces:
        out.append(((x, GROUND - (30 if near else 20), w), (x, (GROUND + top) / 2, w * 0.7), (x, top + 12, 1.5)))
        n = 15 if near else 10
        for i in range(n):
            for side in (-1, 1):
                k = min(max((i + R.uniform(-0.38, 0.38)) / (n - 1), 0), 1)
                y = GROUND - 66 - (GROUND - 96 - top) * k**0.94
                r = ((GROUND - top) * (0.21 if near else 0.15) * (1 - k) + 6) * R.uniform(0.72, 1.0)
                thick = (4.4 if near else 2.8) * (1 - 0.62 * k)
                dip = R.uniform(0.18, 0.34)
                out.append(((x, y, thick), (x + side * r * 0.55, y + r * dip * 0.7, thick * 0.66), (x + side * r, y + r * dip * 0.8, 0.9)))
    return out


def _walk(points, n=14):
    """A smooth way through (x, y, width) points."""
    P = [points[0], *points, points[-1]]
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1 : i + 3]
        for k in range(n):
            t = k / n
            yield tuple(
                0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t**3)
                for m in range(3)
            )
    yield points[-1]


def _limbs(W, H, limbs, layers, bark=None):
    """Limbs drawn as tapering strokes. layers: (share of the width, shift to the light, colour, opacity).
    bark: a random source, to engrave the wider ones with lines that follow the grain."""
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(s)
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    for limb in limbs:
        way = list(_walk(limb))
        for share, shift, colour, alpha in layers:
            c.set_source_rgba(*rgb(colour), alpha)
            for (x0, y0, w0), (x1, y1, w1) in zip(way, way[1:]):
                c.set_line_width(max(0.8, (w0 + w1) / 2 * share))
                c.move_to(x0 - w0 * shift, y0 - w0 * shift * 0.3)
                c.line_to(x1 - w1 * shift, y1 - w1 * shift * 0.3)
                c.stroke()
        if bark and limb[0][2] > 5:
            fine = list(_walk(limb, 40))
            for _ in range(int(limb[0][2] * 1.3)):
                across, k = bark.uniform(-0.44, 0.44), bark.randrange(len(fine) - 12)
                dark = across > -0.1 or bark.random() < 0.4
                c.set_source_rgba(*rgb("#5E1D06" if dark else "#FFD08A"), bark.uniform(0.35, 0.85))
                c.set_line_width(bark.uniform(0.6, min(1.7, 0.5 + limb[0][2] * 0.05)))
                for n, (x, y, w) in enumerate(fine[k : k + bark.randrange(10, 46)]):
                    bx, by = x + w * across + math.sin(n * 0.35 + across * 9) * 0.5, y
                    c.line_to(bx, by) if n else c.move_to(bx, by)
                c.stroke()
    s.flush()
    a = np.frombuffer(bytes(s.get_data()), np.uint8).reshape(H, s.get_stride() // 4, 4)[:, :W].astype(np.float32) / 255
    alpha = a[..., 3:]
    return a[..., 2::-1] / np.maximum(alpha, 1e-6), alpha[..., 0]


def wood(im):
    """The trunks and boughs alone, lit amber, as radar's long waves find them."""
    H, W = im.shape[:2]
    red = cv2.GaussianBlur(im[..., 0] - im[..., 1], (0, 0), 1.3)
    top = im.max(2)
    _, room = _limbs(W, H, SEEN, ((1, 0, "#FFFFFF", 1),))
    feet = np.zeros((H, W), np.uint8)
    for foot in FEET:
        cv2.fillPoly(feet, [np.array(foot, np.int32)], 1)
    room = (room > 0.5) | (feet == 1)
    # Leaves are painted with as much green as red. Wood has more red; its ink outline is simply dark.
    brown = cv2.morphologyEx(((red > 10.5) & (top < 226) & room).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) == 1
    ink = top < 118
    near = cv2.dilate(brown.astype(np.uint8), np.ones((3, 3), np.uint8)) == 1
    keep = room & (brown | (ink & near))
    round5 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    keep = cv2.morphologyEx(keep.astype(np.uint8), cv2.MORPH_CLOSE, round5)
    keep = cv2.morphologyEx(keep, cv2.MORPH_OPEN, round5)
    keep[GROUND + 4 :] = 0
    count, tag, box, _ = cv2.connectedComponentsWithStats(keep, connectivity=8)
    keep = np.isin(tag, [i for i in range(1, count) if box[i, cv2.CC_STAT_AREA] > 90])
    seen = cv2.GaussianBlur(keep.astype(np.float32), (0, 0), 0.9)
    light = np.clip((top - 62) / 140, 0, 1)
    stops = [s for s, _ in AMBER]
    colours = np.array([rgb(h) for _, h in AMBER])
    lit = np.stack([np.interp(light, stops, colours[:, i]) for i in range(3)], -1)
    # Under the painted wood lies the same tree drawn whole, so a bough that dips behind leaves is never cut off.
    whole = [tuple((x, y, w * (0.80 if limb[0][2] > 28 else 0.56)) for x, y, w in limb) for limb in SEEN] + _unseen(im)
    coats = ((1, 0, "#6E2509", 1), (0.70, 0.05, "#CF6A1A", 1), (0.26, 0.15, "#F5A03C", 0.75))
    drawn, hidden = _limbs(W, H, whole, coats, bark=random.Random(9))
    seen[GROUND + 3 :] = hidden[GROUND + 3 :] = 0
    hidden = hidden * (1 - seen)
    torn = _torn(H, W)
    seen, hidden = seen * torn, hidden * torn
    alpha = seen + hidden
    colour = (lit * seen[..., None] + drawn * hidden[..., None]) / np.maximum(alpha, 1e-6)[..., None]
    return np.dstack([colour, np.clip(alpha, 0, 1)]).clip(0, 1).__mul__(255).__add__(0.5).astype(np.uint8)


def _torn(H, W):
    """The painting's right side, let go as a wash does at the edge of the wet paper: 1 inside, 0 outside."""
    R = np.random.default_rng(4)
    edge = np.zeros(H, np.float32)
    for size, depth in ((150, 15), (46, 8), (13, 4)):
        knots = R.uniform(-1, 1, H // size + 3).astype(np.float32)
        edge += depth * np.interp(np.arange(H) / size, np.arange(len(knots)), knots)
    x = np.arange(W, dtype=np.float32)[None]
    return np.clip((W - 34 + edge[:, None] - x) / 9, 0, 1)


def plate(im, stone):
    """The finished painting on the page's own paper, so that no edge shows: the tower inked a little more firmly,
    since it is there to be compared, and the right side torn."""
    white = lifted(im) ** (1 + 0.8 * stone[..., None])
    return (1 - (1 - white) * _torn(*white.shape[:2])[..., None]) * np.array(rgb(PAPER), np.float32)


def _through_leaves(D, slope):
    """How much paint a ray of sunlight has crossed when it reaches each pixel."""
    H, W = D.shape
    wide = W + int(slope * H) + 2
    there = np.float32([[1, -slope, slope * H], [0, 1, 0]])
    lean = cv2.warpAffine(D, there, (wide, H), flags=cv2.INTER_LINEAR)
    crossed = np.cumsum(lean, 0, dtype=np.float32) * math.hypot(1, slope)
    return cv2.warpAffine(crossed, there, (W, H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)


def sunlit(im):
    """What sunlight reaches, and so all that a camera can see: the outer leaves, on the sunny side. Light fades to
    a third for every LEAF_DEPTH pixels of leaves it crosses. Also the rays, and where each one lands."""
    white = lifted(im)
    H, W = white.shape[:2]
    paint = cv2.GaussianBlur((white.min(2) < 0.87).astype(np.float32), (0, 0), 1.6)
    paint[GROUND - 3 :] = 0
    paint[:, :100] = 0
    paint[:300, :] = 0
    green = im[..., 1] - im[..., 2]
    tower = np.zeros((H, W), bool)
    tower[:, :168] = True
    paint[tower & (cv2.GaussianBlur(green, (0, 0), 3) < 26)] = 0
    crossed = _through_leaves(paint, SUN)
    light = np.exp(-np.maximum(crossed - 6, 0) / LEAF_DEPTH)
    top = im.max(2)
    tone = np.clip((top - 62) / 128, 0, 1) * 0.72 + light * 0.30
    stops = [s for s, _ in LEAF_LIGHT]
    colours = np.array([rgb(h) for _, h in LEAF_LIGHT])
    lit = np.stack([np.interp(tone, stops, colours[:, i]) for i in range(3)], -1)
    alpha = np.clip(paint * 1.4, 0, 1) * np.clip(light * 1.12, 0, 1)
    alpha *= _torn(H, W)
    alpha[alpha < 0.03] = 0
    picture = (np.dstack([lit, alpha]).clip(0, 1) * 255 + 0.5).astype(np.uint8)
    rays = []
    for k in range(32):
        x0 = -420 + k * 91
        for y in range(0, GROUND):
            x = int(x0 + SUN * y)
            if 0 <= x < W - 40 and crossed[y, x] > 9 and paint[y, x] > 0.5:
                y0 = max(0, math.ceil((-94 - x0) / SUN))  # rays come in over the left margin, not from beyond it
                rays.append((round(x0 + SUN * y0), y0, x, y))
                break
    return picture, rays


def _spread(allowed, n, seed, box):
    """n places inside a mask, each as far from the others as can be found."""
    R = random.Random(seed)
    x0, y0, x1, y1 = box
    ys, xs = np.nonzero(allowed[y0:y1, x0:x1])
    spots = []
    for _ in range(n):
        best, far = None, -1.0
        for _ in range(260):
            k = R.randrange(len(xs))
            p = (int(xs[k]) + x0, int(ys[k]) + y0)
            d = min((math.dist(p, q) for q in spots), default=1e9)
            if d > far:
                best, far = p, d
        spots.append(best)
    return sorted(spots)


def dots(im, shares):
    """A hundred dots for each forest, one for every hundredth of its carbon: in the living trees, on the ground,
    or in the soil. shares: {forest: (percent in trees, percent in soil)}; the rest lies on the ground."""
    white = lifted(im)
    painted = cv2.GaussianBlur((white.min(2) < 0.86).astype(np.float32), (0, 0), 3) > 0.7
    above, below = painted.copy(), painted.copy()
    above[GROUND - 14 :] = False
    below[: GROUND + 16] = False
    areas = {
        "tropical": ((170, 300, 850, GROUND), (60, GROUND, 860, 1036)),
        "boreal": ((1900, 540, 2352, GROUND), (1840, GROUND, 2350, 1160)),
    }
    out = {}
    for i, (forest, (trees, soil)) in enumerate(shares.items()):
        up, down = areas[forest]
        ground = round(100 - trees - soil)
        step = (down[2] - down[0]) / ground
        out[forest] = {
            "trees": _spread(above, round(trees), 3 + i, up),
            "ground": [(round(down[0] + step * (k + 0.5)), GROUND) for k in range(ground)],
            "soil": _spread(below, round(soil), 13 + i, down),
        }
    return out
