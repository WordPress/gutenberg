/**
 * Returns the background of the site editor's chrome: the admin bar, the
 * rail while a section is open, and the frame around the section and the
 * editor. It is the design system's dark gray whatever the admin color
 * scheme: the darkest neutral background of its default theme.
 *
 * The color is read from the page, off an element drawn with the token, so
 * that the chrome follows the token. The chrome's own tokens are generated
 * from it, as a theme's are from its background.
 *
 * @return The color.
 */
export function getChromeBackground() {
	const probe = document.createElement( 'span' );
	probe.hidden = true;
	probe.style.color =
		'var(--wpds-color-background-interactive-neutral-strong)';
	document.body.appendChild( probe );
	const color = window.getComputedStyle( probe ).color;
	probe.remove();
	return color;
}
