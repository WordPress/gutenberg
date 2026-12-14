import { beforeEach, describe, expect, it, vi } from 'vitest';
import { select } from '@wordpress/data';
import getNavigationMenuLabel from '../get-navigation-menu-label';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	select: vi.fn(),
} ) );

describe( 'getNavigationMenuLabel', () => {
	const getEntityRecord = vi.fn();
	const getEditedEntityRecord = vi.fn();
	const canUser = vi.fn();

	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( select ).mockReturnValue( {
			canUser,
			getEntityRecord,
			getEditedEntityRecord,
		} as unknown as ReturnType< typeof select > );
	} );

	it( 'does not load an entity before permissions resolve', () => {
		canUser.mockReturnValue( undefined );

		expect( getNavigationMenuLabel( { ref: 6 } ) ).toBeUndefined();
		expect( getEntityRecord ).not.toHaveBeenCalled();
		expect( getEditedEntityRecord ).not.toHaveBeenCalled();
	} );

	it( 'uses the view-context title without loading an editable entity for a read-only user', () => {
		canUser.mockReturnValue( false );
		getEntityRecord.mockReturnValue( {
			title: { rendered: 'Read-only &amp; safe' },
		} );

		expect( getNavigationMenuLabel( { ref: 7 } ) ).toBe(
			'Read-only & safe'
		);
		expect( getEntityRecord ).toHaveBeenCalledWith(
			'postType',
			'wp_navigation',
			7,
			{ context: 'view' }
		);
		expect( getEditedEntityRecord ).not.toHaveBeenCalled();
	} );

	it( 'uses the edited title when the user can update the menu', () => {
		canUser.mockImplementation( ( action ) => action === 'update' );
		getEditedEntityRecord.mockReturnValue( {
			title: 'Editable &amp; current',
		} );

		expect( getNavigationMenuLabel( { ref: 8 } ) ).toBe(
			'Editable & current'
		);
		expect( getEditedEntityRecord ).toHaveBeenCalledWith(
			'postType',
			'wp_navigation',
			8
		);
		expect( getEntityRecord ).not.toHaveBeenCalled();
	} );

	it( 'does not check the menu permission for a user who can create menus', () => {
		canUser.mockImplementation( ( action ) => action === 'create' );
		getEditedEntityRecord.mockReturnValue( { title: 'Main menu' } );

		expect( getNavigationMenuLabel( { ref: 9 } ) ).toBe( 'Main menu' );
		expect( canUser ).not.toHaveBeenCalledWith(
			'update',
			expect.anything()
		);
	} );
} );
