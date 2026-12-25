#!/usr/bin/env python3
"""Build "The same hug" (P2-19): 4,136 real trees with the same trunk, as the leaves of one tree.

Every tree in the Tallo database whose trunk is 39 to 41 cm across, with height and crown width
both measured and neither flagged as an outlier, becomes a leaf. A leaf hangs at its tree's true
height; leaves run left to right from the driest home to the wettest. Branches carry no data: they
are grown by space colonisation (Runions et al., 2007) to join every leaf to one trunk.

Sources (all checked by size and md5 before use):
  Tallo v1.0.0, Zenodo 10.5281/zenodo.6637599 (CC BY 4.0): Tallo.csv, Tallo_references.csv.
  Aridity index at each tree: Tallo_environment.csv.zip in github.com/selva-lab-repo/TALLO,
  extracted by Tallo's authors from the Global Aridity Index v2 (offered for non-commercial use).
  The index is used only to order the trees and pick a colour step; its values are NOT written out.
  Country outlines: world-atlas 2.0.2 (Natural Earth 1:50m), from node_modules (run `npm ci` first).

Writes static/data/same_hug_{trees,wide,mid,narrow}.json, their MANIFEST.json entries, and
src/lib/data/same_hug.json (the figures the page's prose uses).

Run from the repo root:
    pip install -r pipeline/requirements-same-hug.txt
    python3 -I pipeline/same_hug.py            # fetch, verify, build
    python3 -I pipeline/same_hug.py --check    # rebuild in memory; exit 1 if any file differs
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import math
import shlex
import subprocess
import sys
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path
from statistics import median
from typing import Any, NoReturn

import numpy as np
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "pipeline" / "raw" / "tallo"
DATA = ROOT / "static" / "data"
MANIFEST = DATA / "MANIFEST.json"
FACTS = ROOT / "src" / "lib" / "data" / "same_hug.json"
ATLAS = ROOT / "node_modules" / "world-atlas" / "countries-50m.json"
SCRIPT = "pipeline/same_hug.py"

TALLO_COMMIT = "95d7788d204c090fa4c425ac21db76d2b5bb25c9"
INPUTS = {  # name: (url, bytes, md5)
    "Tallo.csv": (
        "https://zenodo.org/api/records/6637599/files/Tallo.csv/content",
        49_059_652, "39bc05164a8cafa237c9b5fea5d73544"),
    "Tallo_references.csv": (
        "https://zenodo.org/api/records/6637599/files/Tallo_references.csv/content",
        10_689, "78fa6d113b578e66fe42f34494fc1adc"),
    "Tallo_environment.csv.zip": (
        f"https://raw.githubusercontent.com/selva-lab-repo/TALLO/{TALLO_COMMIT}/Jucker%20et%20al.%202022/Tallo_environment.csv.zip",
        None, "0dc75e0ba580a12fc25f0851a3891e72"),
}
ATLAS_MD5 = "239ced89dacefa7dd305db600fae85cc"
USER_AGENT = "heartwood-pipeline/1.0 (+https://github.com/nihilisticiconoclast/heartwood)"

# Independent counts: the first is published by Tallo's authors, the second fixed when the plate was approved.
ORACLE_TALLO_ROWS = 498_838
ORACLE_TREES = 4_136

TRUNK_CM = (39.0, 41.0)
SHADES = 24
THRESHOLDS = (0.5, 1.0, 1.5)  # rain as a multiple of what the air could evaporate
# Ramp stops on the aridity index, driest first; the colours are --ramp-dry-1..9 in tokens.css.
RAMP_STOPS = (0.10, 0.30, 0.42, 0.56, 0.74, 0.95, 1.20, 1.60, 3.10)
WYTHAM = {"lat": 51.767, "lon": -1.333, "reference": "16", "names": ("Evans et al. (2015)", "United Kingdom woodlands")}

# Leaf shapes (order fixed: hug.ts draws them by number).
UNNAMED, PINE, SPRIG, LOBED_OAK, OAK, MAPLE, EUCALYPT, PEA, TROPICAL, TEMPERATE = range(10)
LOBED = set(
    "robur petraea pubescens pyrenaica cerris alba rubra coccinea velutina canariensis stellata falcata "
    "ellipsoidalis palustris montana mongolica macranthera faberi michauxii nigra".split())
CONIFERS = set("Picea Abies Pseudotsuga Tsuga Larix Podocarpus Dacrydium Thuja Prumnopitys Cupressus Chamaecyparis".split())
TROPICS = 23.5
COMMON = {
    "Abies alba": "silver fir", "Abies lasiocarpa": "subalpine fir", "Acer campestre": "field maple",
    "Acer pseudoplatanus": "sycamore", "Acer rubrum": "red maple",
    "Acer saccharum": "sugar maple", "Avicennia germinans": "black mangrove", "Beilschmiedia tawa": "tawa",
    "Betula alleghaniensis": "yellow birch", "Betula pendula": "silver birch",
    "Bursera simaruba": "gumbo-limbo", "Carpinus betulus": "hornbeam", "Castanea sativa": "sweet chestnut",
    "Crataegus monogyna": "hawthorn", "Eucalyptus globulus": "blue gum", "Fagus grandifolia": "American beech",
    "Fagus orientalis": "Oriental beech", "Fagus sylvatica": "beech", "Fraxinus americana": "white ash",
    "Fraxinus excelsior": "ash", "Juglans nigra": "black walnut",
    "Larix decidua": "European larch", "Liquidambar styraciflua": "sweetgum", "Liriodendron tulipifera": "tulip tree",
    "Manilkara zapota": "sapodilla", "Nothofagus fusca": "red beech", "Nothofagus menziesii": "silver beech",
    "Picea abies": "Norway spruce", "Picea engelmannii": "Engelmann spruce", "Picea glauca": "white spruce",
    "Picea rubens": "red spruce", "Pinus contorta": "lodgepole pine",
    "Pinus halepensis": "Aleppo pine", "Pinus massoniana": "Masson pine", "Pinus nigra": "black pine",
    "Pinus palustris": "longleaf pine", "Pinus pinaster": "maritime pine", "Pinus pinea": "stone pine",
    "Pinus ponderosa": "ponderosa pine", "Pinus radiata": "Monterey pine", "Pinus strobus": "eastern white pine",
    "Pinus sylvestris": "Scots pine", "Pinus taeda": "loblolly pine", "Populus nigra": "black poplar",
    "Populus tremula": "aspen", "Populus tremuloides": "quaking aspen",
    "Pseudotsuga menziesii": "Douglas fir", "Quercus acutissima": "sawtooth oak", "Quercus alba": "white oak",
    "Quercus brantii": "Brant's oak", "Quercus cerris": "Turkey oak", "Quercus coccinea": "scarlet oak",
    "Quercus faginea": "Portuguese oak", "Quercus ilex": "holm oak", "Quercus infectoria": "Aleppo oak",
    "Quercus libani": "Lebanon oak", "Quercus petraea": "sessile oak", "Quercus pubescens": "downy oak",
    "Quercus pyrenaica": "Pyrenean oak", "Quercus robur": "English oak", "Quercus rubra": "red oak",
    "Quercus suber": "cork oak", "Quercus velutina": "black oak", "Tilia americana": "American lime",
    "Tilia cordata": "small-leaved lime", "Tilia platyphyllos": "large-leaved lime",
    "Tsuga canadensis": "eastern hemlock", "Tsuga heterophylla": "western hemlock",
}
COUNTRY_NAMES = {
    "Bosnia and Herz.": "Bosnia and Herzegovina", "Congo": "Republic of the Congo", "Dem. Rep. Congo": "DR Congo",
    "United States of America": "United States",
}

# One sheet per layout, in drawing units. px = units per metre of height, the same for trunk and hugger.
SHEETS: dict[str, dict[str, float]] = {
    "wide": dict(W=1400, H=872, x0=116, x1=1274, ground=800, px=14.3, step=5.0, kill=8.0, sep=9.2),
    "mid": dict(W=760, H=806, x0=84, x1=668, ground=732, px=13.2, step=4.2, kill=6.4, sep=6.6),
    "narrow": dict(W=390, H=690, x0=18, x1=372, ground=596, px=11.3, step=3.2, kill=4.4, sep=4.5),
}
# Limbs drawn by hand, as (fraction across, metres up), so the tree has a good skeleton to grow from.
LIMBS = [
    [(.430, 0), (.431, .9), (.434, 2.0), (.436, 3.4), (.430, 5.0), (.426, 7.0), (.434, 9.2), (.452, 11.8)],
    [(.430, 5.0), (.402, 6.0), (.365, 5.9), (.325, 6.0), (.28, 6.9), (.235, 7.2), (.19, 6.6), (.14, 6.6), (.09, 7.5), (.045, 9.2)],
    [(.325, 6.0), (.312, 8.6), (.288, 11.2), (.275, 14.6)],
    [(.19, 6.6), (.176, 9.6), (.152, 12.2), (.142, 15.6)],
    [(.09, 7.5), (.072, 10.4), (.066, 13.6)],
    [(.426, 7.0), (.407, 9.6), (.383, 11.6), (.358, 14.2), (.344, 17.6)],
    [(.452, 11.8), (.462, 15.0), (.458, 18.5), (.466, 22.5), (.482, 27.0)],
    [(.434, 9.2), (.47, 10.6), (.512, 11.4), (.555, 12.7), (.60, 14.7), (.65, 16.1), (.70, 16.7), (.755, 17.7), (.81, 19.1), (.865, 19.8), (.915, 21.2), (.955, 23.6)],
    [(.512, 11.4), (.530, 15.5), (.538, 20.0), (.556, 24.5)],
    [(.60, 14.7), (.618, 19.0), (.630, 23.5), (.654, 28.0)],
    [(.70, 16.7), (.720, 21.0), (.730, 25.5), (.750, 29.5)],
    [(.81, 19.1), (.832, 24.0), (.848, 28.0), (.858, 32.0)],
    [(.915, 21.2), (.926, 25.0), (.946, 29.0)],
    [(.555, 12.7), (.578, 11.0), (.602, 9.4), (.632, 8.5)],
    [(.65, 16.1), (.676, 13.4), (.702, 11.4), (.736, 10.2)],
    [(.755, 17.7), (.782, 14.8), (.812, 12.8), (.846, 11.8)],
    [(.865, 19.8), (.890, 16.4), (.916, 13.8), (.946, 12.6)],
]


def fail(message: str) -> NoReturn:
    print(f"ERROR: {message}", file=sys.stderr)
    sys.exit(1)


# ---------------------------------------------------------------- inputs


def md5(path: Path) -> str:
    h = hashlib.md5()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def ensure(name: str) -> Path:
    """Return the cached raw file, downloading it if missing; stop on any size or md5 mismatch."""
    url, size, want = INPUTS[name]
    dest = RAW / name
    if not dest.exists():
        RAW.mkdir(parents=True, exist_ok=True)
        part = dest.with_suffix(dest.suffix + ".part")
        for attempt in range(1, 5):
            try:
                print(f"Downloading {url}")
                req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
                with urllib.request.urlopen(req, timeout=180) as resp, open(part, "wb") as out:
                    while chunk := resp.read(1 << 20):
                        out.write(chunk)
                part.replace(dest)
                break
            except (urllib.error.URLError, TimeoutError, OSError) as exc:
                part.unlink(missing_ok=True)
                if attempt == 4:
                    fail(f"could not fetch {url}: {exc}")
                time.sleep(2 ** (attempt - 1))
    got = md5(dest)
    if got != want or (size is not None and dest.stat().st_size != size):
        fail(f"{dest.relative_to(ROOT)}: size {dest.stat().st_size}, md5 {got}; expected {size}, {want}")
    print(f"Verified {dest.relative_to(ROOT)} (md5 {got})")
    return dest


def number(text: str) -> float | None:
    return None if text in ("", "NA") else float(text)


def load_trees() -> list[dict[str, Any]]:
    """The trees with this trunk, with the aridity index joined on tree_id."""
    env: dict[str, float | None] = {}
    with zipfile.ZipFile(ensure("Tallo_environment.csv.zip")) as zf:
        raw = zf.read("Tallo_environment.csv").decode("latin-1")
    for r in csv.DictReader(io.StringIO(raw)):
        env[r["tree_id"]] = number(r["aridity_index"])

    rows, trees = 0, []
    with open(ensure("Tallo.csv"), encoding="latin-1", newline="") as f:
        for r in csv.DictReader(f):
            rows += 1
            trunk, height, crown = (number(r[k]) for k in ("stem_diameter_cm", "height_m", "crown_radius_m"))
            if trunk is None or not TRUNK_CM[0] <= trunk <= TRUNK_CM[1] or height is None or crown is None:
                continue
            if r["height_outlier"] == "Y" or r["crown_radius_outlier"] == "Y":
                continue
            if r["tree_id"] not in env:
                fail(f"{r['tree_id']} has no row in the environment table")
            if env[r["tree_id"]] is None:
                fail(f"{r['tree_id']} has no aridity index")
            trees.append(dict(
                id=r["tree_id"], trunk=trunk, height=height, crown=2 * crown, aridity=env[r["tree_id"]],
                lat=float(r["latitude"]), lon=float(r["longitude"]), reference=r["reference_id"],
                division=r["division"], family=r["family"], genus=r["genus"],
                species="" if r["species"] in ("", "NA") else r["species"]))
    if rows != ORACLE_TALLO_ROWS or len(env) != ORACLE_TALLO_ROWS:
        fail(f"Tallo has {rows:,} rows and {len(env):,} environment rows; expected {ORACLE_TALLO_ROWS:,} of each")
    if len(trees) != ORACLE_TREES:
        fail(f"{len(trees):,} trees pass the filter; expected {ORACLE_TREES:,}")
    # Driest home first. Unnamed species sort last among ties, and tree_id settles the rest.
    trees.sort(key=lambda t: (t["aridity"], t["lat"], t["lon"], t["species"] == "", t["species"], t["id"]))
    print(f"{rows:,} trees in Tallo; {len(trees):,} have this trunk with height and crown measured")
    return trees


# ---------------------------------------------------------------- countries


def load_countries() -> list[tuple[str, tuple[float, float, float, float], list[list[tuple[float, float]]]]]:
    if not ATLAS.exists():
        fail(f"{ATLAS.relative_to(ROOT)} is missing: run `npm ci` first")
    if md5(ATLAS) != ATLAS_MD5:
        fail(f"{ATLAS.relative_to(ROOT)}: md5 {md5(ATLAS)}, expected {ATLAS_MD5}")
    topo = json.loads(ATLAS.read_text(encoding="utf-8"))
    (sx, sy), (tx, ty) = topo["transform"]["scale"], topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x, y = x + dx, y + dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)

    def ring(indices: list[int]) -> list[tuple[float, float]]:
        out: list[tuple[float, float]] = []
        for i in indices:
            pts = arcs[i] if i >= 0 else arcs[~i][::-1]
            out += pts if not out else pts[1:]
        return out

    polygons = []
    for g in topo["objects"]["countries"]["geometries"]:
        parts = g["arcs"] if g["type"] == "MultiPolygon" else [g["arcs"]] if g["type"] == "Polygon" else []
        for p in parts:
            rings = [ring(r) for r in p]
            xs, ys = [q[0] for q in rings[0]], [q[1] for q in rings[0]]
            polygons.append((g["properties"]["name"], (min(xs), min(ys), max(xs), max(ys)), rings))
    return polygons


def inside(x: float, y: float, ring: list[tuple[float, float]]) -> bool:
    hit = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def distance(x: float, y: float, ring: list[tuple[float, float]]) -> float:
    best = math.inf
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        dx, dy = x2 - x1, y2 - y1
        t = max(0.0, min(1.0, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy))) if dx or dy else 0.0
        best = min(best, math.hypot(x - x1 - t * dx, y - y1 - t * dy))
    return best


def add_countries(trees: list[dict[str, Any]]) -> None:
    polygons = load_countries()
    found: dict[tuple[float, float], str] = {}
    for lat, lon in sorted({(t["lat"], t["lon"]) for t in trees}):
        for name, (x0, y0, x1, y1), rings in polygons:
            if x0 <= lon <= x1 and y0 <= lat <= y1 and inside(lon, lat, rings[0]) and not any(inside(lon, lat, h) for h in rings[1:]):
                found[lat, lon] = name
                break
        else:
            near = min(((distance(lon, lat, r[0]), n) for n, (x0, y0, x1, y1), r in polygons
                        if x0 - 1 <= lon <= x1 + 1 and y0 - 1 <= lat <= y1 + 1), default=(math.inf, ""))
            if near[0] > 0.05:
                fail(f"({lat}, {lon}) is {near[0]:.3f} degrees from any land")
            found[lat, lon] = near[1]
            print(f"  just off the coast: ({lat}, {lon}) -> {near[1]}, {near[0]:.3f} degrees away")
    for t in trees:
        name = found[t["lat"], t["lon"]]
        t["country"] = COUNTRY_NAMES.get(name, name)
        if "." in t["country"]:
            fail(f"abbreviated country name {t['country']!r}: add it to COUNTRY_NAMES")


# ---------------------------------------------------------------- what each leaf looks like


def kind(t: dict[str, Any]) -> int:
    if not t["species"]:
        return UNNAMED
    if t["genus"] == "Pinus":
        return PINE
    if t["division"] == "Gymnosperm":
        if t["genus"] not in CONIFERS:
            fail(f"unexpected gymnosperm genus {t['genus']!r}")
        return SPRIG
    if t["genus"] == "Quercus":
        return LOBED_OAK if t["species"].split()[1] in LOBED else OAK
    if t["genus"] in ("Acer", "Liquidambar"):
        return MAPLE
    if t["genus"] in ("Eucalyptus", "Corymbia", "Angophora"):
        return EUCALYPT
    if t["family"] == "Fabaceae":
        return PEA
    return TROPICAL if abs(t["lat"]) <= TROPICS else TEMPERATE


def shade(aridity: float) -> int:
    """0 (driest) to SHADES - 1 (wettest): equal steps along the ramp's nine stops, log-spaced between them."""
    a = min(max(aridity, RAMP_STOPS[0]), RAMP_STOPS[-1])
    i = next(k for k in range(1, len(RAMP_STOPS)) if a <= RAMP_STOPS[k])
    lo, hi = RAMP_STOPS[i - 1], RAMP_STOPS[i]
    along = (i - 1 + math.log(a / lo) / math.log(hi / lo)) / (len(RAMP_STOPS) - 1)
    return min(SHADES - 1, int(along * SHADES))


# ---------------------------------------------------------------- one sheet: leaf places and branches


def catmull(points: np.ndarray, step: float) -> np.ndarray:
    p = np.vstack([2 * points[0] - points[1], points, 2 * points[-1] - points[-2]])
    out = []
    for i in range(1, len(p) - 2):
        p0, p1, p2, p3 = p[i - 1 : i + 3]
        for t in np.linspace(0, 1, max(2, int(np.ceil(np.linalg.norm(p2 - p1) / step))), endpoint=False):
            out.append(.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t**3))
    out.append(p[-2])
    return np.array(out)


def rolling(values: np.ndarray, half: int, fn: Any) -> np.ndarray:
    return np.array([fn(values[max(0, i - half) : i + half + 1]) for i in range(len(values))])


def spread(x: np.ndarray, y: np.ndarray, sep: float, limit: float) -> np.ndarray:
    """Push crowded leaves apart sideways only, never more than `limit` from their place in the order."""
    home, x = x.copy(), x.copy()
    for _ in range(90):
        pairs = cKDTree(np.c_[x, y]).query_pairs(sep, output_type="ndarray")
        if not len(pairs):
            break
        pairs = pairs[np.lexsort((pairs[:, 1], pairs[:, 0]))]
        a, b = pairs.T
        dx, dy = x[b] - x[a], y[b] - y[a]
        side = np.where(dx == 0, np.where((a + b) % 2 == 0, 1, -1), np.sign(dx))
        push = (np.sqrt(np.maximum(sep**2 - dy**2, 0)) - np.abs(dx)) * .25 * side
        move, count = np.zeros_like(x), np.zeros_like(x)
        np.add.at(move, a, -push)
        np.add.at(move, b, push)
        np.add.at(count, a, 1)
        np.add.at(count, b, 1)
        x = np.clip(x + move / np.maximum(count, 1) ** .5, home - limit, home + limit)
    return x


def grow(cfg: dict[str, float], leaves: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray, int]:
    """Space colonisation: hungry leaves pull the nearest twig towards them until every leaf is reached."""
    span, step = cfg["x1"] - cfg["x0"], cfg["step"]
    pos: list[np.ndarray] = []
    par: list[int] = []
    for limb in LIMBS:
        curve = catmull(np.array([(cfg["x0"] + f * span, cfg["ground"] - m * cfg["px"]) for f, m in limb]), step)
        if pos:
            prev = int(np.argmin(np.hypot(*(np.array(pos) - curve[0]).T)))
            curve = curve[1:]
        else:
            prev = -1
        for q in curve:
            pos.append(q)
            par.append(prev)
            prev = len(pos) - 1
    drawn = len(pos)

    up = np.array([0, -1.0])
    attach = np.full(len(leaves), -1)
    chosen: list[int] = []  # an evenly scattered few go first, so boughs form before twigs
    for k in np.random.default_rng(7).permutation(len(leaves)):
        if not chosen or np.min(np.hypot(*(leaves[chosen] - leaves[k]).T)) > cfg["sep"] * 3.6:
            chosen.append(int(k))
    for pool, kill, final in ((np.array(sorted(chosen)), cfg["kill"] * 2, False), (np.arange(len(leaves)), cfg["kill"], True)):
        active, patient = pool.copy(), False
        for _ in range(900):
            nodes = np.array(pos)
            tree = cKDTree(nodes)
            d, i = tree.query(leaves[active])
            hit = d <= kill
            if final:
                attach[active[hit]] = i[hit]
            active, d, i = active[~hit], d[~hit], i[~hit]
            if not len(active):
                break
            near = np.ones(len(d), bool) if patient else d < max(kill * 2.2, np.quantile(d, .55) + 1e-6)
            pull: dict[int, list[Any]] = {}
            for k, vec, w in zip(i[near], ((leaves[active] - nodes[i]) / d[:, None])[near], 1 / d[near]):
                acc = pull.setdefault(int(k), [np.zeros(2), 0.0])
                acc[0] += vec * w
                acc[1] += w
            added = 0
            for k, (vec, w) in pull.items():
                back = pos[k] - pos[par[k]] if par[k] >= 0 else up * step
                u = vec / w + .45 * back / (np.linalg.norm(back) + 1e-9) + .10 * up
                n = np.linalg.norm(u)
                if n < 1e-6:
                    continue
                q = pos[k] + u / n * step
                if tree.query(q)[0] < step * .45:
                    continue
                pos.append(q)
                par.append(k)
                added += 1
            if not added:
                if patient:
                    break
                patient = True
    if (attach < 0).any():
        attach[attach < 0] = cKDTree(np.array(pos)).query(leaves[attach < 0])[1]
    return np.array(pos), np.array(par), attach, drawn


def prune_and_smooth(pos: np.ndarray, par: np.ndarray, attach: np.ndarray, drawn: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    keep = np.zeros(len(pos), bool)
    keep[0] = True
    for a in attach:
        while a >= 0 and not keep[a]:
            keep[a] = True
            a = par[a]
    index = np.full(len(pos), -1)
    index[keep] = np.arange(keep.sum())
    fixed = (np.arange(len(pos)) < drawn)[keep]
    pos, par, attach = pos[keep], np.where(par[keep] >= 0, index[par[keep]], -1), index[attach]
    kids: list[list[int]] = [[] for _ in pos]
    for i, p in enumerate(par):
        if p >= 0:
            kids[p].append(i)
    for _ in range(14):  # relax what grew; the drawn limbs are already smooth
        new = pos.copy()
        for i in range(len(pos)):
            if not fixed[i] and par[i] >= 0 and kids[i]:
                new[i] = .5 * pos[i] + .25 * pos[par[i]] + .25 * pos[kids[i]].mean(0)
        pos = new
    return pos, par, attach


def build_sheet(name: str, trees: list[dict[str, Any]], shades: list[int]) -> dict[str, Any]:
    cfg = SHEETS[name]
    n, span = len(trees), cfg["x1"] - cfg["x0"]
    h = np.array([t["height"] for t in trees])
    iqr = rolling(h, 150, lambda v: np.quantile(v, .85) - np.quantile(v, .15))  # crowded stretches get more room
    room = rolling(np.clip(np.median(iqr) / iqr, .85, 1.5), 200, np.mean)
    f = (np.cumsum(room) - room / 2) / room.sum()
    home, y = cfg["x0"] + f * span, cfg["ground"] - h * cfg["px"]
    x = spread(home + np.random.default_rng(40).normal(0, .6, n), y, cfg["sep"], span * .016)
    pos, par, attach = prune_and_smooth(*grow(cfg, np.c_[x, y]))
    if not (par[1:] < np.arange(1, len(par))).all() or par[0] != -1:
        fail(f"{name}: a twig comes before its parent")

    # Tenths of a unit; twigs as steps from their parent, which compress far better than positions.
    q = np.rint(pos * 10).astype(int)
    up = np.arange(1, len(par)) - par[1:]
    step = q[1:] - q[par[1:]]
    aridity = np.array([t["aridity"] for t in trees])
    cuts = [int(round((cfg["x0"] + float(np.interp((aridity < k).sum(), np.arange(n) + .5, f)) * span) * 10)) for k in THRESHOLDS]
    edges = np.append((home[1:] + home[:-1]) / 2, cfg["x1"])
    strip = [[s, int(round(float(edges[i]) * 10))] for i, s in enumerate(shades) if i == n - 1 or shades[i + 1] != s]
    reach = float(np.hypot(*(np.c_[x, y] - pos[attach]).T).max())
    print(f"  {name}: {len(pos):,} twigs, longest leaf stalk {reach:.1f} units, median sideways nudge {np.median(np.abs(x - home)):.1f}")
    return {
        "grain": "att, lx: one entry per tree, in the order of same_hug_trees.json; up, dx, dy: one per twig after the first",
        "units": "tenths of a drawing unit; px is drawing units per metre of height",
        **{k: cfg[k] for k in ("W", "H", "x0", "x1", "ground", "px")},
        "cuts": cuts, "strip": strip, "root": q[0].tolist(),
        "lx": np.rint(x * 10).astype(int).tolist(), "att": attach.tolist(),
        "up": up.tolist(), "dx": step[:, 0].tolist(), "dy": step[:, 1].tolist(),
    }


# ---------------------------------------------------------------- facts and outputs


def tenth(v: float) -> float:
    """One decimal, halves away from zero, as a reader would round it."""
    return math.floor(v * 10 + .5 + 1e-9) / 10


def middle(group: list[int], trees: list[dict[str, Any]]) -> int:
    """The tree whose height is its group's median (ties: the one whose climate is most typical of the group)."""
    h, a = median(trees[i]["height"] for i in group), median(trees[i]["aridity"] for i in group)
    return min(group, key=lambda i: (abs(trees[i]["height"] - h) + 2 * abs(trees[i]["aridity"] - a), i))


def build() -> dict[Path, bytes]:
    trees = load_trees()
    add_countries(trees)
    n = len(trees)

    with open(ensure("Tallo_references.csv"), encoding="latin-1", newline="") as f:
        refs = {r["reference_id"]: r["source"] for r in csv.DictReader(f)}
    wytham = [i for i, t in enumerate(trees) if t["country"] == "United Kingdom"]
    for i in wytham:
        t = trees[i]
        if (t["lat"], t["lon"], t["reference"]) != (WYTHAM["lat"], WYTHAM["lon"], WYTHAM["reference"]):
            fail(f"{t['id']} is in the UK but not at Wytham Woods: {t['lat']}, {t['lon']}, reference {t['reference']}")
    if not all(part in refs[WYTHAM["reference"]] for part in WYTHAM["names"]):
        fail(f"reference {WYTHAM['reference']} is {refs[WYTHAM['reference']]!r}, not Evans et al. (2015)")
    print(f"Wytham Woods: {len(wytham)} trees from {refs[WYTHAM['reference']]!r}")

    def pick(species: str, country: str) -> list[int]:
        return [i for i, t in enumerate(trees) if t["species"] == species and t["country"] == country]

    heights = [t["height"] for t in trees]
    dry = sum(t["aridity"] < THRESHOLDS[0] for t in trees)
    spain = [t["height"] for t in trees if t["country"] == "Spain"]
    print("How the two typical heights move if the aridity index is wrong by a constant factor:")
    for k in (0.8, 0.9, 1.0, 1.1, 1.2, 1.3):
        c = sum(t["aridity"] * k < THRESHOLDS[0] for t in trees)
        print(f"  index x {k}: {c:,} dry trees, medians {median(heights[:c]):.2f} m and {median(heights[c:]):.2f} m")

    marks = {
        "shortest": heights.index(min(heights)), "tallest": heights.index(max(heights)),
        "pine_spain": middle(pick("Pinus sylvestris", "Spain"), trees),
        "pine_poland": middle(pick("Pinus sylvestris", "Poland"), trees),
        "wytham": wytham,
    }
    facts = {
        "generated_by": SCRIPT,
        "trees": n, "countries": len({t["country"] for t in trees}), "trunk_cm": [int(v) for v in TRUNK_CM],
        "shortest_m": tenth(min(heights)), "tallest_m": tenth(max(heights)),
        "rain_over_thirst": list(THRESHOLDS),
        "dry_trees": dry, "dry_typical_m": tenth(median(heights[:dry])), "elsewhere_typical_m": tenth(median(heights[dry:])),
        "spain_share": round(len(spain) / n, 4),
        "spain_half_metre_share": round(sum(abs(h * 2 - round(h * 2)) < 1e-9 for h in spain) / len(spain), 4),
        "marks": marks,
        "pines_m": {c: tenth(heights[marks[f"pine_{c}"]]) for c in ("spain", "poland")},
        "wytham": [{"tree": COMMON[trees[i]["species"]], "height_m": tenth(heights[i])} for i in wytham],
        "holm_oaks_spain_typical_m": tenth(median(trees[i]["height"] for i in pick("Quercus ilex", "Spain"))),
        "leaf_shapes": [sum(kind(t) == k for t in trees) for k in range(10)],
    }
    if heights.count(min(heights)) != 1 or heights.count(max(heights)) != 1:
        fail("the shortest or tallest tree is tied: the plate's label needs rewording")

    species = sorted({t["species"] for t in trees if t["species"]})
    if set(COMMON) - set(species):
        fail(f"common names for species that aren't here: {sorted(set(COMMON) - set(species))}")
    print(f"{len(species)} species, {len(COMMON)} with a common name")
    countries = sorted({t["country"] for t in trees})
    shades = [shade(t["aridity"]) for t in trees]
    if shades != sorted(shades):
        fail("colour steps are not in the same order as the trees")
    s_index, c_index = {s: i for i, s in enumerate(species)}, {c: i for i, c in enumerate(countries)}
    rows = [[round(t["height"] * 10), round(t["crown"] * 10), shades[i], kind(t), s_index.get(t["species"], -1), c_index[t["country"]], round(t["trunk"] * 10)]
            for i, t in enumerate(trees)]
    line = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":"))
    head = {
        "grain": "one row = one real tree; rows run from the driest home to the wettest",
        "fields": ["height_dm", "crown_width_dm", "colour_step", "leaf_shape", "species", "country", "trunk_mm"],
        "species": [[s, COMMON.get(s, "")] for s in species], "countries": countries,
    }
    body = "{\n" + "".join(f"{line(k)}:{line(v)},\n" for k, v in head.items()) + '"trees":[\n' + ",\n".join(map(line, rows)) + "\n]}\n"

    out = {DATA / "same_hug_trees.json": body.encode()}
    for name in SHEETS:
        sheet = build_sheet(name, trees, shades)
        out[DATA / f"same_hug_{name}.json"] = ("{\n" + ",\n".join(f"{line(k)}:{line(v)}" for k, v in sheet.items()) + "\n}\n").encode()
    out[FACTS] = (json.dumps(facts, ensure_ascii=False, indent=2) + "\n").encode()
    return out


def script_commit() -> str:
    try:
        return subprocess.check_output(["git", "log", "-n", "1", "--format=%H", "--", SCRIPT], cwd=ROOT, text=True).strip() or fail(
            f"commit {SCRIPT} before building, so the manifest can name the commit that made the data")
    except (OSError, subprocess.CalledProcessError) as exc:
        fail(f"could not read the commit of {SCRIPT}: {exc}")


def update_manifest(outputs: dict[Path, bytes]) -> bytes:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    entries = {e["file"]: e for e in manifest["files"]}
    commit = script_commit()
    for path, data in outputs.items():
        if path.parent != DATA:
            continue
        entries[path.name] = {
            "file": path.name, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data), "script": SCRIPT, "commit": commit,
            "source": {
                "title": "Tallo database", "doi": "10.5281/zenodo.6637599", "version": "1.0.0", "archive": "Tallo.csv",
                "archive_md5": INPUTS["Tallo.csv"][2], "license": "CC-BY-4.0",
                "order_from": f"Global Aridity Index v2 as extracted in github.com/selva-lab-repo/TALLO@{TALLO_COMMIT[:7]}; order and colour step only, values not republished",
            },
            "grain": ("one row = one tree, 39 to 41 cm across, height and crown measured, driest home first" if path.name.endswith("trees.json")
                      else "one drawing sheet: a place for every tree in same_hug_trees.json, and the twigs that join them (twigs carry no data)"),
        }
    return (json.dumps({"schema_version": 1, "files": [entries[k] for k in sorted(entries)]}, ensure_ascii=False, indent=2) + "\n").encode()


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the data for The same hug from Tallo v1.0.0.")
    parser.add_argument("--check", action="store_true", help="rebuild in memory and exit 1 if any committed file differs")
    args = parser.parse_args()
    print("$ " + " ".join(shlex.quote(a) for a in ["python3", "-I", SCRIPT, *sys.argv[1:]]))
    outputs = build()
    if args.check:
        bad = [p for p, data in outputs.items() if not p.exists() or p.read_bytes() != data]
        for p in bad:
            print(f"DIFFERS: {p.relative_to(ROOT)}", file=sys.stderr)
        if bad:
            sys.exit(1)
        print(f"check: {len(outputs)} files identical")
        return
    manifest = update_manifest(outputs)
    for path, data in outputs.items():
        path.write_bytes(data)
        print(f"Wrote {path.relative_to(ROOT)} ({len(data):,} bytes, sha256 {hashlib.sha256(data).hexdigest()})")
    MANIFEST.write_bytes(manifest)
    print(f"Updated {MANIFEST.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
