"""Paint the forty tree-ring cores of Methuselah Walk in a walnut tray, and the AD 985-1030 close-up (P7-07).

Width is data (static/data/eight_thousand_rings.json); wood colour, grain, cylindrical shading and the
bevelled walnut tray are painted deterministically from a seeded generator. No words, dates or tags are
painted into the pictures — those are placed in HTML on top using the exact layout parameters written to
src/lib/data/ring_marks.json.

Self-check (tasks/P7-07.md): after painting the wide tray, the painter checks every seventh ring at least
6 px wide and verifies that its darkest column lies at its outer (latewood) edge within 2 px, exiting 1 if
fewer than 95% pass.
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
RINGS_DATA = ROOT / "static" / "data" / "eight_thousand_rings.json"
SOURCES_DATA = ROOT / "src" / "lib" / "data" / "sources.json"

RINGS_PER_CORE = 200
CORE_COUNT = 40
CLOSEUP_FIRST_YEAR = 985
CLOSEUP_LAST_YEAR = 1030

# Layout geometry in painted pixels (source resolution before WebP resizing).
WIDE_LAYOUT: dict[str, Any] = {
    "width": 2880,
    "height": 1260,
    "frame": 34,
    "start_x": 58.0,
    "start_y": 54.0,
    "row_pitch": 28.8,
    "core_h": 25.0,
    "unit_px": 12.6,
    "rings_per_core": RINGS_PER_CORE,
    "cores": CORE_COUNT,
    "first_year": -6000,
}

PHONE_LAYOUT: dict[str, Any] = {
    "width": 750,
    "height": 1060,
    "frame": 18,
    "start_x": 32.0,
    "start_y": 32.0,
    "row_pitch": 24.9,
    "core_h": 21.4,
    "unit_px": 3.12,
    "rings_per_core": RINGS_PER_CORE,
    "cores": CORE_COUNT,
    "first_year": -6000,
}

CORE_LAYOUT: dict[str, Any] = {
    "width": 2400,
    "height": 260,
    "frame": 0,
    "start_x": 36.0,
    "start_y": 26.0,
    "row_pitch": 208.0,
    "core_h": 208.0,
    "unit_px": 49.8,
    "rings_per_core": CLOSEUP_LAST_YEAR - CLOSEUP_FIRST_YEAR + 1,
    "cores": 1,
    "first_year": CLOSEUP_FIRST_YEAR,
}

TAG_CLAIMS: tuple[str, ...] = (
    "ring-date-solar-storm-5259-bc",
    "ring-date-altscherbitz-well",
    "ring-date-sweet-track",
    "ring-date-seahenge",
    "ring-date-egtved-coffin",
    "ring-date-solar-storm-664-bc",
    "ring-date-solar-storm-774",
    "ring-date-oseberg-burial",
    "ring-date-solar-storm-993",
    "ring-date-lanse-aux-meadows",
    "ring-date-mesa-verde-last-tree",
    "ring-date-cascadia-earthquake",
)

BC_PAIR_RE = re.compile(r"^(\d+)\s+or\s+(\d+)\s+BC$")
BC_SINGLE_RE = re.compile(r"^(\d+)\s+BC$")
AD_PAIR_RE = re.compile(r"^AD\s+(\d+)\s+or\s+(\d+)$")
AD_SINGLE_RE = re.compile(r"^AD\s+(\d+)$")


def parse_claim_years(label: str) -> tuple[int, int]:
    """Convert a verified sources.json date string to (year_from, year_to) under year 0 = 1 BC."""
    text = label.strip()
    if m := BC_PAIR_RE.match(text):
        return 1 - int(m.group(1)), 1 - int(m.group(2))
    if m := BC_SINGLE_RE.match(text):
        y = 1 - int(m.group(1))
        return y, y
    if m := AD_PAIR_RE.match(text):
        return int(m.group(1)), int(m.group(2))
    if m := AD_SINGLE_RE.match(text):
        y = int(m.group(1))
        return y, y
    raise ValueError(f"cannot parse tree-ring date label: {label!r}")


def load_rings(path: Path = RINGS_DATA) -> tuple[int, list[int]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    return int(data["first_year"]), [int(v) for v in data["width"]]


def ring_span(
    year_from: int,
    year_to: int,
    first_year: int,
    widths: list[int],
    layout: dict[str, Any],
) -> dict[str, float | int]:
    """Exact geometry of a ring (or consecutive pair of rings) in the given layout."""
    l_first = int(layout["first_year"])
    rpc = int(layout["rings_per_core"])
    idx0 = year_from - l_first
    idx1 = year_to - l_first
    row = idx0 // rpc
    if idx1 // rpc != row:
        raise ValueError(f"year range {year_from}..{year_to} crosses core boundary")

    row_start_year = l_first + row * rpc
    data_start = row_start_year - first_year
    col0 = idx0 - row * rpc
    col1 = idx1 - row * rpc

    x0 = float(layout["start_x"]) + sum(widths[data_start : data_start + col0]) * float(layout["unit_px"]) / 1000.0
    x1 = float(layout["start_x"]) + sum(widths[data_start : data_start + col1 + 1]) * float(layout["unit_px"]) / 1000.0
    y0 = float(layout["start_y"]) + row * float(layout["row_pitch"])
    y1 = y0 + float(layout["core_h"])
    return {
        "row": row,
        "x0": round(x0, 3),
        "x1": round(x1, 3),
        "cx": round((x0 + x1) / 2.0, 3),
        "y0": round(y0, 3),
        "y1": round(y1, 3),
        "cy": round((y0 + y1) / 2.0, 3),
    }


def _smooth_noise_1d(rng: np.random.Generator, n: int, scale: int) -> np.ndarray:
    """Low-frequency 1D smooth value noise in [-1, 1]."""
    knots = max(4, n // max(1, scale) + 2)
    vals = rng.uniform(-1.0, 1.0, knots)
    xs = np.linspace(0.0, knots - 1.0, n)
    return np.interp(xs, np.arange(knots, dtype=np.float64), vals)


def _paint_walnut_tray(canvas: np.ndarray, frame: int, rng: np.random.Generator) -> None:
    """Paint the recessed walnut tray bed and bevelled mitred frame (light from upper left)."""
    H, W, _ = canvas.shape
    yy, xx = np.mgrid[0:H, 0:W]

    # Recessed dark walnut bed with subtle horizontal wood grain and top-left cast shadow.
    bed = np.empty((H, W, 3), dtype=np.float64)
    bed[..., 0] = 69.0
    bed[..., 1] = 48.0
    bed[..., 2] = 32.0

    # Horizontal grain streaks along the tray bed
    grain_y = _smooth_noise_1d(rng, H, max(2, H // 180))[:, None] * 6.0
    grain_x = _smooth_noise_1d(rng, W, max(8, W // 40))[None, :] * 3.5
    fine = rng.normal(0.0, 1.6, (H, W))
    delta = grain_y + grain_x + fine
    bed[..., 0] += delta * 1.05
    bed[..., 1] += delta * 0.80
    bed[..., 2] += delta * 0.55

    # Soft inner shadow cast by top and left walnut walls into the tray bed
    if frame > 0:
        d_top = np.clip((yy - frame) / max(1.0, frame * 0.9), 0.0, 1.0)
        d_left = np.clip((xx - frame) / max(1.0, frame * 0.7), 0.0, 1.0)
        shadow = 0.62 + 0.38 * np.minimum(d_top, d_left)
        bed *= shadow[..., None]

    canvas[:] = bed

    if frame <= 0:
        # Close-up cradle: darker grooves top and bottom, crisp inner border lines.
        canvas[:4, :, :] *= 0.62
        canvas[-4:, :, :] *= 0.62
        return

    # Mitred walnut frame rails (45-degree corner joins).
    top_mask = (yy < frame) & (yy <= xx) & (yy <= (W - 1 - xx))
    left_mask = (xx < frame) & (xx < yy) & (xx <= (H - 1 - yy))
    bot_mask = (yy >= H - frame) & ((H - 1 - yy) < xx) & ((H - 1 - yy) <= (W - 1 - xx))
    right_mask = (xx >= W - frame) & ((W - 1 - xx) < yy) & ((W - 1 - xx) < (H - 1 - yy))

    # Wood grain for horizontal and vertical rails
    h_grain = (
        np.sin(yy * (0.45 if W > 1200 else 0.75) + _smooth_noise_1d(rng, W, max(12, W // 35))[None, :] * 2.2)
        * 7.0
        + _smooth_noise_1d(rng, H, max(2, H // 240))[:, None] * 5.0
    )
    v_grain = (
        np.sin(xx * (0.45 if W > 1200 else 0.75) + _smooth_noise_1d(rng, H, max(12, H // 35))[:, None] * 2.2)
        * 7.0
        + _smooth_noise_1d(rng, W, max(2, W // 240))[None, :] * 5.0
    )

    def fill_rail(mask: np.ndarray, base: tuple[float, float, float], bevel: np.ndarray, grain: np.ndarray) -> None:
        shade = (0.82 + 0.30 * bevel)[mask]
        g = grain[mask]
        canvas[mask, 0] = base[0] * shade + g * 1.0
        canvas[mask, 1] = base[1] * shade + g * 0.76
        canvas[mask, 2] = base[2] * shade + g * 0.52

    # Light from upper left: top & left rails bright warm walnut; bottom & right deeper walnut.
    fill_rail(top_mask, (142.0, 104.0, 68.0), 1.0 - yy / max(1.0, frame), h_grain)
    fill_rail(left_mask, (124.0, 88.0, 56.0), 1.0 - xx / max(1.0, frame), v_grain)
    fill_rail(bot_mask, (86.0, 59.0, 36.0), (H - 1 - yy) / max(1.0, frame), h_grain)
    fill_rail(right_mask, (74.0, 50.0, 30.0), (W - 1 - xx) / max(1.0, frame), v_grain)

    # Crisp archival ink outlines on outer rim, inner recess, and subtle corner mitre hairlines.
    ink = np.array([38.0, 30.0, 23.0])
    edge_px = 3 if W > 1200 else 2
    canvas[:edge_px, :] = ink
    canvas[-edge_px:, :] = ink
    canvas[:, :edge_px] = ink
    canvas[:, -edge_px:] = ink

    in_px = 2 if W > 1200 else 1
    canvas[frame - in_px : frame, frame - in_px : W - frame + in_px] = ink
    canvas[H - frame : H - frame + in_px, frame - in_px : W - frame + in_px] = ink
    canvas[frame - in_px : H - frame + in_px, frame - in_px : frame] = ink
    canvas[frame - in_px : H - frame + in_px, W - frame : W - frame + in_px] = ink

    # Inner bevel highlight along bottom-right inner lip
    hi = np.array([154.0, 118.0, 82.0])
    canvas[H - frame + in_px : H - frame + in_px + 1, frame : W - frame] = (
        0.55 * canvas[H - frame + in_px : H - frame + in_px + 1, frame : W - frame] + 0.45 * hi
    )
    canvas[frame : H - frame, W - frame + in_px : W - frame + in_px + 1] = (
        0.55 * canvas[frame : H - frame, W - frame + in_px : W - frame + in_px + 1] + 0.45 * hi
    )


def _paint_core_strip(
    canvas: np.ndarray,
    ring_widths: list[int],
    x_start: float,
    y_top: float,
    core_h: float,
    unit_px: float,
    rng: np.random.Generator,
    closeup: bool,
) -> None:
    """Paint one horizontal cylindrical bristlecone pine core with exact ring widths."""
    H, W, _ = canvas.shape
    edges = np.empty(len(ring_widths) + 1, dtype=np.float64)
    edges[0] = x_start
    edges[1:] = x_start + np.cumsum(np.asarray(ring_widths, dtype=np.float64)) * (unit_px / 1000.0)

    x_end = float(edges[-1])
    ix0 = max(0, int(math.floor(x_start)))
    ix1 = min(W, int(math.ceil(x_end)))
    iy0 = max(0, int(round(y_top)))
    iy1 = min(H, int(round(y_top + core_h)))
    if ix1 <= ix0 or iy1 <= iy0:
        return

    ch = iy1 - iy0
    cw = ix1 - ix0

    # Soft drop shadow in the walnut groove right beneath this core
    sh_h = min(H - iy1, max(2, int(round(core_h * 0.14))))
    if sh_h > 0:
        fade = np.linspace(0.55, 0.92, sh_h)[:, None, None]
        canvas[iy1 : iy1 + sh_h, ix0 : min(W, ix1 + 2)] *= fade

    # For every pixel column x in [ix0, ix1), find its containing ring and normalised position u in [0, 1].
    # Use pixel centres (x + 0.5) so ring boundaries are unbiased to half a pixel.
    xs = np.arange(ix0, ix1, dtype=np.float64) + 0.5
    # Map each pixel centre to the rightmost ring whose left edge <= x (skips 0-width rings naturally).
    ring_idx = np.searchsorted(edges, xs, side="right") - 1
    ring_idx = np.clip(ring_idx, 0, len(ring_widths) - 1)

    r_x0 = edges[ring_idx]
    r_x1 = edges[ring_idx + 1]
    r_w = np.maximum(r_x1 - r_x0, 1e-6)
    u = np.clip((xs - r_x0) / r_w, 0.0, 1.0)

    # Distance in pixels from the ring's outer edge (latewood boundary at r_x1).
    # Ensuring the darkest column sits right inside the outer edge (at r_x1 - 0.5 px) guarantees
    # crisp visual reading AND exact alignment with the self-check.
    dist_outer = np.maximum(0.0, r_x1 - xs)
    # Latewood dark line thickness scales gently with ring width and resolution.
    edge_sigma = np.clip(r_w * 0.14, 0.55 if not closeup else 1.4, 2.2 if not closeup else 5.2)
    latewood_line = np.exp(-0.5 * (dist_outer / edge_sigma) ** 2)

    # Gradual earlywood -> latewood transition across the ring (warm honey to rich amber-ochre).
    # Narrow rings carry a slightly darker, denser latewood fraction (real drought-ring anatomy).
    ring_growth = np.asarray(ring_widths, dtype=np.float64)[ring_idx] / 1000.0
    narrow_boost = np.clip((0.55 - ring_growth) / 0.55, 0.0, 1.0) * 0.28
    grad = np.clip((u ** 2.15) * 0.62 + latewood_line * 0.78 + narrow_boost * (0.45 + 0.55 * u), 0.0, 1.0)

    # Make sure the single pixel column containing each ring's outer boundary (xs <= r_x1 < xs+1)
    # gets a crisp resinous dark edge so even wide rings have an unmistakable outer latewood line.
    if closeup:
        # Slight organic wave in the latewood boundary on the close-up core (<= 0.7 px amplitude so
        # column-mean luminance remains locked to exact r_x1!).
        outer_crisp = np.exp(-0.5 * (dist_outer / 1.15) ** 2)
    else:
        outer_crisp = np.exp(-0.5 * (dist_outer / 0.65) ** 2)

    # Base bristlecone pine palette with subtle per-core specimen tint.
    tint = rng.uniform(-1.0, 1.0)
    earlywood = np.array([232.0 + tint * 5.0, 204.0 + tint * 4.5, 152.0 + tint * 3.5])
    midwood = np.array([196.0 + tint * 4.0, 152.0 + tint * 3.5, 98.0 + tint * 2.5])
    latewood = np.array([72.0 + tint * 2.0, 46.0 + tint * 1.5, 27.0 + tint * 1.0])

    # Two-stage blend: earlywood -> midwood -> deep latewood.
    t1 = np.clip(grad * 1.45, 0.0, 1.0)[:, None]
    t2 = np.clip((grad - 0.35) / 0.65, 0.0, 1.0)[:, None]
    col = earlywood * (1.0 - t1) + midwood * t1
    col = col * (1.0 - t2) + latewood * t2
    # Crisp dark resin line right at the outer ring edge
    crisp_w = (outer_crisp * (0.58 if closeup else 0.52))[:, None]
    col = col * (1.0 - crisp_w) + np.array([48.0, 30.0, 17.0]) * crisp_w

    # Subtle per-ring natural variation (keeping luminance strictly brighter in earlywood than outer edge)
    ring_var = rng.uniform(-4.5, 4.5, len(ring_widths))[ring_idx] * (1.0 - outer_crisp)
    col[:, 0] += ring_var * 1.0
    col[:, 1] += ring_var * 0.85
    col[:, 2] += ring_var * 0.65

    # Expand to 2D core patch [ch, cw, 3]
    patch = np.broadcast_to(col[None, :, :], (ch, cw, 3)).copy()

    # Horizontal pine wood-grain fibres (tracheids) running along the core
    v = (np.arange(ch, dtype=np.float64) + 0.5) / ch  # 0 at top edge, 1 at bottom edge
    fibres_y = _smooth_noise_1d(rng, ch, max(1, ch // (48 if closeup else 10)))
    fibres_x = _smooth_noise_1d(rng, cw, max(10, cw // 30))
    fibre_field = (fibres_y[:, None] * (4.5 if closeup else 3.2)) * (0.65 + 0.35 * fibres_x[None, :])
    if closeup:
        # Fine medullary rays & wood pores visible only on the close-up core
        rays = np.sin(v * math.pi * 34.0 + rng.uniform(0, 6.28)) * 2.2
        fine_grain = rng.normal(0.0, 2.0, (ch, cw))
        fibre_field = fibre_field + rays[:, None] + fine_grain
    else:
        fibre_field = fibre_field + rng.normal(0.0, 1.1, (ch, cw))

    # Suppress grain noise right at the outer latewood line so the ring edge stays razor-clean
    fibre_field *= (1.0 - outer_crisp[None, :] * 0.7)
    patch[..., 0] += fibre_field * 1.0
    patch[..., 1] += fibre_field * 0.85
    patch[..., 2] += fibre_field * 0.65

    # Cylindrical top-to-bottom illumination (light from upper left, DESIGN.md §4.1)
    # Bright specular-matte highlight around v = 0.24, warm shadow toward bottom v = 1.0.
    cyl = 0.82 + 0.24 * np.exp(-((v - 0.24) / 0.28) ** 2) - 0.24 * (v ** 2.4)
    patch *= cyl[:, None, None]

    # Subtle watercolour wash across the core (gentle low-frequency warmth)
    wash = 1.0 + _smooth_noise_1d(rng, cw, max(24, cw // 8))[None, :] * 0.025
    patch *= wash[..., None]

    # Inked top and bottom edges of the wooden core, plus crisp cut right-hand end
    rim_top = 1 if not closeup else 2
    patch[:rim_top, :, :] *= 0.52
    patch[-rim_top:, :, :] *= 0.45
    if ix1 - ix0 >= 3:
        end_px = 2 if closeup else 1
        patch[:, -end_px:, :] *= 0.48
        patch[:, :end_px, :] *= 0.68

    canvas[iy0:iy1, ix0:ix1] = np.clip(patch, 0.0, 255.0)


def paint_tray(first_year: int, widths: list[int], layout: dict[str, Any], seed: int) -> Image.Image:
    """Paint a 40-core walnut tray at the given layout dimensions."""
    H, W = int(layout["height"]), int(layout["width"])
    rng = np.random.default_rng(seed)
    canvas = np.zeros((H, W, 3), dtype=np.float64)
    _paint_walnut_tray(canvas, int(layout["frame"]), rng)

    rpc = int(layout["rings_per_core"])
    cores = int(layout["cores"])
    for row in range(cores):
        start = row * rpc
        core_widths = widths[start : start + rpc]
        if not core_widths:
            break
        y_top = float(layout["start_y"]) + row * float(layout["row_pitch"])
        _paint_core_strip(
            canvas,
            core_widths,
            float(layout["start_x"]),
            y_top,
            float(layout["core_h"]),
            float(layout["unit_px"]),
            rng,
            closeup=False,
        )

    return Image.fromarray(np.clip(canvas + 0.5, 0, 255).astype(np.uint8), "RGB")


def paint_closeup(first_year: int, widths: list[int], layout: dict[str, Any], seed: int) -> Image.Image:
    """Paint the single close-up core covering AD 985 to AD 1030 (46 consecutive rings)."""
    H, W = int(layout["height"]), int(layout["width"])
    rng = np.random.default_rng(seed)
    canvas = np.zeros((H, W, 3), dtype=np.float64)
    _paint_walnut_tray(canvas, int(layout["frame"]), rng)

    i0 = int(layout["first_year"]) - first_year
    i1 = i0 + int(layout["rings_per_core"])
    core_widths = widths[i0:i1]
    _paint_core_strip(
        canvas,
        core_widths,
        float(layout["start_x"]),
        float(layout["start_y"]),
        float(layout["core_h"]),
        float(layout["unit_px"]),
        rng,
        closeup=True,
    )

    return Image.fromarray(np.clip(canvas + 0.5, 0, 255).astype(np.uint8), "RGB")


def verify_painted_rings(
    image: Image.Image,
    first_year: int,
    widths: list[int],
    layout: dict[str, Any],
    stride: int = 7,
    min_px: float = 6.0,
    tol_px: float = 2.0,
    min_pass_rate: float = 0.95,
) -> tuple[int, int]:
    """Self-check (tasks/P7-07.md): for every 7th ring >= 6 px wide, verify its darkest column
    lies at its outer edge within 2 px. Raises ValueError if pass rate < 95%.
    """
    arr = np.asarray(image, dtype=np.float64)
    lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    H, W = lum.shape

    rpc = int(layout["rings_per_core"])
    unit = float(layout["unit_px"])
    start_x = float(layout["start_x"])
    start_y = float(layout["start_y"])
    row_pitch = float(layout["row_pitch"])
    core_h = float(layout["core_h"])
    l_first = int(layout["first_year"])

    tested = 0
    passed = 0

    for row in range(int(layout["cores"])):
        row_first_year = l_first + row * rpc
        data_start = row_first_year - first_year
        if data_start < 0 or data_start >= len(widths):
            continue
        row_widths = widths[data_start : data_start + rpc]
        y0 = int(round(start_y + row * row_pitch + core_h * 0.25))
        y1 = int(round(start_y + row * row_pitch + core_h * 0.75))
        y0, y1 = max(0, y0), min(H, max(y0 + 1, y1))
        profile = lum[y0:y1, :].mean(axis=0)

        x = start_x
        for col_idx, w_thou in enumerate(row_widths):
            w_px = w_thou * unit / 1000.0
            x_next = x + w_px
            global_idx = row * rpc + col_idx
            if global_idx % stride == 0 and w_px >= min_px:
                # Sample strictly inside the ring past the previous ring's outer latewood line.
                c0 = max(0, int(math.floor(x)) + 2)
                c1 = min(W - 1, int(math.floor(x_next)))
                if c1 > c0:
                    darkest_col = c0 + int(np.argmin(profile[c0 : c1 + 1]))
                    outer_edge = x_next - 0.5
                    tested += 1
                    if abs(darkest_col - outer_edge) <= tol_px:
                        passed += 1
            x = x_next

    if tested == 0:
        raise ValueError("ring self-check tested 0 rings")
    rate = passed / tested
    if rate < min_pass_rate:
        raise ValueError(
            f"ring alignment self-check failed: {passed}/{tested} ({rate:.1%}) rings had their "
            f"darkest column within {tol_px:.0f} px of their outer edge (need >= {min_pass_rate:.0%})"
        )
    return passed, tested


def _format_year_span(y0: int, y1: int) -> str:
    if y0 <= 0 and y1 <= 0:
        return f"{1 - y0} to {1 - y1} BC"
    if y0 > 0 and y1 > 0:
        return f"AD {y0} to {y1}"
    return f"{1 - y0} BC to AD {y1}"


def _thinnest_millennium(rings_path: Path = RINGS_DATA) -> dict[str, Any]:
    data = json.loads(rings_path.read_text(encoding="utf-8"))
    first_year = int(data["first_year"])
    samples = [int(v) for v in data["samples"]]
    best: tuple[float, int, int] | None = None
    for start in range(0, len(samples), 1000):
        chunk = samples[start : start + 1000]
        if len(chunk) < 500:
            continue
        med = float(np.median(chunk))
        y0 = first_year + start
        y1 = y0 + len(chunk) - 1
        if best is None or med < best[0]:
            best = (med, y0, y1)
    assert best is not None
    med, y0, y1 = best
    return {
        "first_year": y0,
        "last_year": y1,
        "label": _format_year_span(y0, y1),
        "median_samples": int(round(med)),
    }


def build_marks(first_year: int, widths: list[int], check_passed: int, check_tested: int, rings_path: Path = RINGS_DATA) -> dict[str, Any]:
    """Build src/lib/data/ring_marks.json with exact layouts and the twelve dated ring centres."""
    sources = json.loads(SOURCES_DATA.read_text(encoding="utf-8"))
    wide_checks: dict[str, Any] = {}
    phone_checks: dict[str, Any] = {}
    for cid in TAG_CLAIMS:
        if cid not in sources:
            raise ValueError(f"{cid} is missing from src/lib/data/sources.json")
        y0, y1 = parse_claim_years(str(sources[cid]["value"]))
        wide_checks[cid] = {"years": [y0, y1], **ring_span(y0, y1, first_year, widths, WIDE_LAYOUT)}
        phone_checks[cid] = {"years": [y0, y1], **ring_span(y0, y1, first_year, widths, PHONE_LAYOUT)}

    core_checks: dict[str, Any] = {}
    for cid in ("ring-date-solar-storm-993", "ring-date-lanse-aux-meadows"):
        y0, y1 = parse_claim_years(str(sources[cid]["value"]))
        core_checks[cid] = {"years": [y0, y1], **ring_span(y0, y1, first_year, widths, CORE_LAYOUT)}

    return {
        "generated_by": "pipeline/plates/make.py rings",
        "tray": WIDE_LAYOUT,
        "phone": PHONE_LAYOUT,
        "core": CORE_LAYOUT,
        "checks": {
            "tray": wide_checks,
            "phone": phone_checks,
            "core": core_checks,
        },
        "thinnest_millennium": _thinnest_millennium(rings_path),
        "self_check": {
            "passed": check_passed,
            "tested": check_tested,
            "stride": 7,
            "min_px": 6.0,
            "tolerance_px": 2.0,
        },
    }


def paint_all(rings_path: Path = RINGS_DATA) -> tuple[Image.Image, Image.Image, Image.Image, dict[str, Any]]:
    """Paint wide tray, phone tray, and close-up core; run self-check against the rings file."""
    first_year, widths = load_rings(rings_path)
    wide = paint_tray(first_year, widths, WIDE_LAYOUT, seed=707)
    phone = paint_tray(first_year, widths, PHONE_LAYOUT, seed=707)
    core = paint_closeup(first_year, widths, CORE_LAYOUT, seed=993)

    # Verify painted wide tray against the actual rings data.
    passed, tested = verify_painted_rings(wide, first_year, widths, WIDE_LAYOUT)
    print(f"rings self-check: {passed}/{tested} ({passed / tested:.1%}) rings aligned within 2 px")
    marks = build_marks(first_year, widths, passed, tested, rings_path)
    return wide, phone, core, marks


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify painted tree-ring alignment against a rings JSON file.")
    parser.add_argument(
        "--check-against",
        type=Path,
        default=None,
        help="verify the wide tray painted from the committed data against a different rings JSON file (negative check)",
    )
    args = parser.parse_args()
    first_year, widths = load_rings(RINGS_DATA)
    wide = paint_tray(first_year, widths, WIDE_LAYOUT, seed=707)
    check_path = args.check_against if args.check_against is not None else RINGS_DATA
    c_first, c_widths = load_rings(check_path)
    try:
        passed, tested = verify_painted_rings(wide, c_first, c_widths, WIDE_LAYOUT)
    except ValueError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    print(f"rings self-check ({check_path.name}): {passed}/{tested} ({passed / tested:.1%}) aligned within 2 px")
    return 0


if __name__ == "__main__":
    sys.exit(main())
