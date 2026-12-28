import { describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toolbar } from '@wordpress/components';
import BlockStylesDropdown from '../block-styles-dropdown';
import { useShowIconLabels } from '../utils';

vi.mock( import( '../utils' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useShowIconLabels: vi.fn(),
} ) );

const mockedUseShowIconLabels = vi.mocked( useShowIconLabels );

// Longer than the tooltip's delay, so a tooltip has time to appear.
const TOOLTIP_WAIT = { timeout: 1000 };

function renderDropdown() {
	render(
		<Toolbar label="Block tools">
			<BlockStylesDropdown clientIds={ [ 'block-1' ] } label="Paragraph">
				<span>Icon</span>
			</BlockStylesDropdown>
		</Toolbar>
	);
	return screen.getByRole( 'button', { name: 'Paragraph' } );
}

describe( 'BlockStylesDropdown', () => {
	test( 'shows a tooltip when button text labels are off', async () => {
		mockedUseShowIconLabels.mockReturnValue( false );
		const user = userEvent.setup();

		await user.hover( renderDropdown() );

		expect(
			await screen.findByRole( 'tooltip', {}, TOOLTIP_WAIT )
		).toHaveTextContent( 'Paragraph' );
	} );

	test( 'shows no tooltip when button text labels are on', async () => {
		mockedUseShowIconLabels.mockReturnValue( true );
		const user = userEvent.setup();

		await user.hover( renderDropdown() );

		await expect(
			waitFor(
				() => expect( screen.getByRole( 'tooltip' ) ).toBeVisible(),
				TOOLTIP_WAIT
			)
		).rejects.toThrow();
	} );
} );
