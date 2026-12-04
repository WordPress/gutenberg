import { afterEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import '@wordpress/theme/design-tokens.css';
import Snackbar from '../index';
import '../../button/style.scss';
import '../style.scss';

const LONG_MESSAGE =
	'quarterly_financial_report_final_version_reviewed_and_approved_2026.pdf could not be uploaded.';

describe( 'Snackbar sizing', () => {
	afterEach( async () => {
		await page.viewport( 1200, 800 );
	} );

	it( 'keeps a long unbroken word inside a 320px viewport', async () => {
		await page.viewport( 320, 640 );
		await render(
			<Snackbar actions={ [ { label: 'Retry', onClick: () => {} } ] }>
				{ LONG_MESSAGE }
			</Snackbar>
		);
		const snackbar = screen.getByTestId( 'snackbar' );
		await expect.element( snackbar ).toBeVisible();

		await expect
			.poll( () => document.documentElement.scrollWidth )
			.toBeLessThanOrEqual( document.documentElement.clientWidth );
		const { right } = snackbar.getBoundingClientRect();
		expect( right ).toBeLessThanOrEqual(
			document.documentElement.clientWidth
		);
		// The whole message wraps inside the snackbar instead of overflowing it.
		expect( snackbar.scrollWidth ).toBe( snackbar.clientWidth );
		await expect
			.element( screen.getByRole( 'button', { name: 'Retry' } ) )
			.toBeVisible();
	} );
} );
