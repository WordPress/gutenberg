import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import triggerFetch from '@wordpress/api-fetch';
import {
	createBlock,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { Mock } from 'vitest';
import { getEntitySyncManager } from '../entity-sync';
import {
	getEntityRecord,
	getEntityRecords,
	getEmbedPreview,
	canUser,
	getAutosaves,
	getCurrentUser,
	getFieldsConfig,
	getEntityActionsConfig,
	getViewConfig,
} from '../resolvers';
import { RECEIVE_INTERMEDIATE_RESULTS } from '../utils';
import type { EntitySyncManager } from '../entity-sync';
import type { CoreDataThunkArgs } from '../private-types';
import type { EntityConfig } from '../types';

// A mocked `dispatch`, with the action creators the tests check.
type DispatchMock< Action extends string > = Mock & Record< Action, Mock >;

// The tests stub REST responses and errors in place of typed requests.
const apiFetchMock = triggerFetch as unknown as Mock;

/**
 * Types the mocks a resolver runs with, which provide only what it uses.
 *
 * @param args The mocked thunk arguments.
 */
function thunkArgs( args: Record< string, unknown > ): CoreDataThunkArgs {
	return args as unknown as CoreDataThunkArgs;
}

function mockEntityConfig< T extends { kind: string; name: string } >(
	configs: T[]
) {
	return vi.fn( ( kind: string, name: string ) =>
		configs.find(
			( config ) => config.kind === kind && config.name === name
		)
	);
}

/**
 * Types a mocked sync manager, which provides only what the resolvers use.
 *
 * @param manager The mocked sync manager.
 */
function asSyncManager( manager: Record< string, Mock > ): EntitySyncManager {
	return manager as unknown as EntitySyncManager;
}
vi.mock( import( '@wordpress/api-fetch' ) );
vi.mock( import( '../entity-sync' ), () => ( {
	getEntitySyncManager: vi.fn(),
} ) );

describe( 'getEntityRecord', () => {
	const POST_TYPE = { slug: 'post' };
	const POST_TYPE_RESPONSE = { json: () => Promise.resolve( POST_TYPE ) };
	const ENTITIES = [
		{
			name: 'postType',
			kind: 'root',
			baseURL: '/wp/v2/types',
			baseURLParams: { context: 'edit' },
		},
	];
	const registry = { batch: ( callback: () => void ) => callback() };
	const resolveSelect = { getEntityConfig: mockEntityConfig( ENTITIES ) };

	let dispatch: DispatchMock<
		| 'receiveEntityRecords'
		| '__unstableAcquireStoreLock'
		| '__unstableReleaseStoreLock'
		| 'recordSyncUndoLevel'
		| 'receiveUserPermissions'
		| 'finishResolutions'
	>;
	let syncManager: Record< string, Mock >;

	beforeEach( async () => {
		dispatch = Object.assign( vi.fn(), {
			receiveEntityRecords: vi.fn(),
			__unstableAcquireStoreLock: vi.fn(),
			__unstableReleaseStoreLock: vi.fn(),
			recordSyncUndoLevel: vi.fn(),
			receiveUserPermissions: vi.fn(),
			finishResolutions: vi.fn(),
		} );
		apiFetchMock.mockReset();

		syncManager = {
			load: vi.fn(),
			loadCollection: vi.fn(),
		};
		vi.mocked( getEntitySyncManager ).mockImplementation( () =>
			asSyncManager( syncManager )
		);
	} );

	it( 'yields with requested post type', async () => {
		// Provide response
		apiFetchMock.mockImplementation( () => POST_TYPE_RESPONSE );

		await getEntityRecord(
			'root',
			'postType',
			'post'
		)( thunkArgs( { dispatch, registry, resolveSelect } ) );

		// Fetch request should have been issued.
		expect( triggerFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/types/post?context=edit',
			parse: false,
		} );

		// The record should have been received.
		expect( dispatch.receiveEntityRecords ).toHaveBeenCalledWith(
			'root',
			'postType',
			POST_TYPE,
			undefined
		);

		// Locks should have been acquired and released.
		expect( dispatch.__unstableAcquireStoreLock ).toHaveBeenCalledTimes(
			1
		);
		expect( dispatch.__unstableReleaseStoreLock ).toHaveBeenCalledTimes(
			1
		);
	} );

	it( 'accepts a query that overrides default api path', async () => {
		const query = { context: 'view', _envelope: '1' };

		// Provide response
		apiFetchMock.mockImplementation( () => POST_TYPE_RESPONSE );

		await getEntityRecord(
			'root',
			'postType',
			'post',
			query
		)( thunkArgs( { dispatch, registry, resolveSelect } ) );

		// Trigger apiFetch, test that the query is present in the url.
		expect( triggerFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/types/post?context=view&_envelope=1',
			parse: false,
		} );

		// The record should have been received.
		expect( dispatch.receiveEntityRecords ).toHaveBeenCalledWith(
			'root',
			'postType',
			POST_TYPE,
			query
		);

		// Locks should have been acquired and released.
		expect( dispatch.__unstableAcquireStoreLock ).toHaveBeenCalledTimes(
			1
		);
		expect( dispatch.__unstableReleaseStoreLock ).toHaveBeenCalledTimes(
			1
		);
	} );

	it( 'loads entity with sync manager', async () => {
		const POST_RECORD = { id: 1, title: 'Test Post' };
		const POST_RESPONSE = {
			json: () => Promise.resolve( POST_RECORD ),
		};
		const ENTITIES_WITH_SYNC = [
			{
				name: 'post',
				kind: 'postType',
				baseURL: '/wp/v2/posts',
				baseURLParams: { context: 'edit' },
			},
		];

		const resolveSelectWithSync = {
			getEntityConfig: mockEntityConfig( ENTITIES_WITH_SYNC ),
			getEditedEntityRecord: vi.fn(),
		};

		apiFetchMock.mockImplementation( () => POST_RESPONSE );

		await getEntityRecord(
			'postType',
			'post',
			1
		)(
			thunkArgs( {
				dispatch,
				registry,
				resolveSelect: resolveSelectWithSync,
			} )
		);

		// Verify load was called with correct arguments.
		expect( syncManager.load ).toHaveBeenCalledTimes( 1 );
		expect( syncManager.load ).toHaveBeenCalledWith(
			'postType',
			'post',
			1,
			POST_RECORD,
			{
				editRecord: expect.any( Function ),
				getEditedRecord: expect.any( Function ),
				onUndoLevelOpened: expect.any( Function ),
				refetchRecord: expect.any( Function ),
			}
		);
	} );

	it( 'does not load entity with sync manager when it declines the record', async () => {
		const POST_RECORD = { id: 1, title: 'Test Post' };
		const POST_RESPONSE = {
			json: () => Promise.resolve( POST_RECORD ),
		};
		const resolveSelectWithSync = {
			getEntityConfig: mockEntityConfig( [
				{
					name: 'post',
					kind: 'postType',
					baseURL: '/wp/v2/posts',
					baseURLParams: { context: 'edit' },
				},
			] ),
		};
		syncManager.shouldSync = vi.fn( () => false );

		apiFetchMock.mockImplementation( () => POST_RESPONSE );

		await getEntityRecord(
			'postType',
			'post',
			1
		)(
			thunkArgs( {
				dispatch,
				registry,
				resolveSelect: resolveSelectWithSync,
			} )
		);

		expect( syncManager.shouldSync ).toHaveBeenCalledWith(
			'postType',
			'post',
			1
		);
		expect( syncManager.load ).not.toHaveBeenCalled();
	} );

	it( 'does not load entity with sync manager when collaboration is unsupported', async () => {
		const POST_RECORD = { id: 1, title: 'Test Post' };
		const POST_RESPONSE = {
			json: () => Promise.resolve( POST_RECORD ),
		};
		const ENTITIES_WITH_SYNC = [
			{
				name: 'post',
				kind: 'postType',
				baseURL: '/wp/v2/posts',
				baseURLParams: { context: 'edit' },
			},
		];

		const resolveSelectWithSync = {
			getEntityConfig: mockEntityConfig( ENTITIES_WITH_SYNC ),
		};
		const select = {
			isCollaborationSupported: vi.fn( () => false ),
		};

		apiFetchMock.mockImplementation( () => POST_RESPONSE );

		await getEntityRecord(
			'postType',
			'post',
			1
		)(
			thunkArgs( {
				select,
				dispatch,
				registry,
				resolveSelect: resolveSelectWithSync,
			} )
		);

		expect( syncManager.load ).not.toHaveBeenCalled();
		expect( select.isCollaborationSupported ).toHaveBeenCalledTimes( 1 );
		expect( dispatch.receiveEntityRecords ).toHaveBeenCalledWith(
			'postType',
			'post',
			POST_RECORD,
			undefined
		);
	} );

	it( 'notifies core-data when the sync undo manager stack changes', async () => {
		const POST_RECORD = { id: 1, title: 'Test Post' };
		const POST_RESPONSE = {
			json: () => Promise.resolve( POST_RECORD ),
		};
		const ENTITIES_WITH_SYNC = [
			{
				name: 'post',
				kind: 'postType',
				baseURL: '/wp/v2/posts',
				baseURLParams: { context: 'edit' },
			},
		];

		const resolveSelectWithSync = {
			getEntityConfig: mockEntityConfig( ENTITIES_WITH_SYNC ),
			getEditedEntityRecord: vi.fn(),
		};

		apiFetchMock.mockImplementation( () => POST_RESPONSE );

		await getEntityRecord(
			'postType',
			'post',
			1
		)(
			thunkArgs( {
				dispatch,
				registry,
				resolveSelect: resolveSelectWithSync,
			} )
		);

		const handlers = syncManager.load.mock.calls[ 0 ][ 4 ];

		handlers.onUndoLevelOpened();

		expect( dispatch.recordSyncUndoLevel ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'provides transient properties when read/write config is supplied', async () => {
		const POST_RECORD = { id: 1, title: 'Test Post' };
		const POST_RESPONSE = {
			json: () => Promise.resolve( POST_RECORD ),
		};
		const ENTITIES_WITH_SYNC = [
			{
				name: 'post',
				kind: 'postType',
				baseURL: '/wp/v2/posts',
				baseURLParams: { context: 'edit' },
				transientEdits: {
					foo: {
						read: () => 'bar',
					},
				},
			},
		];

		const resolveSelectWithSync = {
			getEntityConfig: mockEntityConfig( ENTITIES_WITH_SYNC ),
			getEditedEntityRecord: vi.fn(),
		};

		apiFetchMock.mockImplementation( () => POST_RESPONSE );

		await getEntityRecord(
			'postType',
			'post',
			1
		)(
			thunkArgs( {
				dispatch,
				registry,
				resolveSelect: resolveSelectWithSync,
			} )
		);

		// Verify load was called with correct arguments.
		expect( syncManager.load ).toHaveBeenCalledTimes( 1 );
		expect( syncManager.load ).toHaveBeenCalledWith(
			'postType',
			'post',
			1,
			{ ...POST_RECORD, foo: 'bar' },
			{
				editRecord: expect.any( Function ),
				getEditedRecord: expect.any( Function ),
				onUndoLevelOpened: expect.any( Function ),
				refetchRecord: expect.any( Function ),
			}
		);
	} );

	it( 'does not load entity when query is present', async () => {
		const POST_RECORD = { id: 1, title: 'Test Post' };
		const POST_RESPONSE = {
			json: () => Promise.resolve( POST_RECORD ),
		};
		const ENTITIES_WITH_SYNC = [
			{
				name: 'post',
				kind: 'postType',
				baseURL: '/wp/v2/posts',
				baseURLParams: { context: 'edit' },
			},
		];

		const resolveSelectWithSync = {
			getEntityConfig: mockEntityConfig( ENTITIES_WITH_SYNC ),
		};

		apiFetchMock.mockImplementation( () => POST_RESPONSE );

		// Call with a query parameter
		await getEntityRecord( 'postType', 'post', 1, { foo: 'bar' } )(
			thunkArgs( {
				dispatch,
				registry,
				resolveSelect: resolveSelectWithSync,
			} )
		);

		expect( syncManager.load ).not.toHaveBeenCalled();
	} );

	it( 'does not load the entity configs without an entity name', async () => {
		const resolveSelectWithoutName = {
			getEntityConfig: mockEntityConfig( ENTITIES ),
		};

		// A block reads a post field without a post type in its context.
		await getEntityRecord(
			'postType',
			undefined as unknown as string
		)(
			thunkArgs( {
				dispatch,
				registry,
				resolveSelect: resolveSelectWithoutName,
			} )
		);

		expect(
			resolveSelectWithoutName.getEntityConfig
		).not.toHaveBeenCalled();
		expect( triggerFetch ).not.toHaveBeenCalled();
	} );

	describe( 'a refetch of a record whose blocks are held as an edit', () => {
		const MENU_ENTITIES = [
			{
				name: 'wp_navigation',
				kind: 'postType',
				baseURL: '/wp/v2/navigation',
				baseURLParams: { context: 'edit' },
				transientEdits: { blocks: true, selection: true },
			},
		];
		const dropEditsAction = {
			type: 'EDIT_ENTITY_RECORD',
			kind: 'postType',
			name: 'wp_navigation',
			recordId: 1,
			edits: { blocks: undefined, selection: undefined },
			meta: { undo: undefined },
		};
		const SAVED_CONTENT = '<!-- wp:test/link {"label":"Home"} /-->';

		beforeAll( () => {
			registerBlockType( 'test/link', {
				apiVersion: 3,
				title: 'Test Link',
				category: 'text',
				attributes: { label: { type: 'string' } },
				save: () => null,
			} );
		} );

		afterAll( () => {
			unregisterBlockType( 'test/link' );
		} );

		async function refetch( {
			storedContent = SAVED_CONTENT,
			storedContentBeforeFetch = storedContent,
			fetchedContent,
			hasUnsavedChanges = false,
			label = 'Home',
		}: {
			storedContent?: string;
			// The stored content when the request goes out, if a save
			// changes it while the request is out.
			storedContentBeforeFetch?: string;
			fetchedContent: string;
			hasUnsavedChanges?: boolean;
			// The label in the blocks held as an edit.
			label?: string;
		} ) {
			let hasFetched = false;
			apiFetchMock.mockImplementation( () => {
				hasFetched = true;
				return {
					json: () =>
						Promise.resolve( {
							id: 1,
							content: { raw: fetchedContent },
						} ),
				};
			} );
			const select = {
				getRawEntityRecord: vi.fn( () => ( {
					id: 1,
					content: hasFetched
						? storedContent
						: storedContentBeforeFetch,
				} ) ),
				getEntityRecordEdits: vi.fn( () => ( {
					blocks: [ createBlock( 'test/link', { label } ) ],
					selection: {},
				} ) ),
				hasEditsForEntityRecord: vi.fn( () => hasUnsavedChanges ),
			};
			await getEntityRecord(
				'postType',
				'wp_navigation',
				1
			)(
				thunkArgs( {
					dispatch,
					registry,
					select,
					resolveSelect: {
						getEntityConfig: mockEntityConfig( MENU_ENTITIES ),
						getEditedEntityRecord: vi.fn(),
					},
				} )
			);
		}

		it( 'drops the blocks when the content changed on the server and nothing is unsaved', async () => {
			await refetch( {
				fetchedContent: SAVED_CONTENT + SAVED_CONTENT,
			} );

			expect( dispatch ).toHaveBeenCalledWith( dropEditsAction );
			// Dropped before the new record arrives, so the editor parses it.
			expect(
				dispatch.mock.invocationCallOrder[
					dispatch.mock.calls.findIndex(
						( [ action ] ) => action?.type === 'EDIT_ENTITY_RECORD'
					)
				]
			).toBeLessThan(
				dispatch.receiveEntityRecords.mock.invocationCallOrder[ 0 ]
			);
		} );

		it( 'keeps the blocks when there are unsaved changes', async () => {
			await refetch( {
				fetchedContent: SAVED_CONTENT + SAVED_CONTENT,
				hasUnsavedChanges: true,
			} );

			expect( dispatch ).not.toHaveBeenCalledWith( dropEditsAction );
		} );

		it( 'keeps the blocks when they hold typing that was not saved', async () => {
			// Typing that continues in the same attribute after a save only
			// changes the blocks, which are a transient edit, so the record
			// doesn't count as changed.
			await refetch( {
				fetchedContent: SAVED_CONTENT + SAVED_CONTENT,
				label: 'Home page',
			} );

			expect( dispatch ).not.toHaveBeenCalledWith( dropEditsAction );
		} );

		it( 'keeps the blocks when a save changed the content while the request was out', async () => {
			// A save that lands while the request is out stores newer content
			// than the response carries.
			const newerContent = '<!-- wp:test/link {"label":"Home page"} /-->';
			await refetch( {
				storedContentBeforeFetch: SAVED_CONTENT,
				storedContent: newerContent,
				fetchedContent: SAVED_CONTENT + SAVED_CONTENT,
				label: 'Home page',
			} );

			expect( dispatch ).not.toHaveBeenCalledWith( dropEditsAction );
		} );

		it( 'keeps the blocks when the content is unchanged', async () => {
			await refetch( {
				fetchedContent: SAVED_CONTENT,
			} );

			expect( dispatch ).not.toHaveBeenCalledWith( dropEditsAction );
		} );
	} );
} );

describe( 'getEntityRecord.shouldInvalidate', () => {
	const receivePage = ( persistedEdits?: Record< string, unknown > ) => ( {
		type: 'RECEIVE_ITEMS',
		kind: 'postType',
		name: 'page',
		items: [ { id: 2 } ],
		persistedEdits,
	} );
	const shouldInvalidateMenus = ( action: unknown ) =>
		getEntityRecord.shouldInvalidate(
			action as Parameters<
				typeof getEntityRecord.shouldInvalidate
			>[ 0 ],
			'postType',
			'wp_navigation'
		);

	it( 'invalidates menus when a page is published', () => {
		expect(
			shouldInvalidateMenus( receivePage( { status: 'publish' } ) )
		).toBe( true );
	} );

	it( 'leaves menus alone when a page is fetched or saved without publishing', () => {
		expect( shouldInvalidateMenus( receivePage() ) ).toBe( false );
		expect(
			shouldInvalidateMenus( receivePage( { status: 'draft' } ) )
		).toBe( false );
		expect(
			shouldInvalidateMenus( receivePage( { title: 'Renamed' } ) )
		).toBe( false );
	} );

	it( 'leaves menus alone when another post type is published', () => {
		expect(
			shouldInvalidateMenus( {
				...receivePage( { status: 'publish' } ),
				name: 'post',
			} )
		).toBe( false );
	} );
} );

describe( 'getEntityRecords', () => {
	const POST_TYPES = {
		post: { slug: 'post' },
		page: { slug: 'page', id: 2 },
	};
	const ENTITIES = [
		{
			name: 'postType',
			kind: 'root',
			baseURL: '/wp/v2/types',
			baseURLParams: { context: 'edit' },
		},
		{
			name: 'postType',
			kind: 'root',
			baseURL: '/wp/v2/types',
			baseURLParams: { context: 'edit' },
		},
		{
			name: 'post',
			kind: 'postType',
			baseURL: '/wp/v2/posts',
			baseURLParams: { context: 'edit' },
		},
		{
			name: 'attachment',
			kind: 'postType',
			supportsPagination: true,
		},
	];
	const registry = { batch: ( callback: () => void ) => callback() };
	const resolveSelect = { getEntityConfig: mockEntityConfig( ENTITIES ) };

	beforeEach( async () => {
		apiFetchMock.mockReset();
	} );

	it( 'dispatches the requested post type', async () => {
		const dispatch = Object.assign( vi.fn(), {
			receiveEntityRecords: vi.fn(),
			__unstableAcquireStoreLock: vi.fn(),
			__unstableReleaseStoreLock: vi.fn(),
		} );

		// Provide response
		apiFetchMock.mockImplementation( () => POST_TYPES );

		await getEntityRecords(
			'root',
			'postType'
		)( thunkArgs( { dispatch, registry, resolveSelect } ) );

		// Fetch request should have been issued.
		expect( triggerFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/types?context=edit',
		} );

		// The record should have been received.
		expect( dispatch.receiveEntityRecords ).toHaveBeenCalledWith(
			'root',
			'postType',
			Object.values( POST_TYPES ),
			{},
			false,
			undefined,
			{ totalItems: 2, totalPages: 1 }
		);
	} );

	it( 'Uses state locks', async () => {
		const dispatch = Object.assign( vi.fn(), {
			receiveEntityRecords: vi.fn(),
			__unstableAcquireStoreLock: vi.fn(),
			__unstableReleaseStoreLock: vi.fn(),
		} );

		// Provide response
		apiFetchMock.mockImplementation( () => POST_TYPES );

		await getEntityRecords(
			'root',
			'postType'
		)( thunkArgs( { dispatch, registry, resolveSelect } ) );

		// Fetch request should have been issued.
		expect( triggerFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/types?context=edit',
		} );

		// The record should have been received.
		expect( dispatch.__unstableAcquireStoreLock ).toHaveBeenCalledWith(
			'core',
			[ 'entities', 'records', 'root', 'postType' ],
			{ exclusive: false }
		);
		expect( dispatch.__unstableReleaseStoreLock ).toHaveBeenCalledTimes(
			1
		);
	} );

	it( 'marks specific entity records as resolved', async () => {
		const finishResolutions = vi.fn();
		const dispatch = Object.assign( vi.fn(), {
			receiveEntityRecords: vi.fn(),
			receiveUserPermissions: vi.fn(),
			__unstableAcquireStoreLock: vi.fn(),
			__unstableReleaseStoreLock: vi.fn(),
			finishResolutions,
		} );

		// Provide response
		apiFetchMock.mockImplementation( () => POST_TYPES );

		await getEntityRecords(
			'root',
			'postType'
		)( thunkArgs( { dispatch, registry, resolveSelect } ) );

		// Fetch request should have been issued.
		expect( triggerFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/types?context=edit',
		} );

		// The record should have been received.
		expect( finishResolutions ).toHaveBeenCalledWith( 'getEntityRecord', [
			[ ENTITIES[ 1 ].kind, ENTITIES[ 1 ].name, 2, undefined ],
		] );
	} );

	it( 'caches permissions and marks entity records as resolved when using _fields', async () => {
		const finishResolutions = vi.fn();
		const dispatch = Object.assign( vi.fn(), {
			receiveEntityRecords: vi.fn(),
			receiveUserPermissions: vi.fn(),
			__unstableAcquireStoreLock: vi.fn(),
			__unstableReleaseStoreLock: vi.fn(),
			finishResolutions,
		} );

		// Provide response with _links structure
		const postsWithLinks = [
			{
				id: 1,
				title: 'Hello World',
				slug: 'hello-world',
				_links: {
					self: [
						{
							targetHints: {
								allow: [ 'GET', 'POST', 'PUT', 'DELETE' ],
							},
						},
					],
				},
			},
		];

		apiFetchMock.mockImplementation( () => postsWithLinks );

		await getEntityRecords( 'postType', 'post', {
			_fields: Object.keys( postsWithLinks[ 0 ] ).join( ',' ),
		} )(
			thunkArgs( {
				dispatch,
				registry,
				resolveSelect,
			} )
		);

		// Permissions should have been cached. `canUser` is keyed by the
		// resource, so one entry covers all four actions.
		expect( dispatch.receiveUserPermissions ).toHaveBeenCalled();
		expect( finishResolutions ).toHaveBeenCalledWith( 'canUser', [
			[ { kind: 'postType', name: 'post', id: 1 } ],
		] );
		expect( finishResolutions ).toHaveBeenCalledWith(
			'getEntityRecord',
			expect.any( Array )
		);
	} );

	it( 'does not cache permissions when _links field is missing from response', async () => {
		const finishResolutions = vi.fn();
		const dispatch = Object.assign( vi.fn(), {
			receiveEntityRecords: vi.fn(),
			receiveUserPermissions: vi.fn(),
			__unstableAcquireStoreLock: vi.fn(),
			__unstableReleaseStoreLock: vi.fn(),
			finishResolutions,
		} );

		// Provide response without _links structure
		const postsWithoutLinks = [
			{
				id: 1,
				title: 'Hello World',
				slug: 'hello-world',
			},
		];

		apiFetchMock.mockImplementation( () => postsWithoutLinks );

		await getEntityRecords( 'postType', 'post', {
			_fields: Object.keys( postsWithoutLinks[ 0 ] ).join( ',' ),
		} )(
			thunkArgs( {
				dispatch,
				registry,
				resolveSelect,
			} )
		);

		// Permissions should NOT have been cached
		expect( dispatch.receiveUserPermissions ).not.toHaveBeenCalled();
		expect( finishResolutions ).not.toHaveBeenCalledWith(
			'canUser',
			expect.any( Array )
		);
		expect( finishResolutions ).toHaveBeenCalledWith(
			'getEntityRecord',
			expect.any( Array )
		);
	} );

	it( 'provides pagination metadata and progressive loading during intermediate results fetching', async () => {
		const dispatch = Object.assign( vi.fn(), {
			receiveEntityRecords: vi.fn(),
			__unstableAcquireStoreLock: vi.fn(),
			__unstableReleaseStoreLock: vi.fn(),
			finishResolutions: vi.fn(),
		} );

		const mockPages = [
			[ { id: 1 }, { id: 2 } ],
			[ { id: 3 }, { id: 4 } ],
			[ { id: 5 } ],
		];

		let callCount = 0;
		apiFetchMock.mockImplementation( () => {
			const data = mockPages[ callCount % mockPages.length ];
			callCount++;
			return Promise.resolve( {
				json: () => Promise.resolve( data ),
				headers: new Map( [
					[ 'X-WP-Total', '5' ],
					[ 'X-WP-TotalPages', '3' ],
				] ),
			} );
		} );

		await getEntityRecords( 'postType', 'attachment', {
			per_page: -1,
			[ RECEIVE_INTERMEDIATE_RESULTS ]: true,
		} )( thunkArgs( { dispatch, registry, resolveSelect } ) );

		// 3 calls for intermediate results (one per page), plus 1 final call with complete records
		expect( dispatch.receiveEntityRecords ).toHaveBeenCalledTimes( 4 );

		// Check that the first call already includes pagination metadata
		expect( dispatch.receiveEntityRecords ).toHaveBeenCalledWith(
			'postType',
			'attachment',
			expect.any( Array ),
			{ per_page: -1, [ RECEIVE_INTERMEDIATE_RESULTS ]: true },
			false,
			undefined,
			expect.objectContaining( { totalItems: 5, totalPages: 1 } )
		);

		// Check that all calls include pagination metadata
		dispatch.receiveEntityRecords.mock.calls.forEach( ( call ) => {
			// 7th parameter is the pagination metadata
			expect( call[ 6 ] ).toEqual(
				expect.objectContaining( { totalItems: 5, totalPages: 1 } )
			);
		} );

		// Should process all the data from the 3 mock pages (2+2+1=5 records total)
		expect( dispatch.receiveEntityRecords ).toHaveBeenLastCalledWith(
			'postType',
			'attachment',
			expect.arrayContaining( [
				expect.objectContaining( { id: 1 } ),
				expect.objectContaining( { id: 2 } ),
				expect.objectContaining( { id: 3 } ),
				expect.objectContaining( { id: 4 } ),
				expect.objectContaining( { id: 5 } ),
			] ),
			{ per_page: -1, [ RECEIVE_INTERMEDIATE_RESULTS ]: true },
			false,
			undefined,
			expect.objectContaining( { totalItems: 5, totalPages: 1 } )
		);
	} );
} );

describe( 'taxonomy pagination', () => {
	const registry = { batch: ( callback: () => void ) => callback() };
	let dispatch: DispatchMock<
			| 'receiveEntityRecords'
			| '__unstableAcquireStoreLock'
			| '__unstableReleaseStoreLock'
		>,
		loadedTaxonomyEntities: Array< EntityConfig >;

	beforeEach( async () => {
		dispatch = Object.assign( vi.fn(), {
			receiveEntityRecords: vi.fn(),
			__unstableAcquireStoreLock: vi.fn().mockResolvedValue( 'lock' ),
			__unstableReleaseStoreLock: vi.fn(),
		} );
		apiFetchMock.mockReset();

		const mockTaxonomyConfig = {
			category: {
				name: 'Categories',
				rest_base: 'categories',
			},
		};

		apiFetchMock.mockResolvedValueOnce( mockTaxonomyConfig );

		const { additionalEntityConfigLoaders } = await import( '../entities' );
		const taxonomyLoader = additionalEntityConfigLoaders.find(
			( loader ) => loader.kind === 'taxonomy'
		);
		// The taxonomy loader is registered.
		loadedTaxonomyEntities = await taxonomyLoader!.loadEntities();
	} );

	it( 'should make paginated API calls with parse: false', async () => {
		const resolveSelect = {
			getEntityConfig: mockEntityConfig( loadedTaxonomyEntities ),
		};

		apiFetchMock.mockResolvedValueOnce( [
			{ id: 1, name: 'Category 1' },
			{ id: 2, name: 'Category 2' },
		] );

		await getEntityRecords( 'taxonomy', 'category', {
			per_page: 2,
			page: 1,
		} )( thunkArgs( { dispatch, registry, resolveSelect } ) );

		expect( triggerFetch ).toHaveBeenLastCalledWith( {
			path: '/wp/v2/categories?context=edit&per_page=2&page=1',
			parse: false,
		} );
	} );

	it( 'should extract pagination metadata from headers', async () => {
		const resolveSelect = {
			getEntityConfig: mockEntityConfig( loadedTaxonomyEntities ),
		};

		const mockResponse = {
			json: () =>
				Promise.resolve( [
					{ id: 1, name: 'Category 1' },
					{ id: 2, name: 'Category 2' },
				] ),
			headers: {
				get: vi.fn( ( header ) => {
					if ( header === 'X-WP-Total' ) {
						return '10';
					}
					if ( header === 'X-WP-TotalPages' ) {
						return '5';
					}
					return null;
				} ),
			},
		};

		apiFetchMock.mockResolvedValueOnce( mockResponse );

		await getEntityRecords( 'taxonomy', 'category', {
			per_page: 2,
			page: 1,
		} )( thunkArgs( { dispatch, registry, resolveSelect } ) );

		expect( dispatch.receiveEntityRecords ).toHaveBeenCalledWith(
			'taxonomy',
			'category',
			[
				{ id: 1, name: 'Category 1' },
				{ id: 2, name: 'Category 2' },
			],
			{ per_page: 2, page: 1 },
			false,
			undefined,
			{ totalItems: 10, totalPages: 5 }
		);
	} );
} );

describe( 'getEmbedPreview', () => {
	const SUCCESSFUL_EMBED_RESPONSE = { data: '<p>some html</p>' };
	const UNEMBEDDABLE_RESPONSE = false;
	const EMBEDDABLE_URL = 'http://twitter.com/notnownikki';
	const UNEMBEDDABLE_URL = 'http://example.com/';

	it( 'yields with fetched embed preview', async () => {
		const dispatch = Object.assign( vi.fn(), {
			receiveEmbedPreview: vi.fn(),
		} );

		// Provide response
		apiFetchMock.mockResolvedValue( SUCCESSFUL_EMBED_RESPONSE );

		await getEmbedPreview( EMBEDDABLE_URL )( thunkArgs( { dispatch } ) );

		expect( dispatch.receiveEmbedPreview ).toHaveBeenCalledWith(
			EMBEDDABLE_URL,
			SUCCESSFUL_EMBED_RESPONSE
		);
	} );

	it( 'yields false if the URL cannot be embedded', async () => {
		const dispatch = Object.assign( vi.fn(), {
			receiveEmbedPreview: vi.fn(),
		} );

		// Provide response
		apiFetchMock.mockRejectedValue( { status: 404 } );

		await getEmbedPreview( UNEMBEDDABLE_URL )( thunkArgs( { dispatch } ) );

		expect( dispatch.receiveEmbedPreview ).toHaveBeenCalledWith(
			UNEMBEDDABLE_URL,
			UNEMBEDDABLE_RESPONSE
		);
	} );
} );

describe( 'canUser', () => {
	const ENTITIES = [
		{
			name: 'attachment',
			kind: 'postType',
			baseURL: '/wp/v2/media',
			baseURLParams: { context: 'edit' },
		},
		{
			name: 'wp_block',
			kind: 'postType',
			baseURL: '/wp/v2/blocks',
			baseURLParams: { context: 'edit' },
		},
	];
	const resolveSelect = { getEntityConfig: mockEntityConfig( ENTITIES ) };

	let dispatch: DispatchMock< 'receiveUserPermissions' >;
	beforeEach( async () => {
		dispatch = Object.assign( vi.fn(), {
			receiveUserPermissions: vi.fn(),
		} );
		apiFetchMock.mockReset();
	} );

	it( 'drops the action from the resolution args', () => {
		expect( canUser.getResolutionArgs( 'create', 'media', 123 ) ).toEqual( [
			'media',
			123,
		] );
	} );

	it( 'does nothing when there is an API error', async () => {
		apiFetchMock.mockImplementation( () =>
			Promise.reject( { status: 404 } )
		);

		await canUser( 'media' )( thunkArgs( { dispatch, resolveSelect } ) );
		await canUser( { kind: 'postType', name: 'attachment' } )(
			thunkArgs( {
				dispatch,
				resolveSelect,
			} )
		);

		expect( triggerFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/media',
			method: 'OPTIONS',
			parse: false,
		} );

		expect( dispatch.receiveUserPermissions ).not.toHaveBeenCalled();
	} );

	it( 'receives false when the allow header is missing', async () => {
		apiFetchMock.mockImplementation( () => ( {
			headers: new Map(),
		} ) );

		await canUser( 'media' )( thunkArgs( { dispatch, resolveSelect } ) );

		expect( dispatch.receiveUserPermissions ).toHaveBeenCalledWith( {
			'create/media': false,
			'read/media': false,
			'update/media': false,
			'delete/media': false,
		} );
	} );

	it( 'throws an error when an entity resource object is malformed', async () => {
		await expect(
			canUser(
				// @ts-expect-error Tests the error for a resource without a kind.
				{ name: 'wp_block' }
			)(
				thunkArgs( {
					dispatch,
					resolveSelect,
				} )
			)
		).rejects.toThrow( 'The entity resource object is not valid.' );
	} );

	it( 'receives false when the user is not allowed to perform an action', async () => {
		apiFetchMock.mockImplementation( () => ( {
			headers: new Map( [ [ 'allow', 'GET' ] ] ),
		} ) );

		await canUser( 'media' )( thunkArgs( { dispatch, resolveSelect } ) );

		expect( triggerFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/media',
			method: 'OPTIONS',
			parse: false,
		} );

		expect( dispatch.receiveUserPermissions ).toHaveBeenCalledWith( {
			'create/media': false,
			'read/media': true,
			'update/media': false,
			'delete/media': false,
		} );
	} );

	it( 'receives false when the user is not allowed to perform an action on entities', async () => {
		apiFetchMock.mockImplementation( () => ( {
			headers: new Map( [ [ 'allow', 'GET' ] ] ),
		} ) );

		await canUser( { kind: 'postType', name: 'attachment' } )(
			thunkArgs( {
				dispatch,
				resolveSelect,
			} )
		);

		expect( triggerFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/media',
			method: 'OPTIONS',
			parse: false,
		} );

		expect( dispatch.receiveUserPermissions ).toHaveBeenCalledWith(
			expect.objectContaining( { 'create/postType/attachment': false } )
		);
	} );

	it( 'receives true when the user is allowed to perform an action', async () => {
		apiFetchMock.mockImplementation( () => ( {
			headers: new Map( [ [ 'allow', 'POST, GET, PUT, DELETE' ] ] ),
		} ) );

		await canUser( 'media' )( thunkArgs( { dispatch, resolveSelect } ) );

		expect( triggerFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/media',
			method: 'OPTIONS',
			parse: false,
		} );

		expect( dispatch.receiveUserPermissions ).toHaveBeenCalledWith(
			expect.objectContaining( { 'create/media': true } )
		);
	} );

	it( 'receives true when the user is allowed to perform an action on entities', async () => {
		apiFetchMock.mockImplementation( () => ( {
			headers: new Map( [ [ 'allow', 'POST, GET, PUT, DELETE' ] ] ),
		} ) );

		await canUser( { kind: 'postType', name: 'attachment' } )(
			thunkArgs( {
				dispatch,
				resolveSelect,
			} )
		);

		expect( triggerFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/media',
			method: 'OPTIONS',
			parse: false,
		} );

		expect( dispatch.receiveUserPermissions ).toHaveBeenCalledWith(
			expect.objectContaining( { 'create/postType/attachment': true } )
		);
	} );

	it( 'receives true when the user is allowed to perform an action on a specific resource', async () => {
		apiFetchMock.mockImplementation( () => ( {
			headers: new Map( [ [ 'allow', 'POST, GET, PUT, DELETE' ] ] ),
		} ) );

		await canUser(
			'blocks',
			123
		)( thunkArgs( { dispatch, resolveSelect } ) );

		expect( triggerFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/blocks/123',
			method: 'OPTIONS',
			parse: false,
		} );

		expect( dispatch.receiveUserPermissions ).toHaveBeenCalledWith(
			expect.objectContaining( { 'create/blocks/123': true } )
		);
	} );

	it( 'receives true when the user is allowed to perform an action on a specific entity', async () => {
		apiFetchMock.mockImplementation( () => ( {
			headers: new Map( [ [ 'allow', 'POST, GET, PUT, DELETE' ] ] ),
		} ) );

		await canUser( {
			kind: 'postType',
			name: 'wp_block',
			id: 123,
		} )( thunkArgs( { dispatch, resolveSelect } ) );

		expect( triggerFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/blocks/123',
			method: 'OPTIONS',
			parse: false,
		} );

		expect( dispatch.receiveUserPermissions ).toHaveBeenCalledWith(
			expect.objectContaining( { 'create/postType/wp_block/123': true } )
		);
	} );

	it( 'receives every action permission from a single request', async () => {
		apiFetchMock.mockImplementation( () => ( {
			headers: new Map( [ [ 'allow', 'POST, GET' ] ] ),
		} ) );

		await canUser( 'blocks' )( thunkArgs( { dispatch, resolveSelect } ) );

		expect( triggerFetch ).toHaveBeenCalledTimes( 1 );

		expect( dispatch.receiveUserPermissions ).toHaveBeenCalledWith( {
			'create/blocks': true,
			'read/blocks': true,
			'update/blocks': false,
			'delete/blocks': false,
		} );
	} );
} );

describe( 'getAutosaves', () => {
	const SUCCESSFUL_RESPONSE = [
		{
			title: 'test title',
			excerpt: 'test excerpt',
			content: 'test content',
		},
	];

	beforeEach( async () => {
		apiFetchMock.mockReset();
	} );

	it( 'yields with fetched autosaves', async () => {
		const postType = 'post';
		const postId = 1;
		const restBase = 'posts';
		const postEntityConfig = {
			rest_base: restBase,
			supports: { autosave: true },
		};

		apiFetchMock.mockImplementation( () => SUCCESSFUL_RESPONSE );
		const dispatch = Object.assign( vi.fn(), {
			receiveAutosaves: vi.fn(),
		} );
		const resolveSelect = Object.assign( vi.fn(), {
			getPostType: vi.fn( () => postEntityConfig ),
		} );
		await getAutosaves(
			postType,
			postId
		)( thunkArgs( { dispatch, resolveSelect } ) );

		expect( triggerFetch ).toHaveBeenCalledWith( {
			path: `/wp/v2/${ restBase }/${ postId }/autosaves?context=edit`,
		} );
		expect( dispatch.receiveAutosaves ).toHaveBeenCalledWith(
			1,
			SUCCESSFUL_RESPONSE
		);
	} );

	it( 'yields undefined if no autosaves exist for the post', async () => {
		const postType = 'post';
		const postId = 1;
		const restBase = 'posts';
		const postEntityConfig = {
			rest_base: restBase,
			supports: { autosave: true },
		};

		apiFetchMock.mockImplementation( () => [] );
		const dispatch = Object.assign( vi.fn(), {
			receiveAutosaves: vi.fn(),
		} );
		const resolveSelect = Object.assign( vi.fn(), {
			getPostType: vi.fn( () => postEntityConfig ),
		} );
		await getAutosaves(
			postType,
			postId
		)( thunkArgs( { dispatch, resolveSelect } ) );

		expect( triggerFetch ).toHaveBeenCalledWith( {
			path: `/wp/v2/${ restBase }/${ postId }/autosaves?context=edit`,
		} );
		expect( dispatch.receiveAutosaves ).not.toHaveBeenCalled();
	} );
} );

describe( 'getCurrentUser', () => {
	const SUCCESSFUL_RESPONSE = {
		id: 1,
	};

	it( 'yields with fetched user', async () => {
		const dispatch = Object.assign( vi.fn(), {
			receiveCurrentUser: vi.fn(),
		} );

		// Provide response
		apiFetchMock.mockResolvedValue( SUCCESSFUL_RESPONSE );

		await getCurrentUser()( thunkArgs( { dispatch } ) );

		expect( dispatch.receiveCurrentUser ).toHaveBeenCalledWith(
			SUCCESSFUL_RESPONSE
		);
	} );
} );

describe( 'getFieldsConfig', () => {
	it( 'requests the fields of the entity and receives them', async () => {
		const config = {
			kind: 'postType',
			name: 'page',
			fields: [ { id: 'author' } ],
			script_modules: [],
		};
		const dispatch = Object.assign( vi.fn(), {
			receiveFieldsConfig: vi.fn(),
		} );
		apiFetchMock.mockResolvedValue( config );

		await getFieldsConfig(
			'postType',
			'page'
		)( thunkArgs( { dispatch } ) );

		expect( triggerFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/entity-fields?kind=postType&name=page',
		} );
		expect( dispatch.receiveFieldsConfig ).toHaveBeenCalledWith(
			'postType',
			'page',
			config
		);
	} );

	it( 'rejects without receiving anything when the request fails', async () => {
		const dispatch = Object.assign( vi.fn(), {
			receiveFieldsConfig: vi.fn(),
		} );
		const error = { code: 'rest_forbidden', message: 'Forbidden.' };
		apiFetchMock.mockRejectedValue( error );

		await expect(
			getFieldsConfig( 'postType', 'page' )( thunkArgs( { dispatch } ) )
		).rejects.toBe( error );
		expect( dispatch.receiveFieldsConfig ).not.toHaveBeenCalled();
	} );
} );

describe( 'getEntityActionsConfig', () => {
	it( 'requests the actions of the entity and receives them', async () => {
		const config = {
			kind: 'postType',
			name: 'page',
			actions: [ { id: 'rename-post' } ],
			script_modules: [],
		};
		const dispatch = Object.assign( vi.fn(), {
			receiveEntityActionsConfig: vi.fn(),
		} );
		apiFetchMock.mockResolvedValue( config );

		await getEntityActionsConfig(
			'postType',
			'page'
		)( thunkArgs( { dispatch } ) );

		expect( triggerFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/entity-actions?kind=postType&name=page',
		} );
		expect( dispatch.receiveEntityActionsConfig ).toHaveBeenCalledWith(
			'postType',
			'page',
			config
		);
	} );

	it( 'rejects without receiving anything when the request fails', async () => {
		const dispatch = Object.assign( vi.fn(), {
			receiveEntityActionsConfig: vi.fn(),
		} );
		const error = { code: 'rest_forbidden', message: 'Forbidden.' };
		apiFetchMock.mockRejectedValue( error );

		await expect(
			getEntityActionsConfig(
				'postType',
				'page'
			)( thunkArgs( { dispatch } ) )
		).rejects.toBe( error );
		expect( dispatch.receiveEntityActionsConfig ).not.toHaveBeenCalled();
	} );
} );

describe( 'getViewConfig', () => {
	const config = { default_view: { type: 'table' }, form: { fields: [] } };

	it.each( [
		{
			description: 'the full config without options',
			options: undefined,
			path: '/wp/v2/view-config?kind=postType&name=page',
		},
		{
			description: 'a subset given as a comma-separated string',
			options: { fields: 'default_view,form' },
			path: '/wp/v2/view-config?kind=postType&name=page&_fields=default_view%2Cform',
		},
		{
			description: 'a subset given as an array',
			options: { fields: [ 'default_view', 'form' ] },
			path: '/wp/v2/view-config?kind=postType&name=page&_fields=default_view%2Cform',
		},
	] )( 'requests $description', async ( { options, path } ) => {
		const dispatch = Object.assign( vi.fn(), {
			receiveViewConfig: vi.fn(),
		} );
		apiFetchMock.mockResolvedValue( config );

		await getViewConfig(
			'postType',
			'page',
			options
		)( thunkArgs( { dispatch } ) );

		expect( triggerFetch ).toHaveBeenCalledWith( { path } );
		expect( dispatch.receiveViewConfig ).toHaveBeenCalledWith(
			'postType',
			'page',
			config
		);
	} );
} );
