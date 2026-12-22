import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import BlockPatternsPaging from '../';

describe( 'BlockPatternsPaging', () => {
	it.each( [
		[ 'First page', 1 ],
		[ 'Previous page', 2 ],
		[ 'Next page', 3 ],
		[ 'Last page', 4 ],
	] )(
		'shows the name of the "%s" button in a tooltip on hover and focus',
		async ( name, tabStop ) => {
			await render(
				<BlockPatternsPaging
					currentPage={ 2 }
					numPages={ 3 }
					totalItems={ 30 }
					changePage={ () => {} }
				/>
			);
			const button = page.getByRole( 'button', { name, exact: true } );
			const tooltip = page.getByRole( 'tooltip', { name } );

			await userEvent.hover( button );
			await expect.element( tooltip ).toBeVisible();
			await userEvent.unhover( button );
			await expect.element( tooltip ).not.toBeInTheDocument();

			for ( let i = 0; i < tabStop; i++ ) {
				await userEvent.tab();
			}
			await expect.element( button ).toHaveFocus();
			await expect.element( tooltip ).toBeVisible();
			// The tooltip repeats the name, so it is not a description too.
			await expect.element( button ).toHaveAccessibleDescription( '' );
		}
	);

	it( 'keeps an unavailable button focusable, named and inactive', async () => {
		const changePage = vi.fn();
		await render(
			<BlockPatternsPaging
				currentPage={ 1 }
				numPages={ 3 }
				totalItems={ 30 }
				changePage={ changePage }
			/>
		);
		const button = page.getByRole( 'button', {
			name: 'First page',
			exact: true,
		} );

		await userEvent.tab();
		await expect.element( button ).toHaveFocus();
		await expect.element( button ).toHaveAttribute( 'aria-disabled' );
		await expect
			.element( page.getByRole( 'tooltip', { name: 'First page' } ) )
			.toBeVisible();

		await userEvent.keyboard( '{Enter}' );
		expect( changePage ).not.toHaveBeenCalled();
	} );
} );
