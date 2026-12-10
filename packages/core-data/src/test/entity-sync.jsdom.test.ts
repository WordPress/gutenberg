import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import apiFetch from '@wordpress/api-fetch';
import warning from '@wordpress/warning';
import {
	deleteEntityRecord,
	editEntityRecord,
	saveEntityRecord,
} from '../actions';
import {
	getEntitySyncManager,
	registerEntitySyncManager,
} from '../entity-sync';
import type { EntitySyncUndoHistory } from '../entity-sync';
import { setCollaborationSupported } from '../private-actions';
import { getUndoManager } from '../private-selectors';
import { getEntityRecord, getEntityRecords } from '../resolvers';
import { hasRedo, hasUndo } from '../selectors';
import type { State } from '../selectors';
import type { CoreDataThunkArgs } from '../private-types';

vi.mock( import( '@wordpress/api-fetch' ) );
vi.mock( import( '@wordpress/warning' ) );

// The tests stub REST responses and errors in place of typed requests.
const apiFetchMock = apiFetch as unknown as Mock;

// A mocked `dispatch`, with the action creators the tests check.
type DispatchMock< Action extends string > = Mock & Record< Action, Mock >;

// The fake records every interface call, so its members are mocks.
type FakeManager = Record<
	| 'shouldSync'
	| 'load'
	| 'loadCollection'
	| 'applyEditBatch'
	| 'beforeSave'
	| 'afterSave'
	| 'unload'
	| 'unloadAll',
	Mock
> & { undoHistory: EntitySyncUndoHistory | undefined };

/**
 * Types the mocks a thunk runs with, which provide only what it uses.
 *
 * @param args The mocked thunk arguments.
 */
function thunkArgs( args: Record< string, unknown > ): CoreDataThunkArgs {
	return args as unknown as CoreDataThunkArgs;
}

/**
 * A fake manager that records every interface call.
 *
 * @return The manager.
 */
function createFakeManager(): FakeManager {
	return {
		shouldSync: vi.fn( () => true ),
		load: vi.fn(),
		loadCollection: vi.fn(),
		applyEditBatch: vi.fn(),
		beforeSave: vi.fn(),
		afterSave: vi.fn(),
		unload: vi.fn(),
		unloadAll: vi.fn(),
		undoHistory: undefined,
	};
}

const POST_ENTITY = {
	name: 'post',
	kind: 'postType',
	baseURL: '/wp/v2/posts',
	baseURLParams: { context: 'edit' },
	mergedEdits: { meta: true },
};

describe( 'registerEntitySyncManager', () => {
	let unregister: ( () => void ) | undefined;

	afterEach( () => {
		unregister?.();
		unregister = undefined;
		vi.mocked( warning ).mockReset();
	} );

	it( 'registers a manager and unregisters it again', () => {
		const manager = createFakeManager();

		expect( getEntitySyncManager() ).toBeUndefined();

		unregister = registerEntitySyncManager( manager );

		expect( getEntitySyncManager() ).toBe( manager );

		unregister();

		expect( getEntitySyncManager() ).toBeUndefined();
	} );

	it( 'keeps the earlier manager and warns when a second one registers', () => {
		const first = createFakeManager();
		const second = createFakeManager();
		unregister = registerEntitySyncManager( first );
		const unregisterSecond = registerEntitySyncManager( second );

		expect( warning ).toHaveBeenCalledTimes( 1 );
		expect( getEntitySyncManager() ).toBe( first );

		// The ignored registration's unregister function does nothing.
		unregisterSecond();

		expect( getEntitySyncManager() ).toBe( first );
	} );

	it( 'accepts a new manager after the earlier one unregisters', () => {
		const first = createFakeManager();
		const second = createFakeManager();
		const unregisterFirst = registerEntitySyncManager( first );

		unregisterFirst();
		unregister = registerEntitySyncManager( second );

		expect( warning ).not.toHaveBeenCalled();
		expect( getEntitySyncManager() ).toBe( second );
	} );

	it( 'does not warn when the same manager registers again', () => {
		const manager = createFakeManager();
		registerEntitySyncManager( manager );
		unregister = registerEntitySyncManager( manager );

		expect( warning ).not.toHaveBeenCalled();
	} );
} );

describe( 'the entity sync interface', () => {
	let manager: FakeManager;
	let unregister: () => void;
	let dispatch: DispatchMock<
		| 'receiveEntityRecords'
		| 'receiveAutosaves'
		| 'receiveUserPermissions'
		| 'finishResolutions'
		| '__unstableAcquireStoreLock'
		| '__unstableReleaseStoreLock'
		| 'recordSyncUndoLevel'
	>;

	beforeEach( () => {
		manager = createFakeManager();
		unregister = registerEntitySyncManager( manager );
		dispatch = Object.assign( vi.fn(), {
			receiveEntityRecords: vi.fn(),
			receiveAutosaves: vi.fn(),
			receiveUserPermissions: vi.fn(),
			finishResolutions: vi.fn(),
			__unstableAcquireStoreLock: vi.fn(),
			__unstableReleaseStoreLock: vi.fn(),
			recordSyncUndoLevel: vi.fn(),
		} );
		apiFetchMock.mockReset();
	} );

	afterEach( () => {
		unregister();
	} );

	describe( 'getEntityRecord', () => {
		const registry = { batch: ( callback: () => void ) => callback() };
		const POST_RECORD = { id: 1, title: 'Test Post' };
		const resolveSelect = {
			getEntityConfig: vi.fn( () => POST_ENTITY ),
			getEditedEntityRecord: vi.fn( () =>
				Promise.resolve( { ...POST_RECORD, title: 'Edited' } )
			),
		};

		beforeEach( () => {
			apiFetchMock.mockImplementation( () => ( {
				json: () => Promise.resolve( POST_RECORD ),
			} ) );
		} );

		it( 'loads a numeric-id record once with the interface handlers', async () => {
			await getEntityRecord(
				'postType',
				'post',
				1
			)( thunkArgs( { dispatch, registry, resolveSelect } ) );

			expect( manager.shouldSync ).toHaveBeenCalledWith(
				'postType',
				'post',
				1
			);
			expect( manager.load ).toHaveBeenCalledTimes( 1 );
			expect( manager.load ).toHaveBeenCalledWith(
				'postType',
				'post',
				1,
				POST_RECORD,
				{
					editRecord: expect.any( Function ),
					getEditedRecord: expect.any( Function ),
					refetchRecord: expect.any( Function ),
					onUndoLevelOpened: expect.any( Function ),
				}
			);
		} );

		it( 'does not load records with a query, a string id, or when shouldSync declines', async () => {
			await getEntityRecord( 'postType', 'post', 1, { context: 'view' } )(
				thunkArgs( { dispatch, registry, resolveSelect } )
			);
			await getEntityRecord(
				'postType',
				'post',
				'hello-world'
			)( thunkArgs( { dispatch, registry, resolveSelect } ) );

			manager.shouldSync.mockReturnValue( false );
			await getEntityRecord(
				'postType',
				'post',
				1
			)( thunkArgs( { dispatch, registry, resolveSelect } ) );

			expect( manager.load ).not.toHaveBeenCalled();
		} );

		it( 'lets the manager edit the record without touching undo history', async () => {
			await getEntityRecord(
				'postType',
				'post',
				1
			)( thunkArgs( { dispatch, registry, resolveSelect } ) );

			const handlers = manager.load.mock.calls[ 0 ][ 4 ];

			handlers.editRecord( {} );
			expect( dispatch ).not.toHaveBeenCalled();

			handlers.editRecord( { title: 'Remote' }, { undoIgnore: true } );
			expect( dispatch ).toHaveBeenCalledWith( {
				type: 'EDIT_ENTITY_RECORD',
				kind: 'postType',
				name: 'post',
				recordId: 1,
				edits: { title: 'Remote' },
				meta: { undo: undefined },
				options: { undoIgnore: true },
			} );

			await expect( handlers.getEditedRecord() ).resolves.toEqual( {
				...POST_RECORD,
				title: 'Edited',
			} );

			handlers.onUndoLevelOpened();
			expect( dispatch.recordSyncUndoLevel ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'refetches the record on request', async () => {
			await getEntityRecord(
				'postType',
				'post',
				1
			)( thunkArgs( { dispatch, registry, resolveSelect } ) );

			const handlers = manager.load.mock.calls[ 0 ][ 4 ];
			const REFETCHED = { id: 1, title: 'Refetched' };
			apiFetchMock.mockImplementation( () => REFETCHED );

			await handlers.refetchRecord();

			expect( apiFetch ).toHaveBeenLastCalledWith( {
				path: '/wp/v2/posts/1?context=edit',
				parse: true,
			} );
			expect( dispatch.receiveEntityRecords ).toHaveBeenLastCalledWith(
				'postType',
				'post',
				REFETCHED,
				undefined
			);
		} );

		it( 'does nothing when no manager is registered', async () => {
			unregister();

			await getEntityRecord(
				'postType',
				'post',
				1
			)( thunkArgs( { dispatch, registry, resolveSelect } ) );

			expect( manager.load ).not.toHaveBeenCalled();
			expect( dispatch.receiveEntityRecords ).toHaveBeenCalledWith(
				'postType',
				'post',
				POST_RECORD,
				undefined
			);
		} );
	} );

	describe( 'getEntityRecords', () => {
		const registry = { batch: ( callback: () => void ) => callback() };
		const resolveSelect = {
			getEntityConfig: vi.fn( () => POST_ENTITY ),
		};

		it( 'loads the collection when the whole collection is requested', async () => {
			apiFetchMock.mockImplementation( () => ( {} ) );

			await getEntityRecords( 'postType', 'post', { per_page: -1 } )(
				thunkArgs( {
					dispatch,
					registry,
					resolveSelect,
				} )
			);

			expect( manager.loadCollection ).toHaveBeenCalledWith(
				'postType',
				'post',
				{ refetchRecords: expect.any( Function ) }
			);
		} );

		it( 'does not load the collection for a page of records', async () => {
			apiFetchMock.mockImplementation( () => ( {} ) );

			await getEntityRecords( 'postType', 'post', { per_page: 10 } )(
				thunkArgs( {
					dispatch,
					registry,
					resolveSelect,
				} )
			);

			expect( manager.loadCollection ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'editEntityRecord', () => {
		const select = {
			getEntityConfig: () => POST_ENTITY,
			getRawEntityRecord: () => ( { id: 1, title: 'Initial' } ),
			getEditedEntityRecord: () => ( { id: 1, title: 'Initial' } ),
			getUndoManager: () => ( {
				addRecord: vi.fn(),
				hasUndo: vi.fn( () => false ),
				hasRedo: vi.fn( () => false ),
			} ),
		};

		it( 'forwards the edit and its intent before the store edit lands', () => {
			const order: string[] = [];
			manager.applyEditBatch.mockImplementation( () =>
				order.push( 'update' )
			);
			dispatch.mockImplementation( () => order.push( 'dispatch' ) );

			editEntityRecord(
				'postType',
				'post',
				1,
				{ title: 'Updated' },
				{ isCached: true }
			)( thunkArgs( { select, dispatch } ) );

			expect( manager.applyEditBatch ).toHaveBeenCalledWith(
				'postType',
				'post',
				1,
				{
					operations: [
						{
							type: 'set-field',
							field: 'title',
							previousValue: 'Initial',
							value: 'Updated',
						},
					],
					options: { isCached: true, undoIgnore: false },
				}
			);
			expect( order ).toEqual( [ 'update', 'dispatch' ] );
		} );

		it( 'marks undo-ignored edits', () => {
			editEntityRecord(
				'postType',
				'post',
				1,
				{ title: 'Updated' },
				{ undoIgnore: true }
			)( thunkArgs( { select, dispatch } ) );

			expect( manager.applyEditBatch ).toHaveBeenCalledWith(
				'postType',
				'post',
				1,
				{
					operations: [
						{
							type: 'set-field',
							field: 'title',
							previousValue: 'Initial',
							value: 'Updated',
						},
					],
					options: { isCached: false, undoIgnore: true },
				}
			);
		} );
	} );

	describe( 'saveEntityRecord', () => {
		const persistedRecord = { id: 10, title: 'Initial', meta: {} };
		const select = { getRawEntityRecord: () => persistedRecord };
		const resolveSelect = {
			getEntityConfig: vi.fn( () => POST_ENTITY ),
		};

		it( 'calls beforeSave and afterSave around a regular save', async () => {
			const edits = { id: 10, title: 'Updated' };
			const savedRecord = { ...persistedRecord, ...edits };
			const order: string[] = [];
			manager.beforeSave.mockImplementation( () => {
				order.push( 'beforeSave' );
				return { meta: { extra: 'value' } };
			} );
			apiFetchMock.mockImplementation( () => {
				order.push( 'fetch' );
				return savedRecord;
			} );
			dispatch.receiveEntityRecords.mockImplementation( () =>
				order.push( 'receive' )
			);
			manager.afterSave.mockImplementation( () =>
				order.push( 'afterSave' )
			);

			await saveEntityRecord(
				'postType',
				'post',
				edits
			)( thunkArgs( { select, dispatch, resolveSelect } ) );

			expect( manager.beforeSave ).toHaveBeenCalledWith(
				'postType',
				'post',
				10,
				edits,
				{ persistedRecord, isAutosave: false }
			);
			// What beforeSave returns rides along in the request.
			expect( apiFetch ).toHaveBeenCalledWith( {
				path: '/wp/v2/posts/10',
				method: 'PUT',
				data: { ...edits, meta: { extra: 'value' } },
			} );
			// The store still clears the ORIGINAL edits.
			expect( dispatch.receiveEntityRecords ).toHaveBeenCalledWith(
				'postType',
				'post',
				savedRecord,
				undefined,
				true,
				edits
			);
			expect( manager.afterSave ).toHaveBeenCalledWith(
				'postType',
				'post',
				10,
				{ savedRecord, persistedRecord, edits }
			);
			expect( order ).toEqual( [
				'beforeSave',
				'fetch',
				'receive',
				'afterSave',
			] );
		} );

		it( 'calls beforeSave for an autosave and never afterSave', async () => {
			manager.beforeSave.mockReturnValue( { extra: 'value' } );
			apiFetchMock.mockImplementation( () => ( { id: 20, parent: 10 } ) );

			await saveEntityRecord(
				'postType',
				'post',
				{ id: 10, content: 'Autosaved' },
				{ isAutosave: true }
			)( thunkArgs( { select, dispatch, resolveSelect } ) );

			expect( manager.beforeSave ).toHaveBeenCalledWith(
				'postType',
				'post',
				10,
				{ id: 10, content: 'Autosaved' },
				{ persistedRecord, isAutosave: true }
			);
			expect( apiFetch ).toHaveBeenCalledWith( {
				path: '/wp/v2/posts/10/autosaves',
				method: 'POST',
				data: expect.objectContaining( {
					content: 'Autosaved',
					extra: 'value',
				} ),
			} );
			expect( manager.afterSave ).not.toHaveBeenCalled();
		} );

		it( 'skips beforeSave for a new record and reports the save without an id', async () => {
			const edits = { title: 'New' };
			const savedRecord = { id: 11, title: 'New' };
			apiFetchMock.mockImplementation( () => savedRecord );

			await saveEntityRecord(
				'postType',
				'post',
				edits
			)( thunkArgs( { select, dispatch, resolveSelect } ) );

			expect( manager.beforeSave ).not.toHaveBeenCalled();
			expect( manager.afterSave ).toHaveBeenCalledWith(
				'postType',
				'post',
				undefined,
				{ savedRecord, persistedRecord: undefined, edits }
			);
		} );

		it( 'does not call afterSave when the request fails', async () => {
			apiFetchMock.mockRejectedValue( new Error( 'API error' ) );

			await saveEntityRecord( 'postType', 'post', {
				id: 10,
				title: 'Updated',
			} )( thunkArgs( { select, dispatch, resolveSelect } ) );

			expect( manager.beforeSave ).toHaveBeenCalledTimes( 1 );
			expect( manager.afterSave ).not.toHaveBeenCalled();
		} );

		it( 'saves normally when no manager is registered', async () => {
			unregister();
			const edits = { id: 10, title: 'Updated' };
			apiFetchMock.mockImplementation( () => ( {
				...persistedRecord,
				...edits,
			} ) );

			await saveEntityRecord(
				'postType',
				'post',
				edits
			)( thunkArgs( { select, dispatch, resolveSelect } ) );

			expect( apiFetch ).toHaveBeenCalledWith( {
				path: '/wp/v2/posts/10',
				method: 'PUT',
				data: edits,
			} );
			expect( manager.beforeSave ).not.toHaveBeenCalled();
			expect( manager.afterSave ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'deleteEntityRecord', () => {
		it( 'unloads the deleted record', async () => {
			const resolveSelect = {
				getEntityConfig: vi.fn( () => POST_ENTITY ),
			};
			apiFetchMock.mockImplementation( () => ( { deleted: true } ) );

			await deleteEntityRecord(
				'postType',
				'post',
				10
			)( thunkArgs( { dispatch, resolveSelect } ) );

			expect( manager.unload ).toHaveBeenCalledWith(
				'postType',
				'post',
				10
			);
		} );
	} );

	describe( 'undo', () => {
		it( 'keeps core-data in charge of the undo manager', () => {
			const undoManager = {
				hasUndo: vi.fn( () => true ),
				hasRedo: vi.fn( () => false ),
			};
			// The selectors read only the undo manager.
			const state = { undoManager } as unknown as State;

			manager.undoHistory = {
				undo: vi.fn(),
				redo: vi.fn(),
				stopCapturing: vi.fn(),
				clearRedo: vi.fn(),
			};

			expect( getUndoManager( state ) ).toBe( undoManager );
			expect( hasUndo( state ) ).toBe( true );
			expect( hasRedo( state ) ).toBe( false );
		} );
	} );

	describe( 'setCollaborationSupported', () => {
		it( 'unloads everything when support is withdrawn', () => {
			setCollaborationSupported( false )( thunkArgs( { dispatch } ) );

			expect( manager.unloadAll ).toHaveBeenCalledTimes( 1 );
		} );
	} );
} );
