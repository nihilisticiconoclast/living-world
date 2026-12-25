/**
 * Calls `then` once, when an element comes within a screen and a half of being seen, so that a plate's pictures
 * arrive before its reader does but don't hold up the first page. Returns the clean-up, for onMount.
 */
export function whenNear(el: Element | undefined, then: () => void, margin = '150% 0px'): (() => void) | undefined {
	if (!el) return;
	const watch = new IntersectionObserver(
		(seen) => {
			if (!seen.some((e) => e.isIntersecting)) return;
			watch.disconnect();
			then();
		},
		{ rootMargin: margin }
	);
	watch.observe(el);
	return () => watch.disconnect();
}
