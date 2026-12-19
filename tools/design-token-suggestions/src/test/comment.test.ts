import { describe, expect, it } from 'vitest';
import { findHardcodedColors } from '../colors.ts';
import { formatComment } from '../comment.ts';

const [ FINDING ] = findHardcodedColors(
	'a:focus-visible {\n\toutline: 2px solid var(--wp-admin-theme-color, #3858e9);\n}',
	'style.scss'
);

describe( 'formatComment', () => {
	it( 'suggests the top token in place of the color, and lists the options with their descriptions', () => {
		expect(
			formatComment( FINDING, {
				choice: '--wpds-color-stroke-focus',
				probabilities: {
					'--wpds-color-stroke-focus': 0.9,
					'--wpds-color-stroke-interactive-brand': 0.08,
					none: 0.02,
				},
			} )
		).toBe(
			[
				'This color is hardcoded. A design system token adapts to the theme:',
				'',
				'```suggestion',
				'\toutline: 2px solid var(--wpds-color-stroke-focus);',
				'```',
				'',
				'The tokens that the model found most likely:',
				'',
				'- `--wpds-color-stroke-focus` (0.90): Accessible stroke color applied to focus rings.',
				'- `--wpds-color-stroke-interactive-brand` (0.08): Accessible stroke color used for interactive brand-toned elements with normal emphasis.',
				'- `none` (0.02): No token fits. The hardcoded color is intentional, for example to match content that the design system does not style.',
			].join( '\n' )
		);
	} );

	it( 'suggests no change when the model chose none', () => {
		const comment = formatComment( FINDING, {
			choice: 'none',
			probabilities: { none: 0.6, '--wpds-color-stroke-focus': 0.4 },
		} );

		expect( comment ).toMatch(
			/^This color is hardcoded\. The model found no design system token that fits:/
		);
		expect( comment ).not.toContain( '```suggestion' );
	} );
} );
