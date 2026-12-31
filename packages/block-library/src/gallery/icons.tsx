import { Path, SVG } from '@wordpress/primitives';

/**
 * Icon of the Gallery Grid variation. It lives here and not in
 * `@wordpress/icons`, so the icon library and the Icon block don't offer it.
 * It uses the markup of the library icons: a 24px grid, 1.5 strokes and
 * `currentColor`.
 */
export const galleryGridIcon = (
	<SVG
		xmlns="http://www.w3.org/2000/svg"
		viewBox="0 0 24 24"
		style={ { fill: 'none' } }
		stroke="currentColor"
		strokeWidth="1.5"
	>
		<Path d="M6 13.25H12C12.6904 13.25 13.25 12.6904 13.25 12V6C13.25 5.30964 12.6904 4.75 12 4.75L6 4.75C5.30964 4.75 4.75 5.30964 4.75 6L4.75 12C4.75 12.6904 5.30964 13.25 6 13.25Z" />
		<Path d="M13.25 20V17.5C13.25 16.8096 12.6904 16.25 12 16.25L6 16.25C5.30964 16.25 4.75 16.8096 4.75 17.5V20" />
		<Path d="M13.25 10.381L11.4877 8.61871C11.455 8.58605 11.4021 8.58605 11.3694 8.61871L9.0505 10.9376C9.02141 10.9667 8.9755 10.9703 8.94221 10.9462L7.10879 9.61481C7.07996 9.59388 7.04104 9.59351 7.01181 9.61388L4.75 11.1905" />
		<Path d="M19.75 4.75H17.5C16.8096 4.75 16.25 5.30964 16.25 6V12C16.25 12.6904 16.8096 13.25 17.5 13.25H19.75" />
		<Path d="M19.75 16.25H17.5C16.8096 16.25 16.25 16.8096 16.25 17.5V20" />
	</SVG>
);
