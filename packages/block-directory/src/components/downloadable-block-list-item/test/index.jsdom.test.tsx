import { describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Composite } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import DownloadableBlockListItem from '../';
import { plugin } from '../../test/fixtures';
import type { DownloadableBlockListItemProps } from '../types';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	// This allows us to tweak the returned value on each test.
	useSelect: vi.fn(),
} ) );

const mockedUseSelect = useSelect as Mock;

function renderItem( props: DownloadableBlockListItemProps ) {
	return render(
		<Composite>
			<DownloadableBlockListItem { ...props } />
		</Composite>
	);
}

describe( 'DownloadableBlockListItem', () => {
	it( 'should render a block item', async () => {
		mockedUseSelect.mockImplementation( () => ( {
			isInstalling: false,
			isInstallable: true,
		} ) );

		renderItem( { onClick: vi.fn(), item: plugin } );
		await waitFor( () =>
			expect( screen.getByRole( 'option' ) ).toBeVisible()
		);
		const author = screen.queryByText( `by ${ plugin.author }` );
		const description = screen.queryByText( plugin.description );
		expect( author ).toBeInTheDocument();
		expect( description ).toBeInTheDocument();
	} );

	it( 'should show installing status when installing the block', async () => {
		mockedUseSelect.mockImplementation( () => ( {
			isInstalling: true,
			isInstallable: true,
		} ) );

		renderItem( { onClick: vi.fn(), item: plugin } );
		const statusLabel = await screen.findByText( 'Installing…' );
		expect( statusLabel ).toBeInTheDocument();
	} );

	it( "should be disabled when a plugin can't be installed", async () => {
		mockedUseSelect.mockImplementation( () => ( {
			isInstalling: false,
			isInstallable: false,
		} ) );

		renderItem( { onClick: vi.fn(), item: plugin } );
		const button = await screen.findByRole( 'option' );
		// Keeping it false to avoid focus loss and disable it using aria-disabled.
		expect( button ).toBeEnabled();
		expect( button ).toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( 'should try to install the block plugin', async () => {
		const user = userEvent.setup();

		mockedUseSelect.mockImplementation( () => ( {
			isInstalling: false,
			isInstallable: true,
		} ) );
		const onClick = vi.fn();
		renderItem( { onClick, item: plugin } );

		await user.click( screen.getByRole( 'option' ) );

		expect( onClick ).toHaveBeenCalledTimes( 1 );
	} );
} );
