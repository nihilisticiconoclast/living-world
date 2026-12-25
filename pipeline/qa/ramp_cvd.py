"""Colour-vision deficiency (CVD) and greyscale audit for DESIGN.md §2.2 ramps.

Parses the biomass sequential ramp (7 stops), the ten-year change diverging ramp
(5 stops) and the dry-to-wet ramp (9 stops, P2-19) directly from DESIGN.md, simulates normal vision, protanopia,
deuteranopia, tritanopia (Machado et al. 2009 at severity 100 via colorspacious)
and greyscale (CIELAB L* only), computes CIELAB L* and CIEDE2000 ΔE (or |ΔL*|
in greyscale) between adjacent stops, and writes a deterministic Markdown report
to pipeline/qa/ramp_cvd_report.md.

Run from the repository root:
    python3 -I pipeline/qa/ramp_cvd.py
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from pathlib import Path

import colorspacious as cs
import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[2]
DESIGN_PATH = REPO_ROOT / "DESIGN.md"
REPORT_PATH = REPO_ROOT / "pipeline" / "qa" / "ramp_cvd_report.md"

LOW_THRESHOLD = 8.0

CONDITIONS: list[tuple[str, str, str | None]] = [
    ("normal", "Normal vision", None),
    ("protanopia", "Protanopia (severity 100)", "protanomaly"),
    ("deuteranopia", "Deuteranopia (severity 100)", "deuteranomaly"),
    ("tritanopia", "Tritanopia (severity 100)", "tritanomaly"),
    ("greyscale", "Greyscale (CIELAB L* only)", None),
]


@dataclass(frozen=True)
class RampStop:
    index: int
    hex_code: str
    label: str


@dataclass(frozen=True)
class Ramp:
    key: str
    title: str
    kind: str  # "sequential", "diverging" or "mirrored" (two arms about a middle stop)
    stops: list[RampStop]


@dataclass(frozen=True)
class LowFlag:
    ramp_title: str
    condition_label: str
    stop_a: RampStop
    stop_b: RampStop
    metric_name: str
    delta: float


def parse_ramps_from_design(design_path: Path) -> list[Ramp]:
    """Parse the three §2.2 data ramps directly from DESIGN.md."""
    text = design_path.read_text(encoding="utf-8")

    section_match = re.search(
        r"^###\s+2\.2\b.*?(?=^###\s+2\.3\b|\Z)",
        text,
        flags=re.MULTILINE | re.DOTALL,
    )
    if not section_match:
        raise ValueError("Could not locate §2.2 Data ramps section in DESIGN.md")
    section = section_match.group(0)

    # Parse Biomass density table: | 1 | `#EFE5CD` | 0–25 |
    biomass_rows = re.findall(
        r"^\|\s*(\d+)\s*\|\s*`(#[0-9A-Fa-f]{6})`\s*\|\s*([^|\n]+?)\s*\|$",
        section,
        flags=re.MULTILINE,
    )
    if len(biomass_rows) != 7:
        raise ValueError(
            f"Expected 7 biomass ramp stops in DESIGN.md §2.2, found {len(biomass_rows)}"
        )
    biomass_stops = [
        RampStop(index=int(idx), hex_code=hx.upper(), label=f"{bin_label.strip()} t/ha")
        for idx, hx, bin_label in biomass_rows
    ]

    # Parse Ten-year change line: `#8C4A1C` (severe loss) · ...
    change_block_match = re.search(
        r"\*\*Ten-year change.*?\n([^\n]+)",
        section,
        flags=re.DOTALL,
    )
    if not change_block_match:
        raise ValueError("Could not locate ten-year change ramp line in DESIGN.md §2.2")
    change_line = change_block_match.group(1)
    change_pairs = re.findall(r"`(#[0-9A-Fa-f]{6})`\s*\(([^)]+)\)", change_line)
    if len(change_pairs) != 5:
        raise ValueError(
            f"Expected 5 ten-year change ramp stops in DESIGN.md §2.2, found {len(change_pairs)}"
        )
    change_stops = [
        RampStop(index=i, hex_code=hx.upper(), label=lbl.strip())
        for i, (hx, lbl) in enumerate(change_pairs, start=1)
    ]

    # Parse Dry to wet line: `#96361B` (driest) · ...
    dry_block_match = re.search(r"\*\*Dry to wet.*?\n([^\n]+)", section, flags=re.DOTALL)
    if not dry_block_match:
        raise ValueError("Could not locate dry-to-wet ramp line in DESIGN.md §2.2")
    dry_pairs = re.findall(r"`(#[0-9A-Fa-f]{6})`\s*\(([^)]+)\)", dry_block_match.group(1))
    if len(dry_pairs) != 9:
        raise ValueError(f"Expected 9 dry-to-wet ramp stops in DESIGN.md §2.2, found {len(dry_pairs)}")
    dry_stops = [
        RampStop(index=i, hex_code=hx.upper(), label=lbl.strip())
        for i, (hx, lbl) in enumerate(dry_pairs, start=1)
    ]

    return [
        Ramp(
            key="biomass",
            title="Biomass density (sequential, 7 stops)",
            kind="sequential",
            stops=biomass_stops,
        ),
        Ramp(
            key="change",
            title="Ten-year change (diverging, 5 stops)",
            kind="diverging",
            stops=change_stops,
        ),
        Ramp(
            key="dry",
            title="Dry to wet (diverging around straw, 9 stops)",
            kind="mirrored",
            stops=dry_stops,
        ),
    ]


def hex_to_srgb1(hex_code: str) -> np.ndarray:
    """Convert '#RRGGBB' to an sRGB1 float array in [0, 1]."""
    h = hex_code.lstrip("#")
    return np.array([int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4)], dtype=float)


def srgb1_to_hex(rgb: np.ndarray) -> str:
    """Clip an sRGB1 array to [0, 1] and format as uppercase '#RRGGBB'."""
    clipped = np.clip(rgb, 0.0, 1.0)
    r, g, b = (int(math.floor(float(c) * 255.0 + 0.5)) for c in clipped)
    return f"#{r:02X}{g:02X}{b:02X}"


def simulate_stop(
    hex_code: str, condition_key: str, cvd_type: str | None
) -> tuple[str, np.ndarray]:
    """Return (simulated_hex, cielab_vector) for a stop under the given condition."""
    rgb = hex_to_srgb1(hex_code)

    if condition_key == "normal":
        sim_rgb = rgb
        lab = np.asarray(cs.cspace_convert(sim_rgb, "sRGB1", "CIELab"), dtype=float)
        return srgb1_to_hex(sim_rgb), lab

    if condition_key == "greyscale":
        lab_orig = np.asarray(cs.cspace_convert(rgb, "sRGB1", "CIELab"), dtype=float)
        lab_grey = np.array([lab_orig[0], 0.0, 0.0], dtype=float)
        grey_rgb = np.asarray(
            cs.cspace_convert(lab_grey, "CIELab", "sRGB1"), dtype=float
        )
        return srgb1_to_hex(grey_rgb), lab_grey

    if cvd_type is None:
        raise ValueError(f"Missing cvd_type for condition {condition_key}")

    cvd_space = {
        "name": "sRGB1+CVD",
        "cvd_type": cvd_type,
        "severity": 100,
    }
    sim_rgb = np.asarray(cs.cspace_convert(rgb, cvd_space, "sRGB1"), dtype=float)
    sim_rgb_clipped = np.clip(sim_rgb, 0.0, 1.0)
    lab = np.asarray(
        cs.cspace_convert(sim_rgb_clipped, "sRGB1", "CIELab"), dtype=float
    )
    return srgb1_to_hex(sim_rgb_clipped), lab


def ciede2000(
    lab1: np.ndarray,
    lab2: np.ndarray,
    k_l: float = 1.0,
    k_c: float = 1.0,
    k_h: float = 1.0,
) -> float:
    """Compute CIEDE2000 ΔE between two CIELAB colours (Sharma, Wu & Dalal, 2005)."""
    l1, a1, b1 = float(lab1[0]), float(lab1[1]), float(lab1[2])
    l2, a2, b2 = float(lab2[0]), float(lab2[1]), float(lab2[2])

    c1 = math.hypot(a1, b1)
    c2 = math.hypot(a2, b2)
    c_bar = 0.5 * (c1 + c2)
    c_bar_7 = c_bar**7
    g = 0.5 * (1.0 - math.sqrt(c_bar_7 / (c_bar_7 + 25.0**7)))

    a1_p = (1.0 + g) * a1
    a2_p = (1.0 + g) * a2
    c1_p = math.hypot(a1_p, b1)
    c2_p = math.hypot(a2_p, b2)

    def _hue_deg(a_p: float, b: float) -> float:
        if a_p == 0.0 and b == 0.0:
            return 0.0
        return math.degrees(math.atan2(b, a_p)) % 360.0

    h1_p = _hue_deg(a1_p, b1)
    h2_p = _hue_deg(a2_p, b2)

    delta_l_p = l2 - l1
    delta_c_p = c2_p - c1_p

    c_prod = c1_p * c2_p
    if c_prod == 0.0:
        delta_h_p_deg = 0.0
    else:
        dh = h2_p - h1_p
        if abs(dh) <= 180.0:
            delta_h_p_deg = dh
        elif dh > 180.0:
            delta_h_p_deg = dh - 360.0
        else:
            delta_h_p_deg = dh + 360.0

    delta_big_h_p = 2.0 * math.sqrt(c_prod) * math.sin(math.radians(delta_h_p_deg / 2.0))

    l_bar_p = 0.5 * (l1 + l2)
    c_bar_p = 0.5 * (c1_p + c2_p)

    if c_prod == 0.0:
        h_bar_p = h1_p + h2_p
    elif abs(h1_p - h2_p) <= 180.0:
        h_bar_p = 0.5 * (h1_p + h2_p)
    elif (h1_p + h2_p) < 360.0:
        h_bar_p = 0.5 * (h1_p + h2_p + 360.0)
    else:
        h_bar_p = 0.5 * (h1_p + h2_p - 360.0)

    t = (
        1.0
        - 0.17 * math.cos(math.radians(h_bar_p - 30.0))
        + 0.24 * math.cos(math.radians(2.0 * h_bar_p))
        + 0.32 * math.cos(math.radians(3.0 * h_bar_p + 6.0))
        - 0.20 * math.cos(math.radians(4.0 * h_bar_p - 63.0))
    )

    delta_theta = 30.0 * math.exp(-(((h_bar_p - 275.0) / 25.0) ** 2))
    c_bar_p_7 = c_bar_p**7
    r_c = 2.0 * math.sqrt(c_bar_p_7 / (c_bar_p_7 + 25.0**7))

    l_minus_50_sq = (l_bar_p - 50.0) ** 2
    s_l = 1.0 + (0.015 * l_minus_50_sq) / math.sqrt(20.0 + l_minus_50_sq)
    s_c = 1.0 + 0.045 * c_bar_p
    s_h = 1.0 + 0.015 * c_bar_p * t
    r_t = -math.sin(math.radians(2.0 * delta_theta)) * r_c

    term_l = delta_l_p / (k_l * s_l)
    term_c = delta_c_p / (k_c * s_c)
    term_h = delta_big_h_p / (k_h * s_h)

    return math.sqrt(
        term_l**2 + term_c**2 + term_h**2 + r_t * term_c * term_h
    )


def pair_distance(lab1: np.ndarray, lab2: np.ndarray, condition_key: str) -> float:
    """Return |ΔL*| for greyscale, or CIEDE2000 ΔE otherwise."""
    if condition_key == "greyscale":
        return abs(float(lab2[0]) - float(lab1[0]))
    return ciede2000(lab1, lab2)


def build_report(ramps: list[Ramp]) -> str:
    """Evaluate all ramps across all five conditions and format the Markdown report."""
    low_flags: list[LowFlag] = []
    monotonicity_results: list[tuple[str, bool, list[str]]] = []
    change_span_rows: list[tuple[str, str, float, float, float]] = []
    mirror_rows: list[tuple[str, str, list[float]]] = []

    ramp_sections: list[str] = []

    for ramp in ramps:
        lines: list[str] = [f"## {ramp.title}", ""]
        for cond_key, cond_label, cvd_type in CONDITIONS:
            metric_col = "ΔL* to next" if cond_key == "greyscale" else "ΔE2000 to next"
            metric_name = "ΔL*" if cond_key == "greyscale" else "ΔE2000"

            simulated = [
                simulate_stop(stop.hex_code, cond_key, cvd_type) for stop in ramp.stops
            ]
            sim_hexes = [item[0] for item in simulated]
            labs = [item[1] for item in simulated]

            lines.append(f"### {cond_label}")
            lines.append("")
            lines.append(
                f"| Stop | Label | Hex | Simulated hex | L* | {metric_col} | Flag |"
            )
            lines.append("|---:|---|---|---|---:|---:|---|")

            for i, stop in enumerate(ramp.stops):
                l_star = float(labs[i][0])
                if i < len(ramp.stops) - 1:
                    delta = pair_distance(labs[i], labs[i + 1], cond_key)
                    delta_str = f"{delta:.2f}"
                    flag = "LOW" if delta < LOW_THRESHOLD else ""
                    if flag:
                        low_flags.append(
                            LowFlag(
                                ramp_title=ramp.title,
                                condition_label=cond_label,
                                stop_a=stop,
                                stop_b=ramp.stops[i + 1],
                                metric_name=metric_name,
                                delta=delta,
                            )
                        )
                else:
                    delta_str = "—"
                    flag = ""

                lines.append(
                    f"| {stop.index} | {stop.label} | `{stop.hex_code}` "
                    f"| `{sim_hexes[i]}` | {l_star:.2f} | {delta_str} | {flag} |"
                )

            lines.append("")

            if ramp.kind == "sequential":
                l_vals = [float(lab[0]) for lab in labs]
                violations = [
                    f"stop {i + 1} ({l_vals[i]:.2f}) → stop {i + 2} ({l_vals[i + 1]:.2f})"
                    for i in range(len(l_vals) - 1)
                    if not (l_vals[i] > l_vals[i + 1])
                ]
                is_strict = len(violations) == 0
                monotonicity_results.append((cond_label, is_strict, violations))
                if is_strict:
                    lines.append(
                        f"**L* monotonicity check:** PASS — L* decreases strictly "
                        f"from {l_vals[0]:.2f} (stop 1) to {l_vals[-1]:.2f} (stop {len(l_vals)})."
                    )
                else:
                    lines.append(
                        f"**L* monotonicity check:** FAIL — non-decreasing pair(s): "
                        f"{'; '.join(violations)}."
                    )
                lines.append("")

            if ramp.kind == "diverging":
                end_to_end = pair_distance(labs[0], labs[4], cond_key)
                loss_to_mid = pair_distance(labs[0], labs[2], cond_key)
                mid_to_gain = pair_distance(labs[2], labs[4], cond_key)
                change_span_rows.append(
                    (cond_label, metric_name, end_to_end, loss_to_mid, mid_to_gain)
                )
                lines.append(
                    f"**End & midpoint separation ({metric_name}):** "
                    f"stop 1 vs stop 5 = **{end_to_end:.2f}** · "
                    f"stop 1 vs stop 3 = **{loss_to_mid:.2f}** · "
                    f"stop 3 vs stop 5 = **{mid_to_gain:.2f}**."
                )
                lines.append("")

            if ramp.kind == "mirrored":
                last = len(labs) - 1
                pairs = [(i, last - i) for i in range(len(labs) // 2)]
                gaps = [pair_distance(labs[a], labs[b], cond_key) for a, b in pairs]
                mirror_rows.append((cond_label, metric_name, gaps))
                lines.append(
                    f"**Mirrored stops ({metric_name}):** "
                    + " · ".join(f"stop {a + 1} vs stop {b + 1} = **{g:.2f}**" for (a, b), g in zip(pairs, gaps))
                    + "."
                )
                lines.append("")

        ramp_sections.append("\n".join(lines).rstrip())

    # Assemble header + summary + detailed tables
    out: list[str] = [
        "# Colour-vision deficiency audit: DESIGN.md §2.2 ramps",
        "",
        "Generated by `pipeline/qa/ramp_cvd.py` directly from `DESIGN.md` §2.2.",
        "",
        "- **CVD model:** Machado, Oliveira & Fernandes (2009) via `colorspacious` (`sRGB1+CVD`, severity 100).",
        "- **Distance metric:** CIEDE2000 (k_L = k_C = k_H = 1) for colour conditions; |ΔL*| in CIELAB for greyscale.",
        f"- **Flag threshold:** adjacent stops with distance < {LOW_THRESHOLD:.0f} are flagged `LOW`.",
        "",
        "## Summary",
        "",
        "### Flagged adjacent pairs (`LOW`)",
        "",
    ]

    if not low_flags:
        out.append("None — all adjacent pairs meet or exceed the threshold across all conditions.")
    else:
        out.append(
            f"{len(low_flags)} adjacent pair(s) fall below {LOW_THRESHOLD:.0f}:"
        )
        out.append("")
        out.append("| Ramp | Condition | Pair | Hexes | Metric | Value |")
        out.append("|---|---|---|---|---|---:|")
        for item in low_flags:
            out.append(
                f"| {item.ramp_title} | {item.condition_label} "
                f"| Stop {item.stop_a.index} → {item.stop_b.index} "
                f"| `{item.stop_a.hex_code}` → `{item.stop_b.hex_code}` "
                f"| {item.metric_name} | {item.delta:.2f} |"
            )

    out.extend(
        [
            "",
            "### Biomass ramp L* monotonicity",
            "",
            "| Condition | Strictly decreasing L* (stop 1 → stop 7) |",
            "|---|---|",
        ]
    )
    for cond_label, is_strict, violations in monotonicity_results:
        status = "PASS" if is_strict else f"FAIL ({'; '.join(violations)})"
        out.append(f"| {cond_label} | {status} |")

    out.extend(
        [
            "",
            "### Ten-year change ramp: end-to-end and end-to-middle separation",
            "",
            "| Condition | Metric | Stop 1 vs Stop 5 (severe loss vs strong gain) | Stop 1 vs Stop 3 (severe loss vs stable) | Stop 3 vs Stop 5 (stable vs strong gain) |",
            "|---|---|---:|---:|---:|",
        ]
    )
    for cond_label, metric_name, e2e, s1_s3, s3_s5 in change_span_rows:
        out.append(
            f"| {cond_label} | {metric_name} | {e2e:.2f} | {s1_s3:.2f} | {s3_s5:.2f} |"
        )

    out.extend(
        [
            "",
            "### Dry-to-wet ramp: can a dry leaf be mistaken for an equally dark wet one?",
            "",
            "| Condition | Metric | Stop 1 vs 9 | Stop 2 vs 8 | Stop 3 vs 7 | Stop 4 vs 6 |",
            "|---|---|---:|---:|---:|---:|",
        ]
    )
    for cond_label, metric_name, gaps in mirror_rows:
        out.append(f"| {cond_label} | {metric_name} | " + " | ".join(f"{g:.2f}" for g in gaps) + " |")

    out.extend(["", "---", ""])
    out.append("\n\n---\n\n".join(ramp_sections))
    out.append("")

    return "\n".join(out)


def main() -> None:
    ramps = parse_ramps_from_design(DESIGN_PATH)
    report = build_report(ramps)
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(report, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
