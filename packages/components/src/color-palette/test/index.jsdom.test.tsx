import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import ColorPalette from '..';

const EXAMPLE_COLORS = [ { name: 'red', color: '#f00' } ];

describe( 'ColorPalette', () => {
	// `theme.json` values are not validated by PHP, so a non-string value can
	// reach the component as an inherited color. See #88612 and #43116.
	it.each( [ false, 0, {} ] )(
		'should not throw and should show no color for the non-string value %j',
		async ( value ) => {
			render(
				<ColorPalette
					colors={ EXAMPLE_COLORS }
					// @ts-expect-error Simulates an invalid inherited value.
					value={ value }
					onChange={ () => {} }
				/>
			);

			expect(
				await screen.findByText( 'No color selected' )
			).toBeInTheDocument();
		}
	);
} );
