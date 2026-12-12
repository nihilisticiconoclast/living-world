/**
 * Phones (P2-13): where should a step activate so its text is visible below the pinned plate?
 *
 * Scrollama fires a step when the card's top crosses `offset × viewport height`. On a phone the
 * pinned plate covers the top of the screen, so the line has to sit just below the plate, not at
 * a guessed fraction. Measured from the plate's real height, so it holds on any phone size.
 */
export const MOBILE_QUERY = '(max-width: 767px)';

/** Gap left between the plate's bottom edge and the step card's top when the step fires (px). */
const BREATHING_PX = 28;

/** `pinned` is the element that sticks to the top of the screen on phones (top: 0). */
export function mobileOffset(pinned: Element | undefined, viewportHeight: number): number {
	const plate = pinned ? pinned.getBoundingClientRect().height : 0;
	const raw = (plate + BREATHING_PX) / viewportHeight;
	return Math.min(0.9, Math.max(0.3, raw));
}

/**
 * Scrollama ≥ 3.2 has `offset(x)` at runtime, but its bundled typings (index.d.ts) omit it, so the
 * instance is accepted as a plain object and checked here. Fail loudly if the method is missing.
 */
type OffsetTarget = object;

function offsetSetter(instance: OffsetTarget): (x: number) => unknown {
	const fn = (instance as { offset?: unknown }).offset;
	if (typeof fn !== 'function') {
		throw new Error('trackMobileOffset: scrollama instance has no offset() method (needs scrollama ≥ 3.2)');
	}
	return (x: number) => fn.call(instance, x);
}

/**
 * Keep a Scrollama instance's offset in step with the pinned plate on phones; returns a cleanup.
 * On wider screens it sets the desktop offset once and does nothing else.
 */
export function trackMobileOffset(
	instance: OffsetTarget,
	pinned: Element | undefined,
	desktopOffset: number
): () => void {
	const setOffset = offsetSetter(instance);
	const mq = window.matchMedia(MOBILE_QUERY);
	const apply = () =>
		setOffset(mq.matches ? mobileOffset(pinned, window.innerHeight) : desktopOffset);
	apply();
	const ro = typeof ResizeObserver === 'function' && pinned ? new ResizeObserver(apply) : null;
	if (ro && pinned) ro.observe(pinned);
	mq.addEventListener('change', apply);
	window.addEventListener('resize', apply);
	return () => {
		ro?.disconnect();
		mq.removeEventListener('change', apply);
		window.removeEventListener('resize', apply);
	};
}
