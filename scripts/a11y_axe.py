"""Accessibility audit of the built site with axe-core (WCAG 2.0/2.1/2.2 A and AA, plus best practice).

Not part of `npm run verify` (it needs a browser). Run by hand before visual sign-off:

    npm run build && npm run preview          # or any static server for build/ under /heartwood/
    pip install playwright && playwright install chromium
    npm i --no-save axe-core@4
    python3 -I scripts/a11y_axe.py http://localhost:4173/heartwood/ node_modules/axe-core/axe.min.js

Optional third argument: a local cuddly-lamp checkout's assets/ folder, served in place of jsDelivr
(for sandboxes without network access to the CDN).

It audits at 1440 x 900 and 375 x 812, after scrolling to the last step of Acts II and III so the
open-plate controls exist. Grain: one line per violation per viewport. Exits 1 if any violation.
"""
import asyncio
import os
import sys

from playwright.async_api import async_playwright

TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]
VIEWPORTS = [(1440, 900, "desktop"), (375, 812, "mobile")]


async def audit(url: str, axe_js: str, house_dir: str | None) -> int:
    failures = 0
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
            for sel in (".act2 [data-step]", ".act3 [data-step]"):
                cards = await page.query_selector_all(sel)
                if cards:
                    top = await cards[-1].evaluate("e => e.getBoundingClientRect().top + scrollY")
                    await page.evaluate(f"scrollTo(0, {top} - innerHeight * 0.45)")
                    await page.wait_for_timeout(1500)
            await page.add_script_tag(content=axe_js)
            res = await page.evaluate(
                "tags => axe.run(document, {runOnly: {type: 'tag', values: tags}})", TAGS
            )
            for v in sorted(res["violations"], key=lambda v: v["id"]):
                failures += 1
                targets = "; ".join(" ".join(n["target"]) for n in v["nodes"][:3])
                print(f"{name}\t{v['impact']}\t{v['id']}\t{len(v['nodes'])} nodes\t{targets}")
            print(f"{name}\tviolations\t{len(res['violations'])}\tpasses\t{len(res['passes'])}")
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
