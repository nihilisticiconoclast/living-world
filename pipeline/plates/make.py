#!/usr/bin/env python3
"""Paint the site's plates from its data: the Wytham wood and its balance, the clearing, and the relief maps.

    pip install -r pipeline/requirements-plates.txt && npm ci
    python3 -I pipeline/plates/make.py                 # paint everything
    python3 -I pipeline/plates/make.py wood clearing   # paint only these
    python3 -I pipeline/plates/make.py --check         # repaint and compare; exit 1 if anything differs

Inputs: static/data/wytham_trees.json and src/lib/data/sources.json (both in this repo), Natural Earth
outlines from node_modules/world-atlas, and shadedrelief.jpg from the basemap-data package: Tom Patterson's
Physical Map of the World, public domain (https://www.shadedrelief.com/world/use.html).

Outputs: static/plates/*.webp, plus wytham_wood.json, clearing.json and reliefs.json in src/lib/data: the
figures and map positions the page needs. The same machine paints the same bytes every time. --check also accepts a
picture that differs by less than one level in 255 on average, because WebP encoders vary between versions.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import subprocess
import sys
from importlib import resources
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))  # python3 -I leaves a script's own folder off the path

import cv2  # noqa: E402
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

import balance  # noqa: E402
import clearing  # noqa: E402
import europe  # noqa: E402
import opening  # noqa: E402
import radar  # noqa: E402
import relief  # noqa: E402
import rings  # noqa: E402
import rope  # noqa: E402
import wood  # noqa: E402

ROOT = HERE.parents[1]
PLATES = ROOT / "static" / "plates"
DATA = ROOT / "src" / "lib" / "data"
RELIEF_SHA256 = "e52e46e82d14f7d321a287c9c323603cbe0fe9c25861e191eadfcad4129a39d0"
EARTH_KM = 6371
FEW = 10  # "the ten biggest trees"
STUMP_KM2 = 10  # each stump in the clearing stands for this much forest
MAX_MEAN_DIFFERENCE = 1.0


def fail(message: str) -> None:
    print(f"ERROR: {message}", file=sys.stderr)
    sys.exit(1)


def claim(name: str) -> float:
    sources = json.loads((DATA / "sources.json").read_text(encoding="utf-8"))
    if name not in sources:
        fail(f"{name} is not a verified claim in sources.json")
    return float(sources[name]["value"])


def from_cairo(surface) -> Image.Image:
    """Cairo keeps colour multiplied by opacity, blue first. Turn it into an ordinary RGBA picture."""
    w, h = surface.get_width(), surface.get_height()
    a = np.frombuffer(bytes(surface.get_data()), np.uint8).reshape(h, surface.get_stride() // 4, 4)[:, :w]
    alpha = a[..., 3:].astype(np.float64)
    colour = np.where(alpha > 0, a[..., 2::-1] * 255.0 / np.maximum(alpha, 1), 0)
    return Image.fromarray(np.dstack([np.clip(colour + 0.5, 0, 255), alpha]).astype(np.uint8), "RGBA")


def webp(picture: Image.Image, width: int | None = None, quality: int = 84) -> bytes:
    if width and width != picture.width:
        picture = picture.resize((width, round(picture.height * width / picture.width)), Image.LANCZOS)
    out = io.BytesIO()
    picture.save(out, "WEBP", quality=quality, method=6, alpha_quality=90)
    return out.getvalue()


def pretty(value) -> bytes:
    return (json.dumps(value, indent=2, ensure_ascii=False) + "\n").encode()


def paint_opening() -> dict[Path, bytes]:
    tree, tower = claim("menara-height"), claim("elizabeth-tower-height")
    im, tower_top, stone = opening.true_to_scale(opening.painting(), tree, tower)
    white = Image.fromarray((opening.plate(im, stone) * 255 + 0.5).astype(np.uint8))
    lit, rays = opening.sunlit(im)
    shares = {f: (claim(f"{f}-carbon-biomass-share"), claim(f"{f}-carbon-soil-share")) for f in ("tropical", "boreal")}
    marks = {
        "generated_by": "pipeline/plates/make.py opening",
        "size": list(white.size),
        "ground": opening.GROUND,
        "menara_top": opening.MENARA_TOP,
        "tower_top": tower_top,
        "rays": rays,
        "dots": opening.dots(im, shares),
    }
    return {
        PLATES / "opening.webp": webp(white, quality=80),
        PLATES / "opening-1600.webp": webp(white, 1600, quality=78),
        PLATES / "opening-1200.webp": webp(white, 1200, quality=78),
        PLATES / "opening-wood.webp": webp(Image.fromarray(opening.wood(im), "RGBA"), 1600, quality=74),
        PLATES / "opening-sunlit.webp": webp(Image.fromarray(lit, "RGBA"), 1600, quality=74),
        DATA / "opening_marks.json": (json.dumps(marks, separators=(",", ":")) + "\n").encode(),
    }


def paint_wood() -> dict[Path, bytes]:
    trees = wood.living()
    giant_cm = claim("wytham-large-tree-diameter")
    giants = [t for t in trees if t["dbh_cm"] > giant_cm]
    total = sum(t["volume_m3"] for t in trees)
    out = {}
    for state in ("all", "giants"):
        picture = from_cairo(wood.paint(trees, giant_cm, state))
        out[PLATES / f"wood-{state}.webp"] = webp(picture)
        out[PLATES / f"wood-{state}-640.webp"] = webp(picture, 640)
    # The wood also fills the screen once, on its own, so it is painted again with finer pens.
    out[PLATES / "wood-all-2400.webp"] = webp(from_cairo(wood.paint(trees, giant_cm, "all", K=3.75)), quality=78)
    biggest = max(trees, key=lambda t: t["volume_m3"])
    x, foot, w, h = wood.on_sheet(biggest)
    out[DATA / "wytham_wood.json"] = pretty(
        {
            "generated_by": "pipeline/plates/make.py",
            "trees": len(trees),
            "giants": len(giants),
            "giants_share_of_wood": round(sum(t["volume_m3"] for t in giants) / total, 4),
            "biggest_share_of_wood": round(biggest["volume_m3"] / total, 4),
            "biggest_trunk_cm": round(biggest["dbh_cm"]),
            "few": {"biggest": FEW, "smallest": len(few_and_many(trees)[1])},
            "sheet": {"width": w, "height": h, "biggest": {"x": round(x, 1), "foot": round(foot, 1), "top": round(foot - 150, 1)}},
        }
    )
    return out


def few_and_many(trees) -> tuple[list[str], list[str]]:
    """The FEW biggest trees, and just enough of the smallest to hold as much wood between them."""
    order = sorted(trees, key=lambda t: -t["volume_m3"])
    target = sum(t["volume_m3"] for t in order[:FEW])
    many, held = [], 0.0
    for t in reversed(order):
        if held >= target:
            break
        many.append(t["tree_id"])
        held += t["volume_m3"]
    return [t["tree_id"] for t in order[:FEW]], many


def paint_rope() -> dict[Path, bytes]:
    trees = wood.living()
    giant_cm = claim("wytham-large-tree-diameter")
    few, many = few_and_many(trees)
    out = {}
    for shape, K, width in (("wide", 2.0, 2000), ("tall", 2.0, 1080)):
        layout = subprocess.run(
            ["node", str(ROOT / "pipeline" / "rope.mjs"), shape], check=True, capture_output=True, cwd=ROOT
        )
        model = json.loads(layout.stdout)
        for name, state in (("", "all"), ("-few", "few")):
            s = rope.paint(model, trees, giant_cm, K, state, few, many)
            picture = from_cairo(s).convert("RGB")
            out[PLATES / f"rope-{shape}{name}.webp"] = webp(picture, width, quality=66)
    return out


def paint_balance() -> dict[Path, bytes]:
    return {
        PLATES / "balance-beam.webp": webp(from_cairo(balance.beam()), quality=88),
        PLATES / "balance-hanger.webp": webp(from_cairo(balance.hanger()), quality=88),
        PLATES / "balance-deck.webp": webp(from_cairo(balance.deck(W=584, dep=146)), quality=86),
        PLATES / "balance-deck-low.webp": webp(from_cairo(balance.deck(W=584, dep=50)), quality=86),
        PLATES / "bus.webp": webp(from_cairo(balance.bus()), quality=90),
    }


def paint_clearing() -> dict[Path, bytes]:
    km2 = claim("tropical-primary-loss-2025") * 10_000  # million hectares to square kilometres
    picture = from_cairo(clearing.clearing(round(km2 / STUMP_KM2)))
    return {
        PLATES / "clearing.webp": webp(picture, 640),
        PLATES / "clearing-360.webp": webp(picture, 360),
        DATA / "clearing.json": pretty(
            {
                "generated_by": "pipeline/plates/make.py",
                "stumps": round(km2 / STUMP_KM2),
                "km2_per_stump": STUMP_KM2,
                "radar_prints": {"columns": radar.COLUMNS, "rows": radar.ROWS},
            }
        ),
        PLATES / "radar-prints.webp": webp(Image.fromarray(radar.sheet()), quality=66),
    }


def patterson():
    """The relief every map is painted from, checked against the fingerprint of the one we chose."""
    jpeg = (resources.files("mpl_toolkits.basemap_data") / "shadedrelief.jpg").read_bytes()
    got = hashlib.sha256(jpeg).hexdigest()
    if got != RELIEF_SHA256:
        fail(f"shadedrelief.jpg has SHA-256 {got}, expected {RELIEF_SHA256}")
    return cv2.imdecode(np.frombuffer(jpeg, np.uint8), cv2.IMREAD_COLOR)


def paint_europe() -> dict[Path, bytes]:
    marks = json.loads((DATA / "pledge_marks.json").read_text(encoding="utf-8"))
    ground = Image.fromarray(europe.ground(patterson(), marks))
    wood_face, bark = (from_cairo(s) for s in europe.log())
    return {
        PLATES / "europe.webp": webp(ground, quality=66),
        PLATES / "europe-half.webp": webp(ground, ground.width // 2, quality=68),
        PLATES / "planted.webp": webp(from_cairo(europe.saplings(europe.FRESH)), quality=84),
        PLATES / "promised.webp": webp(from_cairo(europe.saplings(europe.GHOSTS, cell=48, shadow=0.75)), quality=84),
        PLATES / "log-wood.webp": webp(wood_face, 1100, quality=70),
        PLATES / "log-wood-half.webp": webp(wood_face, 560, quality=74),
        PLATES / "log-bark.webp": webp(bark, 1100, quality=66),
        PLATES / "log-bark-half.webp": webp(bark, 560, quality=70),
    }


def paint_relief() -> dict[Path, bytes]:
    source = patterson()
    world = 1480 / (2 * relief.ee_fwd(np.array([180.0]), np.array([0.0]))[0][0])
    home, region = (1, 53), (-50, 12, 75, 84)
    views = {
        # kind, pixels per unit, width, height, where the projection's origin falls, its centre, outlines
        "world": ("ee", world, 1480, 720, 740, 360, (0, 0), "land-50m.json", None, 1.5),
        "home": ("laea", EARTH_KM * 0.78, 2930, 2150, 1170, 858, home, "land-10m.json", region, 1.25),
        "mercator": ("mercator", EARTH_KM * 0.38, 2790, 2364, 1140, 1200, home, "land-10m.json", region, 1.25),
    }
    out, places = {}, {}
    for name, (kind, scale, w, h, x, y, centre, outline, bounds, contrast) in views.items():
        a = relief.view(
            source,
            kind,
            scale,
            w,
            h,
            x,
            y,
            centre,
            outline,
            bounds=bounds,
            contrast=contrast,
            brush=name != "world",
            spread=0.62 if name == "world" else 1.0,
        )
        picture = Image.fromarray(a)
        out[PLATES / f"relief-{name}.webp"] = webp(picture, quality=64)
        out[PLATES / f"relief-{name}-half.webp"] = webp(picture, w // 2, quality=68)
        places[name] = {
            "width": w,
            "height": h,
            "scale": round(scale, 4),
            "x": x,
            "y": y,
            "centre": list(centre),
        }
    tile = io.BytesIO()
    Image.fromarray(relief.grain(), "RGBA").save(tile, "WEBP", lossless=True, method=6)
    out[PLATES / "grain.webp"] = tile.getvalue()
    out[DATA / "reliefs.json"] = pretty({"generated_by": "pipeline/plates/make.py", **places})
    return out


def paint_rings() -> dict[Path, bytes]:
    wide, phone, core, marks = rings.paint_all()
    return {
        PLATES / "rings-tray.webp": webp(wide, quality=76),
        PLATES / "rings-tray-1440.webp": webp(wide, 1440, quality=78),
        PLATES / "rings-tray-phone.webp": webp(phone, quality=78),
        PLATES / "rings-core.webp": webp(core, quality=80),
        PLATES / "rings-core-960.webp": webp(core, 960, quality=80),
        DATA / "ring_marks.json": pretty(marks),
    }


JOBS = {
    "opening": paint_opening,
    "wood": paint_wood,
    "balance": paint_balance,
    "clearing": paint_clearing,
    "relief": paint_relief,
    "europe": paint_europe,
    "rope": paint_rope,
    "rings": paint_rings,
}


def difference(a: bytes, b: bytes) -> float:
    """Mean difference between two pictures, in levels out of 255, or infinity if they aren't the same size."""
    p, q = (np.asarray(Image.open(io.BytesIO(v)).convert("RGBA"), dtype=np.float64) for v in (a, b))
    if p.shape != q.shape:
        return math.inf
    return float(np.abs(p * p[..., 3:] / 255 - q * q[..., 3:] / 255).mean())


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("jobs", nargs="*", help=f"any of: {', '.join(JOBS)} (default: all)")
    parser.add_argument("--check", action="store_true", help="compare with what is committed; write nothing")
    args = parser.parse_args()
    unknown = sorted(set(args.jobs) - set(JOBS))
    if unknown:
        fail(f"unknown job: {', '.join(unknown)}")
    PLATES.mkdir(parents=True, exist_ok=True)
    wrong = 0
    for name in args.jobs or JOBS:
        for path, data in JOBS[name]().items():
            label = path.relative_to(ROOT)
            if not args.check:
                path.write_bytes(data)
                print(f"{len(data):>9,} B  {hashlib.sha256(data).hexdigest()[:12]}  {label}")
                continue
            if not path.exists():
                verdict = "MISSING"
            elif path.read_bytes() == data:
                verdict = "identical"
            elif path.suffix == ".webp" and difference(path.read_bytes(), data) < MAX_MEAN_DIFFERENCE:
                verdict = "same picture, different encoder"
            else:
                verdict = "DIFFERENT"
            wrong += verdict.isupper()
            print(f"{verdict:<32} {label}")
    return 1 if wrong else 0


if __name__ == "__main__":
    sys.exit(main())
