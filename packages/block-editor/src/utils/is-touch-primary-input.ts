/**
 * Returns whether the device's primary input is touch, which the browser
 * reports as a coarse primary pointer.
 *
 * The writing flow wrapper hosts editing (`editableRoot`) only then: native
 * cross-block selection needs it on touch devices, but on a device with a
 * mouse or a trackpad the shared editing host lets keyboard navigation and
 * screen readers leave the block (see #88359).
 *
 * @return Whether the primary input is touch.
 */
export function isTouchPrimaryInput(): boolean {
	return (
		typeof window !== 'undefined' &&
		typeof window.matchMedia === 'function' &&
		window.matchMedia( '(pointer: coarse)' ).matches
	);
}
