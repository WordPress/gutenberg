import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { select } from '@wordpress/data';
import getNavigationMenuLabel from '../get-navigation-menu-label';
import { getNavigationMenusBySlugArgs } from '../constants';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	select: vi.fn(),
} ) );

describe( 'getNavigationMenuLabel', () => {
	const getEntityRecord = vi.fn();
	const getEditedEntityRecord = vi.fn();
	const getEntityRecords = vi.fn();
	const hasStartedResolution = vi.fn();
	const canUser = vi.fn();

	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( select ).mockReturnValue( {
			canUser,
			getEntityRecord,
			getEditedEntityRecord,
			getEntityRecords,
			hasStartedResolution,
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

	describe( 'slug references', () => {
		const slugWindow = window as Window & {
			__experimentalNavigationMenuSlugs?: boolean;
		};

		const encodedMenu = {
			id: 12,
			slug: '%e4%bd%a0%e5%a5%bd',
			status: 'publish',
			title: { rendered: 'Saved title' },
		};

		beforeEach( () => {
			slugWindow.__experimentalNavigationMenuSlugs = true;
			canUser.mockImplementation( ( action ) => action === 'create' );
		} );

		afterEach( () => {
			delete slugWindow.__experimentalNavigationMenuSlugs;
		} );

		it( 'labels a menu that only the server resolved', () => {
			const slugQueryArgs =
				getNavigationMenusBySlugArgs( '\u4f60\u597d' );
			hasStartedResolution.mockReturnValue( true );
			// The loaded menus cannot match the percent encoded slug.
			getEntityRecords.mockImplementation( ( ...args ) =>
				JSON.stringify( args ) === JSON.stringify( slugQueryArgs )
					? [ encodedMenu ]
					: []
			);
			getEditedEntityRecord.mockReturnValue( { title: 'Saved title' } );

			expect( getNavigationMenuLabel( { slug: '\u4f60\u597d' } ) ).toBe(
				'Saved title'
			);
			expect( getEditedEntityRecord ).toHaveBeenCalledWith(
				'postType',
				'wp_navigation',
				encodedMenu.id
			);
		} );

		it( 'does not ask the server for the slug itself', () => {
			hasStartedResolution.mockReturnValue( false );
			getEntityRecords.mockReturnValue( [] );

			expect(
				getNavigationMenuLabel( { slug: '\u4f60\u597d' } )
			).toBeUndefined();
			expect( getEntityRecords ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'uses the edited title of the menu the slug resolves to', () => {
			hasStartedResolution.mockReturnValue( false );
			getEntityRecords.mockReturnValue( [
				{
					id: 5,
					slug: 'header',
					status: 'publish',
					title: { rendered: 'Saved title' },
				},
			] );
			getEditedEntityRecord.mockReturnValue( {
				title: 'Unsaved &amp; renamed',
			} );

			expect( getNavigationMenuLabel( { slug: 'header' } ) ).toBe(
				'Unsaved & renamed'
			);
		} );
	} );
} );
