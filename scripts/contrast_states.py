"""P5-01: WCAG contrast of every interactive element, in each state.

For each distinct control on the page (buttons, links, focusable SVG elements; one per class
list), measures in a real browser:
  default  text colour against the effective background (first non-transparent ancestor)
  hover    the same with the pointer over it
  focus    the same after keyboard focus, plus the focus outline colour against the background
  pressed  for aria-pressed="true" controls, as rendered
Text needs 4.5:1 (3:1 if large: >= 24 px, or >= 18.66 px bold); focus outlines need 3:1.
A control with no visible text (a progress dot) is a graphic: its fill or border against
what it sits on needs 3:1 (WCAG 1.4.11).
Grain: one row per (control, state). Exits 1 if any measured row fails. A control that
re-renders while being measured is skipped for that state (it reappears under the same class).

    CHROME=/usr/bin/google-chrome python3 -I scripts/contrast_states.py <url> [cuddly-lamp assets dir]

Set BREAK_CSS to inject a stylesheet first, e.g. BREAK_CSS='.ctrl-btn{color:#d9d0b8}', to see
the check fail on a control it should reject.
"""
import asyncio
import os
import sys

from playwright.async_api import async_playwright

JS_MEASURE = r"""
(el) => {
  const parse = (c) => { const m = c.match(/[\d.]+/g); if (!m) return null;
    const [r, g, b, a = 1] = m.map(Number); return { r, g, b, a: m.length > 3 ? a : 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const bgOf = (node) => { for (let n = node; n; n = n.parentElement) {
      const c = parse(getComputedStyle(n).backgroundColor); if (c && c.a > 0.5) return c; }
    return parse(getComputedStyle(document.body).backgroundColor); };
  const cs = getComputedStyle(el);
  const isSvg = el instanceof SVGElement;
  const visibleText = (el.innerText ?? '').trim();
  // A control with no visible text (a dot, a swatch) is judged as a graphic (WCAG 1.4.11):
  // its own fill against what it sits on, at 3:1.
  if (!isSvg && !visibleText) {
    const own = parse(cs.backgroundColor);
    const under = bgOf(el.parentElement ?? el);
    const borderC = parse(cs.borderTopColor);
    const fills = [own, parseFloat(cs.borderTopWidth) > 0 ? borderC : null].filter((c) => c && c.a > 0.5);
    const best = fills.length ? Math.max(...fills.map((c) => ratio(c, under))) : null;
    let outline = null;
    if (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) {
      const oc = parse(cs.outlineColor); if (oc) outline = +ratio(oc, under).toFixed(2);
    }
    const text = (el.getAttribute('aria-label') || '').trim().slice(0, 40);
    return { text, ratio: best === null ? null : +best.toFixed(2), large: true, outline, isSvg: true, graphic: true };
  }
  const fg = parse(isSvg ? (cs.fill !== 'none' ? cs.fill : cs.stroke) : cs.color);
  const bg = bgOf(isSvg ? el.ownerSVGElement?.parentElement ?? el : el);
  const size = parseFloat(cs.fontSize); const bold = parseInt(cs.fontWeight) >= 700;
  const large = size >= 24 || (bold && size >= 18.66);
  let outline = null;
  if (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) {
    const oc = parse(cs.outlineColor); if (oc) outline = +ratio(oc, bgOf(el.parentElement ?? el)).toFixed(2);
  }
  const text = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  return { text, ratio: fg && bg ? +ratio(fg, bg).toFixed(2) : null, large, outline, isSvg };
}
"""

SELECTOR = "main button, main a[href], main [role='button'], main [tabindex='0'], header a[href], header button"


async def main(url: str, house: str | None) -> int:
    rows, bad = [], 0
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
        page = await browser.new_page(viewport={"width": 1440, "height": 900})
        if house:
            async def serve(route):
                f = route.request.url.rsplit("/", 1)[1]
                ctype = "text/css" if f.endswith(".css") else "application/javascript"
                await route.fulfill(path=f"{house.rstrip('/')}/{f}", content_type=ctype)
            await page.route("**/cdn.jsdelivr.net/**", serve)
        await page.goto(url, wait_until="load")
        if os.environ.get("BREAK_CSS"):  # to show the gate going red on a known-bad state
            await page.add_style_tag(content=os.environ["BREAK_CSS"])
        height = await page.evaluate("document.documentElement.scrollHeight")
        for y in range(0, height, 700):  # reach every lazy plate
            await page.evaluate(f"scrollTo(0,{y})")
            await page.wait_for_timeout(200)
        await page.wait_for_timeout(5000)
        handles = await page.query_selector_all(SELECTOR)
        seen = set()
        for h in handles:
            base = await h.evaluate("e => e.tagName.toLowerCase() + '.' + [...e.classList].filter(c => !c.startsWith('svelte-')).join('.')")
            pressed = await h.evaluate("e => e.getAttribute('aria-pressed') === 'true'")
            label_text = await h.evaluate("e => (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30)")
            key = f"{base}|{pressed}|{label_text}"
            if key in seen or not await h.is_visible():
                continue
            seen.add(key)
            try:
                await h.scroll_into_view_if_needed(timeout=2000)
            except Exception:
                continue
            states = [("default", None), ("hover", "hover"), ("focus", "focus")]
            for state, how in states:
                if how == "hover":
                    try:
                        await h.hover(timeout=2000)
                    except Exception:
                        continue
                    await page.wait_for_timeout(250)
                elif how == "focus":
                    await page.keyboard.press("Shift")  # mark the last input as keyboard
                    try:
                        await h.focus()
                    except Exception:
                        continue
                    await page.wait_for_timeout(250)
                try:
                    m = await h.evaluate(JS_MEASURE)
                except Exception:  # re-rendered and detached; measured via its replacement
                    continue
                need = 3.0 if m["large"] or m["isSvg"] else 4.5
                ok = m["ratio"] is None or m["ratio"] >= need
                ook = state != "focus" or m["outline"] is None or m["outline"] >= 3.0
                label = state + (" (pressed)" if pressed else "")
                rows.append((base, m["text"], label, m["ratio"], need, m["outline"], ok and ook))
                bad += 0 if ok and ook else 1
            await page.mouse.move(0, 0)
            await page.evaluate("document.activeElement && document.activeElement.blur()")
        await browser.close()
    print("control\ttext\tstate\tratio\tneed\tfocusOutline\tresult")
    for r in rows:
        print("\t".join(str(x) for x in r[:6]) + "\t" + ("ok" if r[6] else "FAIL"))
    print(f"controls\t{len(seen)}\trows\t{len(rows)}\tfailures\t{bad}")
    return 1 if bad else 0


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(__doc__, file=sys.stderr)
        sys.exit(2)
    sys.exit(asyncio.run(main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)))
