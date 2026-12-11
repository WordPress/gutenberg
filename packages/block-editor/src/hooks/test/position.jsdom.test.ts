import { describe, expect, it } from 'vitest';
import {
	getResponsivePositionCSS,
	getStickyTemplatePartPositionCSS,
} from '../position';

const selector = '.wp-container-test.wp-container-test';
const viewportSettings = {
	mobile: '640px',
	tablet: '960px',
};

describe( 'getResponsivePositionCSS', () => {
	it( 'inherits default position values in a responsive viewport state', () => {
		expect(
			getResponsivePositionCSS( {
				selector,
				style: {
					position: {
						type: 'sticky',
						top: '0px',
					},
					'@mobile': {
						position: {
							right: '1rem',
						},
					},
				},
				viewportSettings,
			} )
		).toBe(
			'@media (width <= 640px){.wp-container-test.wp-container-test {position: sticky;top: 0px;right: 1rem;z-index: 10}}'
		);
	} );

	it( 'uses the responsive position type when it overrides the default', () => {
		expect(
			getResponsivePositionCSS( {
				selector,
				style: {
					position: {
						type: 'sticky',
						top: '0px',
					},
					'@tablet': {
						position: {
							type: 'fixed',
						},
					},
				},
				viewportSettings,
			} )
		).toBe(
			'@media (640px < width <= 960px){.wp-container-test.wp-container-test {position: fixed;top: 0px;z-index: 10}}'
		);
	} );

	it( 'resets the default position when a responsive state clears it', () => {
		expect(
			getResponsivePositionCSS( {
				selector,
				style: {
					position: {
						type: 'fixed',
						top: '0px',
					},
					'@mobile': {
						position: {
							type: undefined,
						},
					},
				},
				viewportSettings,
			} )
		).toBe(
			'@media (width <= 640px){.wp-container-test.wp-container-test{position: static;}}'
		);
	} );
} );

describe( 'getStickyTemplatePartPositionCSS', () => {
	// Matches a template part whose only child is the block, or whose only other
	// child is the block list appender.
	const templatePart =
		':where(.wp-block-template-part):has(' +
		'> .wp-container-test.wp-container-test:where(:only-child),' +
		'> .wp-container-test.wp-container-test:where(:first-child) + :where(.block-list-appender:last-child)' +
		')';

	it( 'gives the template part the sticky position of its only child', () => {
		expect(
			getStickyTemplatePartPositionCSS( {
				selector,
				style: {
					position: {
						type: 'sticky',
						top: '0px',
					},
				},
				viewportSettings,
			} )
		).toBe( `${ templatePart } {position: sticky;top: 0px;z-index: 10}` );
	} );

	it( 'does not output template part CSS for a fixed position', () => {
		expect(
			getStickyTemplatePartPositionCSS( {
				selector,
				style: {
					position: {
						type: 'fixed',
						top: '0px',
					},
				},
				viewportSettings,
			} )
		).toBe( '' );
	} );

	it( 'outputs template part CSS only in viewport ranges where the block is sticky', () => {
		expect(
			getStickyTemplatePartPositionCSS( {
				selector,
				style: {
					position: {
						type: 'sticky',
						top: '0px',
					},
					'@tablet': {
						position: {
							top: '2rem',
						},
					},
					'@mobile': {
						position: {
							type: undefined,
						},
					},
				},
				viewportSettings,
			} )
		).toBe(
			`@media (640px < width <= 960px){${ templatePart } {position: sticky;top: 2rem;z-index: 10}}` +
				`@media (width > 960px){${ templatePart } {position: sticky;top: 0px;z-index: 10}}`
		);
	} );

	it( 'outputs template part CSS when only a viewport state is sticky', () => {
		expect(
			getStickyTemplatePartPositionCSS( {
				selector,
				style: {
					'@mobile': {
						position: {
							type: 'sticky',
							top: '0px',
						},
					},
				},
				viewportSettings,
			} )
		).toBe(
			`@media (width <= 640px){${ templatePart } {position: sticky;top: 0px;z-index: 10}}`
		);
	} );
} );
