import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useDispatch, useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as noticesStore } from '@wordpress/notices';
import useNavigationMenuActions, {
	getEditedMenuContent,
	getErrorMessage,
} from '../use-navigation-menu-actions';

vi.mock( import( '@wordpress/data' ), ( () => ( {
	useDispatch: vi.fn(),
	useSelect: vi.fn(),
} ) ) as never );

vi.mock( import( '@wordpress/core-data' ), ( () => ( {
	store: { name: 'core' },
} ) ) as never );

vi.mock( import( '@wordpress/notices' ), ( () => ( {
	store: { name: 'core/notices' },
} ) ) as never );

vi.mock( import( '@wordpress/blocks' ), ( () => ( {
	__unstableSerializeAndClean: vi.fn( ( blocks: Array< { name: string } > ) =>
		blocks.map( ( { name } ) => `<!-- wp:${ name } /-->` ).join( '' )
	),
} ) ) as never );

const MENU_ID = 7;

describe( 'useNavigationMenuActions', () => {
	const core = {
		editEntityRecord: vi.fn(),
		saveEntityRecord: vi.fn(),
		deleteEntityRecord: vi.fn(),
		__experimentalSaveSpecifiedEntityEdits: vi.fn(),
	};
	const notices = {
		createSuccessNotice: vi.fn(),
		createErrorNotice: vi.fn(),
	};
	const canUser = vi.fn();
	const getEditedEntityRecord = vi.fn();

	beforeEach( () => {
		vi.clearAllMocks();
		canUser.mockReturnValue( true );
		getEditedEntityRecord.mockReturnValue( {
			title: 'Main',
			status: 'publish',
			content: '<!-- wp:navigation-link /-->',
		} );

		vi.mocked( useDispatch ).mockImplementation( ( ( store: unknown ) =>
			store === noticesStore ? notices : core ) as never );

		vi.mocked( useSelect ).mockImplementation( ( (
			selectorOrStore: unknown
		) => {
			if ( typeof selectorOrStore === 'function' ) {
				return selectorOrStore( () => ( { canUser } ) );
			}
			return selectorOrStore === coreStore
				? { getEditedEntityRecord }
				: {};
		} ) as never );
	} );

	describe( 'permissions', () => {
		it( 'checks update and delete permissions on the menu', () => {
			canUser.mockImplementation(
				( action: string ) => action === 'update'
			);

			const { result } = renderHook( () =>
				useNavigationMenuActions( MENU_ID )
			);

			expect( result.current.canRename ).toBe( true );
			expect( result.current.canDelete ).toBe( false );
			expect( canUser ).toHaveBeenCalledWith( 'delete', {
				kind: 'postType',
				name: 'wp_navigation',
				id: MENU_ID,
			} );
		} );

		it( 'allows nothing without a menu', () => {
			const { result } = renderHook( () =>
				useNavigationMenuActions( null )
			);

			expect( result.current.canRename ).toBe( false );
			expect( result.current.canDelete ).toBe( false );
			expect( canUser ).not.toHaveBeenCalled();
		} );

		it( 'treats an unresolved permission as not allowed', () => {
			canUser.mockReturnValue( undefined );

			const { result } = renderHook( () =>
				useNavigationMenuActions( MENU_ID )
			);

			expect( result.current.canRename ).toBe( false );
			expect( result.current.canDelete ).toBe( false );
		} );
	} );

	describe( 'renameMenu', () => {
		it( 'saves only the title', async () => {
			core.__experimentalSaveSpecifiedEntityEdits.mockResolvedValue( {} );
			const { result } = renderHook( () =>
				useNavigationMenuActions( MENU_ID )
			);

			await expect( result.current.renameMenu( 'Footer' ) ).resolves.toBe(
				true
			);

			expect( core.editEntityRecord ).toHaveBeenCalledWith(
				'postType',
				'wp_navigation',
				MENU_ID,
				{ title: 'Footer' }
			);
			expect(
				core.__experimentalSaveSpecifiedEntityEdits
			).toHaveBeenCalledWith(
				'postType',
				'wp_navigation',
				MENU_ID,
				[ 'title' ],
				{ throwOnError: true }
			);
			expect( notices.createSuccessNotice ).toHaveBeenCalledWith(
				'Renamed Navigation Menu',
				{ type: 'snackbar' }
			);
		} );

		it( 'restores the previous title when saving fails', async () => {
			core.__experimentalSaveSpecifiedEntityEdits.mockRejectedValue( {
				code: 'rest_forbidden',
				message: 'Sorry, you are not allowed to do that.',
			} );
			const { result } = renderHook( () =>
				useNavigationMenuActions( MENU_ID )
			);

			await expect( result.current.renameMenu( 'Footer' ) ).resolves.toBe(
				false
			);

			expect( core.editEntityRecord ).toHaveBeenLastCalledWith(
				'postType',
				'wp_navigation',
				MENU_ID,
				{ title: 'Main' }
			);
			expect( notices.createErrorNotice ).toHaveBeenCalledWith(
				'Unable to rename Navigation Menu (Sorry, you are not allowed to do that.).',
				{ type: 'snackbar' }
			);
		} );
	} );

	describe( 'duplicateMenu', () => {
		it( 'creates a copy and returns its ID', async () => {
			core.saveEntityRecord.mockResolvedValue( { id: 99 } );
			const { result } = renderHook( () =>
				useNavigationMenuActions( MENU_ID )
			);

			await expect( result.current.duplicateMenu() ).resolves.toBe( 99 );

			expect( core.saveEntityRecord ).toHaveBeenCalledWith(
				'postType',
				'wp_navigation',
				{
					title: 'Main (Copy)',
					content: '<!-- wp:navigation-link /-->',
					status: 'publish',
				},
				{ throwOnError: true }
			);
			expect( notices.createSuccessNotice ).toHaveBeenCalledWith(
				'Duplicated Navigation Menu',
				{ type: 'snackbar' }
			);
		} );

		it( 'copies unsaved edits and keeps a draft a draft', async () => {
			core.saveEntityRecord.mockResolvedValue( { id: 99 } );
			getEditedEntityRecord.mockReturnValue( {
				title: '',
				status: 'draft',
				content: 'stale',
				blocks: [ { name: 'core/page-list' } ],
			} );
			const { result } = renderHook( () =>
				useNavigationMenuActions( MENU_ID )
			);

			await result.current.duplicateMenu();

			expect( core.saveEntityRecord ).toHaveBeenCalledWith(
				'postType',
				'wp_navigation',
				{
					title: 'Untitled menu (Copy)',
					content: '<!-- wp:core/page-list /-->',
					status: 'draft',
				},
				{ throwOnError: true }
			);
		} );

		it( 'shows an error and returns nothing when saving fails', async () => {
			core.saveEntityRecord.mockRejectedValue( new Error( 'Offline' ) );
			const { result } = renderHook( () =>
				useNavigationMenuActions( MENU_ID )
			);

			await expect(
				result.current.duplicateMenu()
			).resolves.toBeUndefined();

			expect( notices.createErrorNotice ).toHaveBeenCalledWith(
				'Unable to duplicate Navigation Menu (Offline).',
				{ type: 'snackbar' }
			);
		} );
	} );

	describe( 'deleteMenu', () => {
		it( 'deletes the menu permanently', async () => {
			core.deleteEntityRecord.mockResolvedValue( true );
			const { result } = renderHook( () =>
				useNavigationMenuActions( MENU_ID )
			);

			await expect( result.current.deleteMenu() ).resolves.toBe( true );

			expect( core.deleteEntityRecord ).toHaveBeenCalledWith(
				'postType',
				'wp_navigation',
				MENU_ID,
				{ force: true },
				{ throwOnError: true }
			);
			expect( notices.createSuccessNotice ).toHaveBeenCalledWith(
				'Navigation Menu successfully deleted.',
				{ type: 'snackbar' }
			);
		} );

		it( 'shows an error when deleting fails', async () => {
			core.deleteEntityRecord.mockRejectedValue( 'nope' );
			const { result } = renderHook( () =>
				useNavigationMenuActions( MENU_ID )
			);

			await expect( result.current.deleteMenu() ).resolves.toBe( false );

			expect( notices.createErrorNotice ).toHaveBeenCalledWith(
				'Unable to delete Navigation Menu (An unknown error occurred.).',
				{ type: 'snackbar' }
			);
		} );
	} );
} );

describe( 'getEditedMenuContent', () => {
	it( 'calls a content function with the blocks', () => {
		const content = vi.fn( () => 'serialized' );
		const blocks = [ { name: 'core/navigation-link' } ] as never;

		expect( getEditedMenuContent( { content, blocks } ) ).toBe(
			'serialized'
		);
		expect( content ).toHaveBeenCalledWith( { blocks } );
	} );

	it( 'returns raw content when there are no blocks', () => {
		expect( getEditedMenuContent( { content: 'raw' } ) ).toBe( 'raw' );
		expect( getEditedMenuContent( {} ) ).toBe( '' );
	} );
} );

describe( 'getErrorMessage', () => {
	it( 'reads the message of an Error or a REST error', () => {
		expect( getErrorMessage( new Error( 'Boom' ) ) ).toBe( 'Boom' );
		expect( getErrorMessage( { code: 'x', message: 'REST' } ) ).toBe(
			'REST'
		);
	} );

	it( 'falls back to a generic message', () => {
		expect( getErrorMessage( undefined ) ).toBe(
			'An unknown error occurred.'
		);
		expect( getErrorMessage( { message: '' } ) ).toBe(
			'An unknown error occurred.'
		);
		expect( getErrorMessage( new Response( null, { status: 500 } ) ) ).toBe(
			'An unknown error occurred.'
		);
	} );
} );
