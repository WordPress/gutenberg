import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import '@wordpress/theme/design-tokens.css';
import * as Tooltip from '..';

const LONG_FILENAME =
	'Remove quarterly_financial_report_final_version_reviewed_and_approved_2026.pdf';
const LONG_SENTENCE =
	'Saves your changes to this draft so that you can come back later and keep working on it from where you left off.';

// The default value of the extra small surface width token.
const SURFACE_WIDTH_XS = 240;

function Example( { label }: { label: string } ) {
	return (
		<Tooltip.Provider delay={ 0 }>
			<Tooltip.Root>
				<Tooltip.Trigger>Trigger</Tooltip.Trigger>
				<Tooltip.Popup>{ label }</Tooltip.Popup>
			</Tooltip.Root>
		</Tooltip.Provider>
	);
}

async function openTooltip( label: string ) {
	await render( <Example label={ label } /> );
	await userEvent.hover( screen.getByRole( 'button', { name: 'Trigger' } ) );
	const popup = await screen.findByText( label );
	await expect.element( popup ).toBeVisible();
	return popup;
}

describe( 'Tooltip sizing', () => {
	beforeEach( async () => {
		await page.viewport( 1200, 800 );
	} );

	afterEach( async () => {
		await page.viewport( 1200, 800 );
	} );

	// At 220px, the space left in the viewport is narrower than the width
	// limit, so the popup must follow the available width instead.
	it.each( [ 320, 220 ] )(
		'keeps a long unbroken label inside a %ipx viewport',
		async ( width ) => {
			await page.viewport( width, 640 );
			const popup = await openTooltip( LONG_FILENAME );

			await expect
				.poll( () => document.documentElement.scrollWidth )
				.toBeLessThanOrEqual( document.documentElement.clientWidth );
			const { left, right } = popup.getBoundingClientRect();
			expect( left ).toBeGreaterThanOrEqual( 0 );
			expect( right ).toBeLessThanOrEqual(
				document.documentElement.clientWidth
			);
		}
	);

	it( 'wraps a long label at the extra small surface width', async () => {
		const popup = await openTooltip( LONG_SENTENCE );

		await expect
			.poll( () => popup.getBoundingClientRect().width )
			.toBe( SURFACE_WIDTH_XS );
	} );

	it( 'keeps a short label at its own width', async () => {
		const popup = await openTooltip( 'Save' );

		expect( popup.getBoundingClientRect().width ).toBeLessThan(
			SURFACE_WIDTH_XS / 2
		);
	} );
} );
