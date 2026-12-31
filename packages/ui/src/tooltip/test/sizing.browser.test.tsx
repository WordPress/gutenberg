import { afterEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import '@wordpress/theme/design-tokens.css';
import * as Tooltip from '..';

const LONG_LABEL =
	'Remove quarterly_financial_report_final_version_reviewed_and_approved_2026.pdf';

describe( 'Tooltip sizing', () => {
	afterEach( async () => {
		await page.viewport( 1200, 800 );
	} );

	// At 220px, the space left in the viewport is narrower than the width
	// limit, so the popup must follow the available width instead.
	it.each( [ 320, 220 ] )(
		'keeps a long unbroken label inside a %ipx viewport',
		async ( width ) => {
			await page.viewport( width, 640 );
			await render(
				<Tooltip.Provider delay={ 0 }>
					<Tooltip.Root>
						<Tooltip.Trigger>Trigger</Tooltip.Trigger>
						<Tooltip.Popup>{ LONG_LABEL }</Tooltip.Popup>
					</Tooltip.Root>
				</Tooltip.Provider>
			);
			await userEvent.hover(
				screen.getByRole( 'button', { name: 'Trigger' } )
			);
			const popup = await screen.findByText( LONG_LABEL );
			await expect.element( popup ).toBeVisible();

			await expect
				.poll( () => document.documentElement.scrollWidth )
				.toBeLessThanOrEqual( document.documentElement.clientWidth );
			const { left, right } = popup.getBoundingClientRect();
			expect( left ).toBeGreaterThanOrEqual( 0 );
			expect( right ).toBeLessThanOrEqual(
				document.documentElement.clientWidth
			);
			// The whole label wraps inside the popup instead of being clipped.
			expect( popup.scrollWidth ).toBe( popup.clientWidth );
		}
	);
} );
