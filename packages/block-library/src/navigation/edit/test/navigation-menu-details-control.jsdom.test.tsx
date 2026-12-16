import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { useEntityId, useEntityProp } from '@wordpress/core-data';
import NavigationMenuDetailsControl from '../navigation-menu-details-control';

vi.mock( import( '@wordpress/core-data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useEntityId: vi.fn(),
	useEntityProp: vi.fn(),
} ) );

const setTitle = vi.fn();
const setSlug = vi.fn();

describe( 'NavigationMenuDetailsControl', () => {
	beforeEach( () => {
		setTitle.mockClear();
		setSlug.mockClear();
		( useEntityId as unknown as Mock ).mockReturnValue( 10 );
		( useEntityProp as unknown as Mock ).mockImplementation(
			( _kind: string, _name: string, prop: string ) =>
				prop === 'title'
					? [ 'Header Menu', setTitle, 'Header Menu' ]
					: [ 'header', setSlug, 'header' ]
		);
	} );

	it( 'shows the menu name and slug in fields that cannot be edited but stay reachable', () => {
		render( <NavigationMenuDetailsControl navigationMenus={ [] } /> );

		const nameInput = screen.getByRole( 'textbox', { name: 'Menu name' } );
		const slugInput = screen.getByRole( 'textbox', { name: 'Menu slug' } );

		for ( const [ input, value ] of [
			[ nameInput, 'Header Menu' ],
			[ slugInput, 'header' ],
		] as const ) {
			expect( input ).toHaveValue( value );
			expect( input ).toHaveAttribute( 'readonly' );
			expect( input ).toHaveAttribute( 'aria-disabled', 'true' );
			// Not `disabled`, which would take it out of the tab order.
			expect( input ).toBeEnabled();
		}
		expect( slugInput ).toHaveAccessibleDescription(
			'A unique identifier for this menu, used by Navigation blocks to reference it.'
		);
	} );

	it( 'shows further actions beside Rename', () => {
		render(
			<NavigationMenuDetailsControl navigationMenus={ [] }>
				<button type="button">Delete menu</button>
			</NavigationMenuDetailsControl>
		);

		expect(
			screen
				.getAllByRole( 'button' )
				.map( ( button ) => button.textContent )
		).toEqual( [ 'Rename', 'Delete menu' ] );
	} );

	it( 'applies the edits made in the rename modal to the menu record', async () => {
		const user = userEvent.setup();
		render( <NavigationMenuDetailsControl navigationMenus={ [] } /> );

		await user.click( screen.getByRole( 'button', { name: 'Rename' } ) );

		const dialog = screen.getByRole( 'dialog', { name: 'Rename' } );
		expect( dialog ).toBeVisible();

		const nameInput = screen.getByRole( 'textbox', { name: /^Name/ } );
		await user.clear( nameInput );
		await user.type( nameInput, 'Primary Menu' );
		await user.click( screen.getByText( 'Advanced' ) );
		const slugInput = screen.getByRole( 'textbox', { name: /^Slug/ } );
		await user.clear( slugInput );
		await user.type( slugInput, 'primary' );
		await user.click( screen.getByRole( 'button', { name: 'Save' } ) );

		expect( setTitle ).toHaveBeenCalledWith( 'Primary Menu' );
		expect( setSlug ).toHaveBeenCalledWith( 'primary' );
		expect(
			screen.queryByRole( 'dialog', { name: 'Rename' } )
		).not.toBeInTheDocument();
	} );

	it( 'tells the block about a new slug, so a block referencing the slug follows it', async () => {
		const user = userEvent.setup();
		const onSlugChange = vi.fn();
		render(
			<NavigationMenuDetailsControl
				navigationMenus={ [] }
				onSlugChange={ onSlugChange }
			/>
		);

		await user.click( screen.getByRole( 'button', { name: 'Rename' } ) );
		await user.click( screen.getByText( 'Advanced' ) );
		const slugInput = screen.getByRole( 'textbox', { name: /^Slug/ } );
		await user.clear( slugInput );
		await user.type( slugInput, 'main' );
		await user.click( screen.getByRole( 'button', { name: 'Save' } ) );

		expect( setSlug ).toHaveBeenCalledWith( 'main' );
		expect( onSlugChange ).toHaveBeenCalledWith( 'main' );
	} );

	it( 'does not tell the block about a rename that leaves the slug alone', async () => {
		const user = userEvent.setup();
		const onSlugChange = vi.fn();
		render(
			<NavigationMenuDetailsControl
				navigationMenus={ [] }
				onSlugChange={ onSlugChange }
			/>
		);

		await user.click( screen.getByRole( 'button', { name: 'Rename' } ) );
		const nameInput = screen.getByRole( 'textbox', { name: /^Name/ } );
		await user.clear( nameInput );
		await user.type( nameInput, 'Primary Menu' );
		await user.click( screen.getByRole( 'button', { name: 'Save' } ) );

		expect( onSlugChange ).not.toHaveBeenCalled();
	} );

	it( 'leaves the record alone when the modal is cancelled', async () => {
		const user = userEvent.setup();
		render( <NavigationMenuDetailsControl navigationMenus={ [] } /> );

		await user.click( screen.getByRole( 'button', { name: 'Rename' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Cancel' } ) );

		expect( setTitle ).not.toHaveBeenCalled();
		expect( setSlug ).not.toHaveBeenCalled();
	} );
} );
