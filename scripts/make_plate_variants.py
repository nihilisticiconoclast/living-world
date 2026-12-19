"""P5-01: smaller copies of the opening plate for phones and laptops.

Reads static/plates/cross-section.webp (2392 x 1258, the full plate) and writes
static/plates/cross-section-1200.webp and -1600.webp (Lanczos, WebP quality 82, method 6),
which OpeningPlate.svelte offers through srcset. Grain: one file per width.

    python3 -I scripts/make_plate_variants.py

Fails loudly if the source is missing or not the expected size. Prints each output's
dimensions, bytes and SHA-256; re-running gives the same bytes with the same Pillow/libwebp.
"""
import hashlib
import sys
from pathlib import Path

from PIL import Image

SRC = Path("static/plates/cross-section.webp")
EXPECTED = (2392, 1258)
WIDTHS = (1200, 1600)


def main() -> int:
    if not SRC.exists():
        print(f"missing {SRC}", file=sys.stderr)
        return 1
    im = Image.open(SRC)
    if im.size != EXPECTED:
        print(f"{SRC} is {im.size}, expected {EXPECTED}", file=sys.stderr)
        return 1
    im = im.convert("RGB")
    for w in WIDTHS:
        h = round(EXPECTED[1] * w / EXPECTED[0])
        out = SRC.with_name(f"cross-section-{w}.webp")
        im.resize((w, h), Image.LANCZOS).save(out, "WEBP", quality=82, method=6)
        data = out.read_bytes()
        print(f"{out}\t{w}x{h}\t{len(data)} bytes\tsha256 {hashlib.sha256(data).hexdigest()}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
