import { Path, SVG } from '@wordpress/primitives';

export const alignColumnLeft = (
	<SVG
		xmlns="http://www.w3.org/2000/svg"
		viewBox="0 0 24 24"
		style={ { fill: 'none' } }
		stroke="currentColor"
		strokeWidth="1.5"
	>
		<Path d="M7 3.75H17C17.6904 3.75 18.25 4.30964 18.25 5V19C18.25 19.6904 17.6904 20.25 17 20.25H7C6.30964 20.25 5.75 19.6904 5.75 19V5C5.75 4.30964 6.30964 3.75 7 3.75ZM5.75 8H18.25" />
		<Path d="M8.5 11.5H12.5M8.5 14.5H15.5M8.5 17.5H12.5" />
	</SVG>
);

export const alignColumnCenter = (
	<SVG
		xmlns="http://www.w3.org/2000/svg"
		viewBox="0 0 24 24"
		style={ { fill: 'none' } }
		stroke="currentColor"
		strokeWidth="1.5"
	>
		<Path d="M7 3.75H17C17.6904 3.75 18.25 4.30964 18.25 5V19C18.25 19.6904 17.6904 20.25 17 20.25H7C6.30964 20.25 5.75 19.6904 5.75 19V5C5.75 4.30964 6.30964 3.75 7 3.75ZM5.75 8H18.25" />
		<Path d="M10 11.5H14M8.5 14.5H15.5M10 17.5H14" />
	</SVG>
);

export const alignColumnRight = (
	<SVG
		xmlns="http://www.w3.org/2000/svg"
		viewBox="0 0 24 24"
		style={ { fill: 'none' } }
		stroke="currentColor"
		strokeWidth="1.5"
	>
		<Path d="M7 3.75H17C17.6904 3.75 18.25 4.30964 18.25 5V19C18.25 19.6904 17.6904 20.25 17 20.25H7C6.30964 20.25 5.75 19.6904 5.75 19V5C5.75 4.30964 6.30964 3.75 7 3.75ZM5.75 8H18.25" />
		<Path d="M11.5 11.5H15.5M8.5 14.5H15.5M11.5 17.5H15.5" />
	</SVG>
);
