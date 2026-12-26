"""Accessibility audit of the built site with axe-core (WCAG 2.0/2.1/2.2 A and AA, plus best practice).

Not part of `npm run verify` (it needs a browser). Run by hand before visual sign-off:

    npm run build && npm run preview          # or any static server for build/ under /heartwood/
    pip install playwright && playwright install chromium
    npm i --no-save axe-core@4
    python3 -I scripts/a11y_axe.py http://localhost:4173/heartwood/ node_modules/axe-core/axe.min.js

Optional third argument: a local cuddly-lamp checkout's assets/ folder, served in place of jsDelivr
(for sandboxes without network access to the CDN).

It audits at 1440 x 900 and 375 x 812, once at each moment of each pinned plate ([data-track], see
scripts/browser.mjs) and once with reduced motion, since a plate shows different things at each. A page
with no pinned plates is scrolled through and audited once. On the sketchbook (a url ending in /lab/) it goes
down the page first, because each sketch is only fetched when the reader comes near, and does both.
Grain: one line per distinct violation per viewport, with where it was first seen. Exits 1 if any.
"""
import asyncio
import os
import sys
from urllib.parse import urlparse

from playwright.async_api import async_playwright

TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]
VIEWPORTS = [(1440, 900, "desktop"), (375, 812, "mobile")]
STOPS = """() => [...document.querySelectorAll('[data-track]')].flatMap((t) =>
  [...t.querySelectorAll('[data-caption]')].map((_, i) => [t.dataset.track, i]))"""
WALK = """async () => { for (let y = 0; y < document.body.scrollHeight; y += innerHeight * 0.8) {
  scrollTo(0, y); await new Promise((r) => setTimeout(r, 300)); } }"""
GO = """([track, i]) => { const t = document.querySelector(`[data-track="${track}"]`);
  const n = t.querySelectorAll('[data-caption]').length;
  const span = t.offsetHeight - t.querySelector('[data-held]').offsetHeight;
  scrollTo({ top: t.getBoundingClientRect().top + scrollY + ((i + 0.5) / n) * span, behavior: 'instant' }); }"""


async def audit(url: str, axe_js: str, house_dir: str | None) -> int:
    failures = 0
    sketchbook = urlparse(url).path.rstrip("/").endswith("/lab")
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
        for w, h, name in VIEWPORTS:
            page = await browser.new_page(viewport={"width": w, "height": h})
            if house_dir:
                async def serve_house(route):
                    f = route.request.url.rsplit("/", 1)[1]
                    ctype = "text/css" if f.endswith(".css") else "application/javascript"
                    await route.fulfill(path=f"{house_dir.rstrip('/')}/{f}", content_type=ctype)

                await page.route("**/cdn.jsdelivr.net/**", serve_house)
            await page.goto(url, wait_until="load")
            await page.wait_for_timeout(1500)
            await page.add_script_tag(content=axe_js)
            stops = [] if sketchbook else await page.evaluate(STOPS)
            if not stops:
                await page.evaluate(WALK)
                await page.wait_for_timeout(3000)
                stops = await page.evaluate(STOPS) + [["the page", 0]]
            seen: dict[tuple[str, str], str] = {}
            passes = 0
            for plate, moment in stops + [["reduced motion", 0]]:
                if plate == "reduced motion":
                    await page.emulate_media(reduced_motion="reduce")
                    await page.reload(wait_until="load")
                    await page.wait_for_timeout(1500)
                    if sketchbook:
                        await page.evaluate(WALK)
                    await page.add_script_tag(content=axe_js)
                elif plate != "the page":
                    await page.evaluate(GO, [plate, moment])
                    await page.wait_for_timeout(3000)
                res = await page.evaluate(
                    "tags => axe.run(document, {runOnly: {type: 'tag', values: tags}})", TAGS
                )
                passes = max(passes, len(res["passes"]))
                for v in res["violations"]:
                    for n in v["nodes"]:
                        seen.setdefault((f"{v['impact']}\t{v['id']}", " ".join(n["target"])), f"{plate} {moment + 1}")
            for (rule, target), where in sorted(seen.items()):
                failures += 1
                print(f"{name}\t{rule}\t{target}\tat {where}")
            print(f"{name}\t{len(stops) + 1} stops\tviolations\t{len(seen)}\trules passed\t{passes}")
            await page.close()
        await browser.close()
    return 1 if failures else 0


def main() -> int:
    if len(sys.argv) < 3:
        print(__doc__, file=sys.stderr)
        return 2
    url, axe_path = sys.argv[1], sys.argv[2]
    house = sys.argv[3] if len(sys.argv) > 3 else None
    with open(axe_path, encoding="utf-8") as fh:
        axe_js = fh.read()
    return asyncio.run(audit(url, axe_js, house))


if __name__ == "__main__":
    sys.exit(main())
