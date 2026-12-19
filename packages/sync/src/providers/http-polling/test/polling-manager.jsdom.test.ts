import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
	type Mock,
} from 'vitest';
import { SyncUpdateType, type SyncPayload, type SyncResponse } from '../types';

// Mock all external dependencies before imports.
vi.mock( import( 'yjs' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	mergeUpdatesV2: vi.fn( () => new Uint8Array() ),
	applyUpdateV2: vi.fn(),
	encodeStateAsUpdateV2: vi.fn( () => new Uint8Array() ),
} ) );

vi.mock( import( 'lib0/encoding' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	createEncoder: vi.fn< typeof import( 'lib0/encoding' ).createEncoder >(
		() =>
			( {} ) as ReturnType<
				typeof import( 'lib0/encoding' ).createEncoder
			>
	),
	toUint8Array: vi.fn< typeof import( 'lib0/encoding' ).toUint8Array >(
		() => new Uint8Array( [ 0 ] )
	),
} ) );

vi.mock( import( 'lib0/decoding' ), async ( importOriginal ) => {
	const original = await importOriginal();

	return {
		...original,
		createDecoder: vi.fn( () => ( {} ) ),
	} as unknown as typeof original;
} );

vi.mock( import( 'y-protocols/sync' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	writeSyncStep1: vi.fn(),
	readSyncMessage: vi.fn(),
} ) );

vi.mock( import( 'y-protocols/awareness' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	removeAwarenessStates: vi.fn(),
} ) );

vi.mock( import( '@wordpress/hooks' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	applyFilters: vi.fn(
		( _hook: string, defaultValue: unknown ) => defaultValue
	),
} ) );

vi.mock( import( '../config' ), async ( importOriginal ) => {
	const original = await importOriginal();

	return {
		...original,
		MAX_UPDATE_SIZE_IN_BYTES: 10,
		// Shrink the per-request room cap so rotation tests don't need 50+
		// registered rooms. Existing tests register at most 2 rooms and
		// stay well under this cap.
		MAX_ROOMS_PER_REQUEST: 10,
		MAX_SYNC_REQUEST_BODY_SIZE_IN_BYTES: 1000,
		// Keep the dynamic-shrink floor below MAX so the halving logic in the
		// 413 retry path has room to actually halve.
		MIN_SYNC_REQUEST_BODY_SIZE_IN_BYTES: 100,
	} as unknown as typeof original;
} );

vi.mock( import( '../utils' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	postSyncUpdate: vi.fn(),
	postSyncUpdateNonBlocking: vi.fn(),
} ) );

interface PollingManager {
	registerRoom: ( options: {
		room: string;
		doc: unknown;
		awareness: unknown;
		flushLocalUpdates?: () => void;
		log: () => void;
		onStatusChange: () => void;
	} ) => void;
	unregisterRoom: (
		room: string,
		options?: { sendDisconnectSignal?: boolean }
	) => void;
}

function createDeferred< T >() {
	let resolve!: ( value: T ) => void;
	const promise = new Promise< T >( ( res ) => {
		resolve = res;
	} );
	return { promise, resolve };
}

function createMockDoc( clientID = 1 ) {
	return { clientID, on: vi.fn(), off: vi.fn() };
}

// Helper to extract the onDocUpdate callback registered via doc.on('updateV2', ...).
function getOnDocUpdate( doc: ReturnType< typeof createMockDoc > ) {
	const call = doc.on.mock.calls.find(
		( args: unknown[] ) => args[ 0 ] === 'updateV2'
	);
	if ( ! call ) {
		throw new Error( 'onDocUpdate not registered' );
	}
	return call[ 1 ] as ( update: Uint8Array, origin: unknown ) => void;
}

function createMockAwareness() {
	return {
		clientID: 1,
		getLocalState: vi.fn( () => ( {} ) ),
		getStates: vi.fn( () => new Map() ),
		on: vi.fn(),
		off: vi.fn(),
		emit: vi.fn(),
	};
}

function simulateVisibilityChange( state: string ) {
	Object.defineProperty( document, 'visibilityState', {
		configurable: true,
		get: () => state,
	} );
	document.dispatchEvent( new Event( 'visibilitychange' ) );
}

function mockNetworkConnection(
	effectiveType: 'slow-2g' | '2g' | '3g' | '4g'
) {
	const listeners = new Set< () => void >();
	const connection = {
		effectiveType,
		addEventListener: vi.fn( ( _type: 'change', listener: () => void ) => {
			listeners.add( listener );
		} ),
		removeEventListener: vi.fn(
			( _type: 'change', listener: () => void ) => {
				listeners.delete( listener );
			}
		),
	};

	Object.defineProperty( navigator, 'connection', {
		configurable: true,
		value: connection,
	} );

	return {
		connection,
		setEffectiveType( nextEffectiveType: typeof effectiveType ) {
			connection.effectiveType = nextEffectiveType;
		},
		dispatchChange() {
			listeners.forEach( ( listener ) => listener() );
		},
	};
}

function mockPerformanceNowForPolls(
	polls: Array< { duration: number; success?: boolean } >
) {
	let now = 0;
	const values = polls.flatMap( ( { duration, success = true } ) => {
		const start = now;
		now += duration;

		return success ? [ start, now ] : [ start ];
	} );

	return vi.spyOn( performance, 'now' ).mockImplementation( () => {
		const next = values.shift();
		return undefined === next ? now : next;
	} );
}

async function advancePollingTime( duration: number ) {
	// The polling callback crosses several awaited request and response stages.
	// Drain that promise chain before and after moving the fake clock.
	for ( let attempt = 0; attempt < 50; attempt++ ) {
		await Promise.resolve();
	}
	vi.advanceTimersByTime( duration );
	for ( let attempt = 0; attempt < 50; attempt++ ) {
		await Promise.resolve();
	}
}

const syncResponse = {
	rooms: [
		{
			room: 'test-room',
			end_cursor: 1,
			awareness: {},
			updates: [],
		},
	],
};

const syncResponseWithCollaborators = {
	rooms: [
		{
			room: 'test-room',
			end_cursor: 1,
			awareness: { 1: {}, 2: {} },
			updates: [],
		},
	],
};

function countOutgoingUpdates( payload: {
	rooms: Array< { updates: unknown[] } >;
} ): number {
	return payload.rooms.reduce(
		( total, room ) => total + room.updates.length,
		0
	);
}

function getPayloadSize( payload: unknown ): number {
	return JSON.stringify( payload ).length;
}

function getServerAwareness(
	room: string
): SyncResponse[ 'rooms' ][ number ][ 'awareness' ] {
	return room === 'room-0' ? { 1: {}, 2: {} } : {};
}

describe( 'polling-manager', () => {
	let pollingManager: PollingManager;
	let mockPostSyncUpdate: Mock< typeof import( '../utils' ).postSyncUpdate >;
	let mockPostSyncUpdateNonBlocking: Mock<
		typeof import( '../utils' ).postSyncUpdateNonBlocking
	>;
	let mockApplyFilters: Mock;
	let registeredRooms: Set< string >;

	beforeEach( async () => {
		vi.clearAllMocks();
		vi.resetModules();
		vi.useFakeTimers( {
			toFake: [ 'clearTimeout', 'setTimeout' ],
		} );

		// Reload the module graph so each test gets fresh module-level state
		// (isPolling, pollingTimeoutId, roomStates, etc.).
		const manager = ( await import( '../polling-manager' ) ).pollingManager;
		registeredRooms = new Set();
		pollingManager = {
			registerRoom( options ) {
				registeredRooms.add( options.room );
				manager.registerRoom(
					options as Parameters< typeof manager.registerRoom >[ 0 ]
				);
			},
			unregisterRoom( room, options ) {
				registeredRooms.delete( room );
				manager.unregisterRoom( room, options );
			},
		};
		const utils = await import( '../utils' );
		mockPostSyncUpdate = vi.mocked( utils.postSyncUpdate );
		mockPostSyncUpdateNonBlocking = vi.mocked(
			utils.postSyncUpdateNonBlocking
		);
		mockApplyFilters = vi.mocked(
			( await import( '@wordpress/hooks' ) ).applyFilters
		);
	} );

	afterEach( () => {
		for ( const room of registeredRooms ) {
			pollingManager.unregisterRoom( room, {
				sendDisconnectSignal: false,
			} );
		}
		vi.restoreAllMocks();
		vi.clearAllTimers();
		vi.useRealTimers();
		Object.defineProperty( document, 'visibilityState', {
			configurable: true,
			get: () => 'visible',
		} );
		delete ( navigator as Navigator & { connection?: unknown } ).connection;
	} );

	it.each( [
		SyncUpdateType.UPDATE,
		SyncUpdateType.SYNC_STEP_2,
		SyncUpdateType.COMPACTION,
	] )( 'flushes local edits before applying a remote %s', async ( type ) => {
		const flushLocalUpdates = vi.fn();
		const { applyUpdateV2 } = await import( 'yjs' );
		const { readSyncMessage } = await import( 'y-protocols/sync' );
		const applyRemoteUpdate = vi.mocked(
			type === SyncUpdateType.SYNC_STEP_2
				? readSyncMessage
				: applyUpdateV2
		);
		mockPostSyncUpdate.mockResolvedValue( {
			rooms: [
				{
					...syncResponse.rooms[ 0 ],
					updates: [ { type, data: 'AA==' } ],
				},
			],
		} );
		pollingManager.registerRoom( {
			room: 'test-room',
			doc: createMockDoc(),
			awareness: createMockAwareness(),
			flushLocalUpdates,
			log: vi.fn(),
			onStatusChange: vi.fn(),
		} );
		await advancePollingTime( 0 );

		expect( flushLocalUpdates ).toHaveBeenCalledTimes( 1 );
		expect( applyRemoteUpdate ).toHaveBeenCalledTimes( 1 );
		expect( flushLocalUpdates.mock.invocationCallOrder[ 0 ] ).toBeLessThan(
			applyRemoteUpdate.mock.invocationCallOrder[ 0 ]
		);
	} );

	describe( 'document size limit', () => {
		it( 'emits document-size-limit-exceeded error when an update exceeds the size limit', async () => {
			mockPostSyncUpdate.mockResolvedValue( syncResponse );

			const onStatusChange = vi.fn();
			const doc = createMockDoc( 1 );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc,
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange,
			} );

			// Simulate a doc update that exceeds the mocked MAX_UPDATE_SIZE_IN_BYTES (10).
			const onDocUpdate = getOnDocUpdate( doc );
			onDocUpdate( new Uint8Array( 11 ), 'some-origin' );

			expect( onStatusChange ).toHaveBeenCalledWith( {
				status: 'disconnected',
				error: expect.objectContaining( {
					code: 'document-size-limit-exceeded',
				} ),
			} );
		} );

		it( 'unregisters the room when the limit is exceeded', async () => {
			mockPostSyncUpdate.mockResolvedValue( syncResponse );

			const doc = createMockDoc( 1 );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc,
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			const onDocUpdate = getOnDocUpdate( doc );
			onDocUpdate( new Uint8Array( 11 ), 'some-origin' );

			// unregisterRoom sends a disconnect signal via postSyncUpdateNonBlocking.
			expect( mockPostSyncUpdateNonBlocking ).toHaveBeenCalledWith(
				expect.objectContaining( {
					rooms: expect.arrayContaining( [
						expect.objectContaining( {
							room: 'test-room',
							awareness: null,
						} ),
					] ),
				} )
			);

			// The doc listener should be removed.
			expect( doc.off ).toHaveBeenCalledWith(
				'updateV2',
				expect.any( Function )
			);
		} );

		it( 'does not trigger for updates within the size limit', async () => {
			mockPostSyncUpdate.mockResolvedValue( syncResponse );

			const onStatusChange = vi.fn();
			const doc = createMockDoc( 1 );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc,
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange,
			} );

			// Flush the initial poll so 'connected' status is emitted first.
			await advancePollingTime( 0 );
			onStatusChange.mockClear();

			// Send an update within the limit (10 bytes).
			const onDocUpdate = getOnDocUpdate( doc );
			onDocUpdate( new Uint8Array( 10 ), 'some-origin' );

			expect( onStatusChange ).not.toHaveBeenCalledWith(
				expect.objectContaining( {
					status: 'disconnected',
					error: expect.objectContaining( {
						code: 'document-size-limit-exceeded',
					} ),
				} )
			);
		} );
	} );

	describe( 'connection limits', () => {
		it( 'disconnects when clients exceed limit on first poll of first room', async () => {
			// DEFAULT_CLIENT_LIMIT_PER_ROOM is 3. 4 clients should exceed it.
			const awareness = {
				1: { collaboratorInfo: { id: 100 } },
				2: { collaboratorInfo: { id: 200 } },
				3: { collaboratorInfo: { id: 300 } },
				4: { collaboratorInfo: { id: 400 } },
			};

			mockPostSyncUpdate.mockResolvedValue( {
				rooms: [
					{
						room: 'test-room',
						end_cursor: 1,
						awareness,
						updates: [],
					},
				],
			} );

			const onStatusChange = vi.fn();

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange,
			} );

			await advancePollingTime( 0 );

			expect( onStatusChange ).toHaveBeenCalledWith( {
				status: 'disconnected',
				error: expect.objectContaining( {
					code: 'connection-limit-exceeded',
				} ),
			} );
		} );

		it( 'allows connection when clients are at or under the limit', async () => {
			// DEFAULT_CLIENT_LIMIT_PER_ROOM is 3. 3 clients should be fine.
			const awareness = {
				1: { collaboratorInfo: { id: 100 } },
				2: { collaboratorInfo: { id: 200 } },
				3: { collaboratorInfo: { id: 300 } },
			};

			mockPostSyncUpdate.mockResolvedValue( {
				rooms: [
					{
						room: 'test-room',
						end_cursor: 1,
						awareness,
						updates: [],
					},
				],
			} );

			const onStatusChange = vi.fn();

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange,
			} );

			await advancePollingTime( 0 );

			expect( onStatusChange ).not.toHaveBeenCalledWith(
				expect.objectContaining( {
					error: expect.objectContaining( {
						code: 'connection-limit-exceeded',
					} ),
				} )
			);
		} );

		it( 'does not enforce limits on the second registered room', async () => {
			// Register a first room (which consumes the enforceConnectionLimit flag).
			mockPostSyncUpdate.mockResolvedValue( {
				rooms: [
					{
						room: 'first-room',
						end_cursor: 1,
						awareness: { 1: {} },
						updates: [],
					},
				],
			} );

			pollingManager.registerRoom( {
				room: 'first-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );

			// Now register a second room with many clients — should not disconnect.
			const awarenessMany = {
				1: {},
				2: {},
				3: {},
				4: {},
				5: {},
			};

			mockPostSyncUpdate.mockResolvedValue( {
				rooms: [
					{
						room: 'first-room',
						end_cursor: 2,
						awareness: { 1: {} },
						updates: [],
					},
					{
						room: 'second-room',
						end_cursor: 1,
						awareness: awarenessMany,
						updates: [],
					},
				],
			} );

			const onStatusChange = vi.fn();

			pollingManager.registerRoom( {
				room: 'second-room',
				doc: createMockDoc( 2 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange,
			} );

			await advancePollingTime( 1000 );

			expect( onStatusChange ).not.toHaveBeenCalledWith(
				expect.objectContaining( {
					error: expect.objectContaining( {
						code: 'connection-limit-exceeded',
					} ),
				} )
			);
		} );

		it( 'does not re-check limits after initial sync', async () => {
			// First poll: 3 clients (at limit, passes).
			const awareness3 = {
				1: {},
				2: {},
				3: {},
			};
			mockPostSyncUpdate.mockResolvedValue( {
				rooms: [
					{
						room: 'test-room',
						end_cursor: 1,
						awareness: awareness3,
						updates: [],
					},
				],
			} );

			const onStatusChange = vi.fn();

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange,
			} );

			// First poll passes.
			await advancePollingTime( 0 );
			onStatusChange.mockClear();

			// Second poll: 5 clients (over limit).
			const awareness5 = {
				1: {},
				2: {},
				3: {},
				4: {},
				5: {},
			};
			mockPostSyncUpdate.mockResolvedValue( {
				rooms: [
					{
						room: 'test-room',
						end_cursor: 2,
						awareness: awareness5,
						updates: [],
					},
				],
			} );

			await advancePollingTime( 1000 );

			// Should NOT disconnect — limit check only runs on initial sync.
			expect( onStatusChange ).not.toHaveBeenCalledWith(
				expect.objectContaining( {
					error: expect.objectContaining( {
						code: 'connection-limit-exceeded',
					} ),
				} )
			);
		} );

		it( 'passes room name to applyFilters for per-room customization', async () => {
			const awareness = {
				1: {},
				2: {},
				3: {},
				4: {},
			};

			mockPostSyncUpdate.mockResolvedValue( {
				rooms: [
					{
						room: 'my-custom-room',
						end_cursor: 1,
						awareness,
						updates: [],
					},
				],
			} );

			pollingManager.registerRoom( {
				room: 'my-custom-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );

			expect( mockApplyFilters ).toHaveBeenCalledWith(
				'sync.pollingProvider.maxClientsPerRoom',
				3,
				'my-custom-room'
			);
		} );

		it( 'respects a custom limit from applyFilters', async () => {
			// Override the filter to allow up to 10 clients.
			mockApplyFilters.mockReturnValue( 10 );

			const awareness = {
				1: {},
				2: {},
				3: {},
				4: {},
				5: {},
			};

			mockPostSyncUpdate.mockResolvedValue( {
				rooms: [
					{
						room: 'test-room',
						end_cursor: 1,
						awareness,
						updates: [],
					},
				],
			} );

			const onStatusChange = vi.fn();

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange,
			} );

			await advancePollingTime( 0 );

			// 5 clients under a limit of 10 — should not disconnect.
			expect( onStatusChange ).not.toHaveBeenCalledWith(
				expect.objectContaining( {
					error: expect.objectContaining( {
						code: 'connection-limit-exceeded',
					} ),
				} )
			);
		} );
	} );

	describe( 'collaborator queue resumption', () => {
		it( 'resumes non-primary room queues when collaborators are detected on primary room', async () => {
			// First poll: primary room has collaborators, collection room has none.
			mockPostSyncUpdate.mockResolvedValue( {
				rooms: [
					{
						room: 'primary-room',
						end_cursor: 1,
						awareness: {
							1: { collaboratorInfo: { id: 100 } },
							2: { collaboratorInfo: { id: 200 } },
						},
						updates: [],
					},
					{
						room: 'collection-room',
						end_cursor: 1,
						awareness: {},
						updates: [],
					},
				],
			} );

			// Register primary room first (becomes isPrimaryRoom).
			pollingManager.registerRoom( {
				room: 'primary-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			pollingManager.registerRoom( {
				room: 'collection-room',
				doc: createMockDoc( 2 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			// First poll: detects collaborators on primary room, resumes all queues.
			await advancePollingTime( 0 );

			// Second poll: collection room queue should now be unpaused,
			// so its initial sync_step1 update should be included.
			mockPostSyncUpdate.mockResolvedValue( {
				rooms: [
					{
						room: 'primary-room',
						end_cursor: 2,
						awareness: {
							1: { collaboratorInfo: { id: 100 } },
							2: { collaboratorInfo: { id: 200 } },
						},
						updates: [],
					},
					{
						room: 'collection-room',
						end_cursor: 2,
						awareness: {},
						updates: [],
					},
				],
			} );

			await advancePollingTime( 1000 );

			// The second call should include non-empty updates for the collection room.
			const secondCallPayload = mockPostSyncUpdate.mock.calls[ 1 ][ 0 ];
			const collectionRoom = secondCallPayload.rooms.find(
				( r: { room: string } ) => r.room === 'collection-room'
			);
			expect( collectionRoom!.updates.length ).toBeGreaterThan( 0 );
		} );

		it( 'does not resume non-primary room queues when no collaborators are detected', async () => {
			// Only 1 client (self) — no collaborators.
			mockPostSyncUpdate.mockResolvedValue( {
				rooms: [
					{
						room: 'primary-room',
						end_cursor: 1,
						awareness: { 1: { collaboratorInfo: { id: 100 } } },
						updates: [],
					},
					{
						room: 'collection-room',
						end_cursor: 1,
						awareness: {},
						updates: [],
					},
				],
			} );

			pollingManager.registerRoom( {
				room: 'primary-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			pollingManager.registerRoom( {
				room: 'collection-room',
				doc: createMockDoc( 2 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			// First poll: no collaborators.
			await advancePollingTime( 0 );

			// Second poll: collection room queue should still be paused.
			await advancePollingTime( 4000 );

			const secondCallPayload = mockPostSyncUpdate.mock.calls[ 1 ][ 0 ];
			const collectionRoom = secondCallPayload.rooms.find(
				( r: { room: string } ) => r.room === 'collection-room'
			);
			expect( collectionRoom!.updates ).toEqual( [] );
		} );

		it( 'sends accumulated collection room updates after collaborator detection', async () => {
			// First poll: no collaborators.
			mockPostSyncUpdate.mockResolvedValue( {
				rooms: [
					{
						room: 'primary-room',
						end_cursor: 1,
						awareness: { 1: { collaboratorInfo: { id: 100 } } },
						updates: [],
					},
					{
						room: 'collection-room',
						end_cursor: 1,
						awareness: {},
						updates: [],
					},
				],
			} );

			const collectionDoc = createMockDoc( 2 );

			pollingManager.registerRoom( {
				room: 'primary-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			pollingManager.registerRoom( {
				room: 'collection-room',
				doc: collectionDoc,
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			// First poll: no collaborators, queues stay paused.
			await advancePollingTime( 0 );

			// Simulate a local doc update on the collection room (e.g., a note was saved).
			const onDocUpdate = getOnDocUpdate( collectionDoc );
			onDocUpdate( new Uint8Array( [ 1, 2, 3 ] ), 'local-origin' );

			// Second poll: still no collaborators, collection room updates should be empty.
			mockPostSyncUpdate.mockResolvedValue( {
				rooms: [
					{
						room: 'primary-room',
						end_cursor: 2,
						awareness: { 1: { collaboratorInfo: { id: 100 } } },
						updates: [],
					},
					{
						room: 'collection-room',
						end_cursor: 2,
						awareness: {},
						updates: [],
					},
				],
			} );
			await advancePollingTime( 4000 );

			const secondCallPayload = mockPostSyncUpdate.mock.calls[ 1 ][ 0 ];
			const collectionRoomPoll2 = secondCallPayload.rooms.find(
				( r: { room: string } ) => r.room === 'collection-room'
			);
			expect( collectionRoomPoll2!.updates ).toEqual( [] );

			// Third poll: collaborator joins — queues should be resumed.
			mockPostSyncUpdate.mockResolvedValue( {
				rooms: [
					{
						room: 'primary-room',
						end_cursor: 3,
						awareness: {
							1: { collaboratorInfo: { id: 100 } },
							2: { collaboratorInfo: { id: 200 } },
						},
						updates: [],
					},
					{
						room: 'collection-room',
						end_cursor: 3,
						awareness: {},
						updates: [],
					},
				],
			} );
			await advancePollingTime( 4000 );

			// Fourth poll: collection room should now send accumulated updates.
			mockPostSyncUpdate.mockResolvedValue( {
				rooms: [
					{
						room: 'primary-room',
						end_cursor: 4,
						awareness: {
							1: { collaboratorInfo: { id: 100 } },
							2: { collaboratorInfo: { id: 200 } },
						},
						updates: [],
					},
					{
						room: 'collection-room',
						end_cursor: 4,
						awareness: {},
						updates: [],
					},
				],
			} );
			await advancePollingTime( 1000 );

			const fourthCallPayload = mockPostSyncUpdate.mock.calls[ 3 ][ 0 ];
			const collectionRoomPoll4 = fourthCallPayload.rooms.find(
				( r: { room: string } ) => r.room === 'collection-room'
			);
			// Should include the initial sync_step1 update + the local update.
			expect( collectionRoomPoll4!.updates.length ).toBeGreaterThan( 0 );
		} );
	} );

	describe( 'protocol mismatch', () => {
		it( 'emits protocol-mismatch error to all rooms when the server returns rest_sync_protocol_mismatch', async () => {
			// First poll succeeds to establish connection.
			mockPostSyncUpdate.mockResolvedValueOnce( {
				rooms: [
					{
						room: 'room-a',
						end_cursor: 1,
						awareness: {},
						updates: [],
					},
					{
						room: 'room-b',
						end_cursor: 1,
						awareness: {},
						updates: [],
					},
				],
			} );

			const onStatusChangeA = vi.fn();
			const onStatusChangeB = vi.fn();

			pollingManager.registerRoom( {
				room: 'room-a',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: onStatusChangeA,
			} );

			pollingManager.registerRoom( {
				room: 'room-b',
				doc: createMockDoc( 2 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: onStatusChangeB,
			} );

			await advancePollingTime( 0 );
			onStatusChangeA.mockClear();
			onStatusChangeB.mockClear();

			// Second poll: server returns protocol mismatch error.
			mockPostSyncUpdate.mockRejectedValueOnce( {
				code: 'rest_sync_protocol_mismatch',
				message: 'Protocol version mismatch',
			} );

			await advancePollingTime( 4000 );

			expect( onStatusChangeA ).toHaveBeenCalledWith( {
				status: 'disconnected',
				error: expect.objectContaining( {
					code: 'protocol-mismatch',
				} ),
			} );

			expect( onStatusChangeB ).toHaveBeenCalledWith( {
				status: 'disconnected',
				error: expect.objectContaining( {
					code: 'protocol-mismatch',
				} ),
			} );
		} );

		it( 'stops polling after a protocol mismatch error', async () => {
			// First poll succeeds.
			mockPostSyncUpdate.mockResolvedValueOnce( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			// Second poll: protocol mismatch.
			mockPostSyncUpdate.mockRejectedValueOnce( {
				code: 'rest_sync_protocol_mismatch',
			} );

			await advancePollingTime( 4000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			// Wait a long time — no further polls should occur (return stops scheduling).
			mockPostSyncUpdate.mockResolvedValue( syncResponse );
			await advancePollingTime( 60000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );
		} );

		it( 'does not send a disconnect beacon for a protocol mismatch (server cannot speak our protocol)', async () => {
			mockPostSyncUpdate.mockResolvedValueOnce( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			mockPostSyncUpdateNonBlocking.mockClear();

			mockPostSyncUpdate.mockRejectedValueOnce( {
				code: 'rest_sync_protocol_mismatch',
			} );

			await advancePollingTime( 4000 );

			expect( mockPostSyncUpdateNonBlocking ).not.toHaveBeenCalled();
		} );

		it( 'fully tears down state so a later registerRoom starts a fresh poll cycle', async () => {
			mockPostSyncUpdate.mockResolvedValueOnce( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );

			mockPostSyncUpdate.mockRejectedValueOnce( {
				code: 'rest_sync_protocol_mismatch',
			} );

			await advancePollingTime( 4000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			// Register a new room. If isPolling weren't reset, this would
			// not kick off a poll; if roomStates weren't cleared, the old
			// room would still be in the next payload.
			mockPostSyncUpdate.mockResolvedValueOnce( syncResponse );
			pollingManager.registerRoom( {
				room: 'new-room',
				doc: createMockDoc( 3 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );

			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );
			const lastPayload = mockPostSyncUpdate.mock.calls[ 2 ][ 0 ];
			expect( lastPayload.rooms ).toHaveLength( 1 );
			expect( lastPayload.rooms[ 0 ].room ).toBe( 'new-room' );
		} );

		it( 'does not apply exponential backoff for protocol mismatch errors', async () => {
			// First poll succeeds.
			mockPostSyncUpdate.mockResolvedValueOnce( syncResponse );

			const onStatusChange = vi.fn();

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange,
			} );

			await advancePollingTime( 0 );

			// Protocol mismatch — should return early without touching backoff.
			mockPostSyncUpdate.mockRejectedValueOnce( {
				code: 'rest_sync_protocol_mismatch',
			} );

			await advancePollingTime( 4000 );

			// The error should be protocol-mismatch, not unknown-error
			// (which would indicate the generic catch handler ran).
			expect( onStatusChange ).toHaveBeenCalledWith( {
				status: 'disconnected',
				error: expect.objectContaining( {
					code: 'protocol-mismatch',
				} ),
			} );
		} );
	} );

	describe( 'error recovery', () => {
		it( 'splits outgoing updates so a poll stays within the request body budget', async () => {
			mockPostSyncUpdate.mockImplementation(
				async ( payload: SyncPayload ): Promise< SyncResponse > => ( {
					rooms: payload.rooms.map( ( room ) => ( {
						room: room.room,
						end_cursor: 1,
						awareness: getServerAwareness( room.room ),
						updates: [],
					} ) ),
				} )
			);

			const docs: ReturnType< typeof createMockDoc >[] = [];

			for ( let i = 0; i < 10; i++ ) {
				const doc = createMockDoc( i + 1 );
				docs.push( doc );
				pollingManager.registerRoom( {
					room: `room-${ i }`,
					doc,
					awareness: createMockAwareness(),
					log: vi.fn(),
					onStatusChange: vi.fn(),
				} );
			}

			// First poll includes the primary room and detects a collaborator,
			// which resumes all queues.
			await advancePollingTime( 0 );

			docs.forEach( ( doc ) => {
				getOnDocUpdate( doc )( new Uint8Array( 8 ), 'user' );
			} );

			await advancePollingTime( 1000 );

			const secondCallPayload = mockPostSyncUpdate.mock
				.calls[ 1 ][ 0 ] as {
				rooms: Array< { updates: unknown[] } >;
			};

			expect( getPayloadSize( secondCallPayload ) ).toBeLessThanOrEqual(
				1000
			);
			expect( countOutgoingUpdates( secondCallPayload ) ).toBeGreaterThan(
				0
			);

			await advancePollingTime( 1000 );

			const thirdCallPayload = mockPostSyncUpdate.mock
				.calls[ 2 ][ 0 ] as {
				rooms: Array< { updates: unknown[] } >;
			};

			expect( getPayloadSize( thirdCallPayload ) ).toBeLessThanOrEqual(
				1000
			);
			expect( countOutgoingUpdates( thirdCallPayload ) ).toBeGreaterThan(
				0
			);
		} );

		it( 'restores exact outgoing updates after a request-body-too-large response', async () => {
			const responseWithCollaborator = {
				rooms: [
					{
						room: 'test-room',
						end_cursor: 1,
						awareness: { 1: {}, 2: {} },
						updates: [],
					},
				],
			};
			mockPostSyncUpdate.mockResolvedValueOnce(
				responseWithCollaborator
			);

			const doc = createMockDoc( 1 );
			pollingManager.registerRoom( {
				room: 'test-room',
				doc,
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );

			getOnDocUpdate( doc )( new Uint8Array( [ 1, 2, 3 ] ), 'user' );

			mockPostSyncUpdate.mockRejectedValueOnce( {
				code: 'rest_sync_body_too_large',
				message: 'Request body is too large.',
				data: { status: 413 },
			} );
			await advancePollingTime( 1000 );

			const failedPayload = mockPostSyncUpdate.mock.calls[ 1 ][ 0 ] as {
				rooms: Array< {
					updates: Array< { type: string } >;
				} >;
			};
			const failedUpdateTypes = failedPayload.rooms[ 0 ].updates.map(
				( update ) => update.type
			);

			mockPostSyncUpdate.mockResolvedValueOnce(
				responseWithCollaborator
			);
			await advancePollingTime( 1000 );

			const retryPayload = mockPostSyncUpdate.mock.calls[ 2 ][ 0 ] as {
				rooms: Array< {
					updates: Array< { type: string } >;
				} >;
			};

			expect(
				retryPayload.rooms[ 0 ].updates.map( ( update ) => update.type )
			).toEqual( failedUpdateTypes );
			expect(
				retryPayload.rooms[ 0 ].updates.some(
					( update ) => update.type === 'compaction'
				)
			).toBe( false );
		} );

		it( 'replaces queued updates with a compaction after a poll error', async () => {
			// First poll: succeed with collaborators to resume the queue.
			const responseWithCollaborator = {
				rooms: [
					{
						room: 'test-room',
						end_cursor: 1,
						awareness: { 1: {}, 2: {} },
						updates: [],
					},
				],
			};
			mockPostSyncUpdate.mockResolvedValueOnce(
				responseWithCollaborator
			);

			const doc = createMockDoc( 1 );
			pollingManager.registerRoom( {
				room: 'test-room',
				doc,
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			// Flush the initial poll (queue is paused, so no updates sent).
			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			// Add a document update (queue is now resumed due to collaborators).
			const onDocUpdate = getOnDocUpdate( doc );
			onDocUpdate( new Uint8Array( [ 1, 2, 3 ] ), 'user' );

			// Second poll: fail with a network error.
			mockPostSyncUpdate.mockRejectedValueOnce( new Error( 'timeout' ) );
			await advancePollingTime( 1000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			// Verify the second poll included the queued updates (sync_step1 + doc update).
			const secondCallPayload = mockPostSyncUpdate.mock
				.calls[ 1 ][ 0 ] as {
				rooms: Array< {
					updates: Array< { type: string } >;
				} >;
			};
			expect(
				secondCallPayload.rooms[ 0 ].updates.length
			).toBeGreaterThan( 0 );

			// Third poll: succeed — verify it sends a compaction instead of
			// restoring the same updates.
			mockPostSyncUpdate.mockResolvedValueOnce(
				responseWithCollaborator
			);

			// First failure with collaborators: retry in 1000ms (schedule[0]).
			await advancePollingTime( 1000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			const thirdCallPayload = mockPostSyncUpdate.mock
				.calls[ 2 ][ 0 ] as {
				rooms: Array< {
					updates: Array< { type: string } >;
				} >;
			};
			const retryUpdates = thirdCallPayload.rooms[ 0 ].updates;
			expect( retryUpdates ).toHaveLength( 1 );
			expect( retryUpdates[ 0 ].type ).toBe( 'compaction' );
		} );

		it( 'does not queue a compaction for rooms with no outgoing updates', async () => {
			// First poll succeeds (no collaborators, queue stays paused).
			mockPostSyncUpdate.mockResolvedValueOnce( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			// Second poll: fail (no updates were sent because queue is paused).
			mockPostSyncUpdate.mockRejectedValueOnce( new Error( 'timeout' ) );
			await advancePollingTime( 4000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			// Verify no updates were sent on the failed poll.
			const secondCallPayload = mockPostSyncUpdate.mock
				.calls[ 1 ][ 0 ] as {
				rooms: Array< {
					updates: Array< { type: string } >;
				} >;
			};
			expect( secondCallPayload.rooms[ 0 ].updates ).toHaveLength( 0 );

			// Third poll: succeed — should still have no updates (no compaction queued).
			// First failure solo: retry in 2000ms (schedule[0]).
			mockPostSyncUpdate.mockResolvedValueOnce( syncResponse );
			await advancePollingTime( 2000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			const thirdCallPayload = mockPostSyncUpdate.mock
				.calls[ 2 ][ 0 ] as {
				rooms: Array< {
					updates: Array< { type: string } >;
				} >;
			};
			expect( thirdCallPayload.rooms[ 0 ].updates ).toHaveLength( 0 );
		} );
	} );

	describe( 'visibility change', () => {
		it( 'does not spawn a duplicate poll when a request is in-flight', () => {
			// Keep the first postSyncUpdate pending so we can simulate
			// a visibility change while the request is in-flight.
			const deferred = createDeferred< SyncResponse >();
			mockPostSyncUpdate.mockReturnValue( deferred.promise );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc(),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			// registerRoom → poll() → start() → postSyncUpdate (pending).
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			// Simulate tab hidden → visible while the request is in-flight.
			simulateVisibilityChange( 'hidden' );
			simulateVisibilityChange( 'visible' );

			// No second poll should have been spawned.
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'repolls immediately when tab becomes visible with a pending timeout', async () => {
			mockPostSyncUpdate.mockResolvedValue( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc(),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			// Flush so the first poll completes and schedules a timeout.
			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			// Tab hidden → visible while a timeout is pending.
			simulateVisibilityChange( 'hidden' );
			simulateVisibilityChange( 'visible' );

			// Should trigger an immediate repoll (not wait for timeout).
			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );
		} );
	} );

	describe( 'forbidden error handling', () => {
		it( 'silently unregisters only the forbidden room on a 403', async () => {
			// Respond with two rooms on the first poll.
			const twoRoomResponse = {
				rooms: [
					{
						room: 'test-room',
						end_cursor: 1,
						awareness: {},
						updates: [],
					},
					{
						room: 'other-room',
						end_cursor: 1,
						awareness: {},
						updates: [],
					},
				],
			};
			mockPostSyncUpdate.mockResolvedValueOnce( twoRoomResponse );

			const onStatusChangeA = vi.fn();
			const onStatusChangeB = vi.fn();
			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: onStatusChangeA,
			} );
			pollingManager.registerRoom( {
				room: 'other-room',
				doc: createMockDoc( 2 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: onStatusChangeB,
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			// Second poll: 403 listing only test-room.
			mockPostSyncUpdate.mockRejectedValueOnce( {
				code: 'rest_cannot_edit',
				message:
					'You do not have permission to sync one or more entities: test-room.',
				data: { status: 403, rooms: [ 'test-room' ] },
			} );
			await advancePollingTime( 4000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			// No error should be emitted — the room is silently removed.
			expect( onStatusChangeA ).not.toHaveBeenCalledWith(
				expect.objectContaining( {
					error: expect.anything(),
				} )
			);

			// The other room should be unaffected.
			expect( onStatusChangeB ).not.toHaveBeenCalledWith(
				expect.objectContaining( {
					error: expect.anything(),
				} )
			);

			// Polling should continue for the remaining room.
			mockPostSyncUpdate.mockResolvedValueOnce( {
				rooms: [
					{
						room: 'other-room',
						end_cursor: 2,
						awareness: {},
						updates: [],
					},
				],
			} );
			await advancePollingTime( 4000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );
		} );

		it( 'unregisters all rooms listed in a forbidden error response', async () => {
			mockPostSyncUpdate.mockResolvedValueOnce( {
				rooms: [
					{
						room: 'keep-room',
						end_cursor: 1,
						awareness: { 1: {}, 2: {} },
						updates: [],
					},
					{
						room: 'forbidden-room-a',
						end_cursor: 1,
						awareness: {},
						updates: [],
					},
					{
						room: 'forbidden-room-b',
						end_cursor: 1,
						awareness: {},
						updates: [],
					},
				],
			} );

			const keepDoc = createMockDoc( 1 );
			pollingManager.registerRoom( {
				room: 'keep-room',
				doc: keepDoc,
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );
			pollingManager.registerRoom( {
				room: 'forbidden-room-a',
				doc: createMockDoc( 2 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );
			pollingManager.registerRoom( {
				room: 'forbidden-room-b',
				doc: createMockDoc( 3 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );

			const onDocUpdate = getOnDocUpdate( keepDoc );
			onDocUpdate( new Uint8Array( [ 1, 2, 3 ] ), 'local-origin' );

			mockPostSyncUpdate.mockRejectedValueOnce( {
				code: 'rest_cannot_edit',
				message:
					'You do not have permission to sync one or more entities.',
				data: {
					status: 403,
					rooms: [ 'forbidden-room-a', 'forbidden-room-b' ],
				},
			} );
			await advancePollingTime( 1000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			const failedPayload = mockPostSyncUpdate.mock.calls[ 1 ][ 0 ];
			const failedKeepRoom = failedPayload.rooms.find(
				( room: { room: string } ) => room.room === 'keep-room'
			);
			expect( failedKeepRoom!.updates.length ).toBeGreaterThan( 0 );

			mockPostSyncUpdate.mockResolvedValueOnce( {
				rooms: [
					{
						room: 'keep-room',
						end_cursor: 2,
						awareness: {},
						updates: [],
					},
				],
			} );
			await advancePollingTime( 1000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			const retryPayload = mockPostSyncUpdate.mock.calls[ 2 ][ 0 ];
			expect( retryPayload.rooms.map( ( room ) => room.room ) ).toEqual( [
				'keep-room',
			] );
			expect( retryPayload.rooms[ 0 ].updates ).toEqual(
				failedKeepRoom!.updates
			);
		} );

		it( 'ignores forbidden rooms that were not in the failed request', async () => {
			mockPostSyncUpdate.mockResolvedValueOnce( {
				rooms: [
					{
						room: 'primary',
						end_cursor: 1,
						awareness: { 1: {}, 2: {} },
						updates: [],
					},
				],
			} );

			const primaryDoc = createMockDoc( 1 );
			pollingManager.registerRoom( {
				room: 'primary',
				doc: primaryDoc,
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );
			for ( let i = 1; i <= 10; i++ ) {
				pollingManager.registerRoom( {
					room: `overflow-${ i }`,
					doc: createMockDoc( i + 1 ),
					awareness: createMockAwareness(),
					log: vi.fn(),
					onStatusChange: vi.fn(),
				} );
			}

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			const onPrimaryDocUpdate = getOnDocUpdate( primaryDoc );
			onPrimaryDocUpdate( new Uint8Array( [ 1, 2, 3 ] ), 'local-origin' );

			mockPostSyncUpdate.mockRejectedValueOnce( {
				code: 'rest_cannot_edit',
				message:
					'You do not have permission to sync one or more entities: overflow-1, overflow-10.',
				data: {
					status: 403,
					rooms: [ 'overflow-1', 'overflow-10' ],
				},
			} );
			await advancePollingTime( 1000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			const failedPayload = mockPostSyncUpdate.mock.calls[ 1 ][ 0 ] as {
				rooms: Array< { room: string; updates: unknown[] } >;
			};
			expect( failedPayload.rooms.map( ( room ) => room.room ) ).toEqual(
				[
					'primary',
					'overflow-1',
					'overflow-2',
					'overflow-3',
					'overflow-4',
					'overflow-5',
					'overflow-6',
					'overflow-7',
					'overflow-8',
					'overflow-9',
				]
			);
			const failedPrimaryRoom = failedPayload.rooms.find(
				( room ) => room.room === 'primary'
			);
			expect( failedPrimaryRoom!.updates.length ).toBeGreaterThan( 0 );

			mockPostSyncUpdate.mockResolvedValueOnce( { rooms: [] } );
			await advancePollingTime( 1000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			const retryPayload = mockPostSyncUpdate.mock.calls[ 2 ][ 0 ] as {
				rooms: Array< { room: string; updates: unknown[] } >;
			};
			const retryRooms = retryPayload.rooms.map( ( room ) => room.room );
			expect( retryRooms ).toContain( 'primary' );
			expect( retryRooms ).toContain( 'overflow-10' );
			expect( retryRooms ).not.toContain( 'overflow-1' );
			expect(
				retryPayload.rooms.find( ( room ) => room.room === 'primary' )!
					.updates
			).toEqual( failedPrimaryRoom!.updates );
		} );

		it.each( [
			[
				'a 401',
				{
					code: 'rest_not_logged_in',
					message: 'You are not currently logged in.',
					data: { status: 401 },
				},
			],
			[
				'a 403 with an HTML body',
				{
					code: 'invalid_json',
					message: 'The response is not a valid JSON response.',
					data: { status: 403, redirected: false },
				},
			],
		] )(
			'retries normally on %s (not treated as forbidden)',
			async ( _label, error ) => {
				mockPostSyncUpdate.mockResolvedValueOnce( syncResponse );

				const onStatusChange = vi.fn();
				pollingManager.registerRoom( {
					room: 'test-room',
					doc: createMockDoc( 1 ),
					awareness: createMockAwareness(),
					log: vi.fn(),
					onStatusChange,
				} );

				await advancePollingTime( 0 );

				// Should go through the normal retry path.
				mockPostSyncUpdate.mockRejectedValueOnce( error );
				await advancePollingTime( 4000 );

				// Should emit a disconnected status (normal error handling).
				expect( onStatusChange ).toHaveBeenCalledWith(
					expect.objectContaining( {
						status: 'disconnected',
						canManuallyRetry: true,
					} )
				);

				// Should retry after backoff (2000ms for solo first failure).
				mockPostSyncUpdate.mockResolvedValueOnce( syncResponse );
				await advancePollingTime( 2000 );
				expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );
			}
		);

		it( 'still retries on non-forbidden errors', async () => {
			mockPostSyncUpdate.mockResolvedValueOnce( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );

			// Fail with a generic network error (no data.status).
			mockPostSyncUpdate.mockRejectedValueOnce(
				new Error( 'Network error' )
			);
			await advancePollingTime( 4000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			// Should retry after backoff (2000ms for solo first failure).
			mockPostSyncUpdate.mockResolvedValueOnce( syncResponse );
			await advancePollingTime( 2000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );
		} );

		it( 'does not send a disconnect signal when unregistering a forbidden room', async () => {
			mockPostSyncUpdate.mockResolvedValueOnce( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			// Next poll: 403 listing the only registered room.
			mockPostSyncUpdate.mockRejectedValueOnce( {
				code: 'rest_cannot_edit',
				message:
					'You do not have permission to sync one or more entities: test-room.',
				data: { status: 403, rooms: [ 'test-room' ] },
			} );
			await advancePollingTime( 4000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			// The server already denied the sync request, so our awareness
			// was never stored. No disconnect signal should be sent.
			expect( mockPostSyncUpdateNonBlocking ).not.toHaveBeenCalled();
		} );

		it( 'pauses on a 403 without room details and sends edits made while paused after a login', async () => {
			const { doAction } = await import( '@wordpress/hooks' );
			const { createSyncUpdate } = await import( '../utils' );
			const collaboratorRoom = {
				room: 'test-room',
				end_cursor: 1,
				awareness: { 1: {}, 2: {} },
				updates: [],
			};
			// A compaction is in flight when the session ends.
			mockPostSyncUpdate.mockResolvedValueOnce( {
				rooms: [ { ...collaboratorRoom, should_compact: true } ],
			} );

			const doc = createMockDoc( 1 );
			const onStatusChange = vi.fn();
			pollingManager.registerRoom( {
				room: 'test-room',
				doc,
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange,
			} );
			await advancePollingTime( 0 );

			mockPostSyncUpdate.mockRejectedValueOnce( {
				code: 'rest_cookie_invalid_nonce',
				message: 'Cookie check failed',
				data: { status: 403 },
			} );
			await advancePollingTime( 1000 );

			// Polling stops without opening the sync error dialog.
			await advancePollingTime( 60000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );
			expect( onStatusChange ).not.toHaveBeenCalledWith(
				expect.objectContaining( { status: 'disconnected' } )
			);

			// The user keeps typing while logged out, then logs in again.
			const editWhileLoggedOut = new Uint8Array( [ 2 ] );
			getOnDocUpdate( doc )( editWhileLoggedOut, 'user' );
			mockPostSyncUpdate.mockResolvedValueOnce( {
				rooms: [ collaboratorRoom ],
			} );
			doAction( 'heartbeat.nonces-expired' );
			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			const [ , [ failedPayload ], [ resumedPayload ] ] =
				mockPostSyncUpdate.mock.calls;
			expect( failedPayload.rooms[ 0 ].updates ).toEqual( [
				expect.objectContaining( { type: SyncUpdateType.COMPACTION } ),
			] );
			expect( resumedPayload.rooms[ 0 ].updates ).toEqual( [
				...failedPayload.rooms[ 0 ].updates,
				createSyncUpdate( editWhileLoggedOut, SyncUpdateType.UPDATE ),
			] );
		} );

		it( 'retries a 403 without room details if the user logged in during the request', async () => {
			const { doAction } = await import( '@wordpress/hooks' );
			const sessionEndedError = {
				code: 'rest_cookie_invalid_nonce',
				message: 'Cookie check failed',
				data: { status: 403 },
			};
			mockPostSyncUpdate.mockResolvedValueOnce( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );
			await advancePollingTime( 0 );

			// The user logs in during the next request. No second poll starts.
			let rejectRequest!: ( error: unknown ) => void;
			mockPostSyncUpdate.mockReturnValueOnce(
				new Promise( ( _resolve, reject ) => {
					rejectRequest = reject;
				} )
			);
			await advancePollingTime( 4000 );
			doAction( 'heartbeat.nonces-expired' );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			// The manager retries instead of pausing.
			mockPostSyncUpdate.mockRejectedValueOnce( sessionEndedError );
			rejectRequest( sessionEndedError );
			await advancePollingTime( 4000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			// Without another login signal, a second 403 pauses polling.
			await advancePollingTime( 60000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );
		} );

		it( 'removes the login hook when the last room unregisters', async () => {
			const { hasAction } = await import( '@wordpress/hooks' );
			mockPostSyncUpdate.mockResolvedValue( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );
			expect(
				hasAction(
					'heartbeat.nonces-expired',
					'core/sync/polling-manager'
				)
			).toBe( true );

			pollingManager.unregisterRoom( 'test-room', {
				sendDisconnectSignal: false,
			} );
			expect(
				hasAction(
					'heartbeat.nonces-expired',
					'core/sync/polling-manager'
				)
			).toBe( false );
		} );

		it( 'resumes polling for a newly-registered room after a generic 403 paused polling', async () => {
			mockPostSyncUpdate.mockResolvedValueOnce( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			// Next poll: a generic 403 without room details.
			// Polling pauses.
			mockPostSyncUpdate.mockRejectedValueOnce( {
				code: 'rest_cannot_edit',
				message: 'You do not have permission to perform this action.',
				data: { status: 403 },
			} );
			await advancePollingTime( 4000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			// Register a brand-new room. This should kick off a fresh poll
			// cycle — but only if isPolling was reset when the previous
			// cycle stopped.
			mockPostSyncUpdate.mockResolvedValueOnce( {
				rooms: [
					{
						room: 'new-room',
						end_cursor: 1,
						awareness: {},
						updates: [],
					},
				],
			} );
			pollingManager.registerRoom( {
				room: 'new-room',
				doc: createMockDoc( 2 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );
		} );
	} );

	describe( 'room overflow rotation', () => {
		// The outer mock sets MAX_ROOMS_PER_REQUEST to 10. Tests in this
		// block register a primary room plus additional "overflow" rooms
		// to exercise the rotation behavior. With cap=10 and the primary
		// pinned, each request carries 9 overflow slots.
		//
		// Note: the first registerRoom call triggers poll() synchronously,
		// so the first poll's payload contains only the primary room.
		// Overflow rooms registered in the same tick are picked up starting
		// with the second poll, which is when rotation behavior kicks in.

		function registerRoom( pollingMgr: PollingManager, room: string ) {
			pollingMgr.registerRoom( {
				room,
				doc: createMockDoc( 1 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );
		}

		function registerPrimaryAndOverflow(
			pollingMgr: PollingManager,
			overflowCount: number
		): string[] {
			registerRoom( pollingMgr, 'primary' );
			const overflowNames: string[] = [];
			for ( let i = 1; i <= overflowCount; i++ ) {
				const name = `o${ i }`;
				overflowNames.push( name );
				registerRoom( pollingMgr, name );
			}
			return overflowNames;
		}

		function getRoomNames( callIndex: number ): string[] {
			const payload = mockPostSyncUpdate.mock.calls[ callIndex ][ 0 ] as {
				rooms: { room: string }[];
			};
			return payload.rooms.map( ( r ) => r.room );
		}

		it( 'sends every room in a single request when the count is at or under the cap', async () => {
			mockPostSyncUpdate.mockResolvedValue( { rooms: [] } );

			// Primary + 9 overflow = 10 rooms, exactly at the cap.
			const overflow = registerPrimaryAndOverflow( pollingManager, 9 );

			await advancePollingTime( 0 );
			await advancePollingTime( 4000 );

			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			// First poll fires synchronously with only the primary room.
			expect( getRoomNames( 0 ) ).toEqual( [ 'primary' ] );

			// Second poll includes every registered room in a single
			// request (fast path since total rooms === cap).
			expect( getRoomNames( 1 ) ).toEqual( [ 'primary', ...overflow ] );
		} );

		it( 'caps each request at MAX_ROOMS_PER_REQUEST and always includes the primary room', async () => {
			mockPostSyncUpdate.mockResolvedValue( { rooms: [] } );

			// Primary + 11 overflow = 12 rooms, over the cap of 10.
			registerPrimaryAndOverflow( pollingManager, 11 );

			await advancePollingTime( 0 );
			await advancePollingTime( 4000 );
			await advancePollingTime( 4000 );

			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			// First poll: only the primary room was registered yet.
			expect( getRoomNames( 0 ) ).toEqual( [ 'primary' ] );

			// Subsequent polls cap at MAX_ROOMS_PER_REQUEST and pin primary.
			for ( let i = 1; i < 3; i++ ) {
				const names = getRoomNames( i );
				expect( names ).toHaveLength( 10 );
				expect( names[ 0 ] ).toBe( 'primary' );
			}
		} );

		it( 'rotates overflow rooms across successive polls until all are covered', async () => {
			mockPostSyncUpdate.mockResolvedValue( { rooms: [] } );

			// Primary + 15 overflow = 16 rooms. Skipping the primary-only
			// first poll, two subsequent rotation polls send 18 slots —
			// enough to cover every overflow room at least once.
			const overflow = registerPrimaryAndOverflow( pollingManager, 15 );

			await advancePollingTime( 0 );
			await advancePollingTime( 4000 );
			await advancePollingTime( 4000 );

			const overflowSeen = new Set< string >();
			// Skip poll 0 (primary only); inspect rotation polls.
			for ( let i = 1; i < 3; i++ ) {
				for ( const name of getRoomNames( i ) ) {
					if ( name !== 'primary' ) {
						overflowSeen.add( name );
					}
				}
			}

			expect( overflowSeen ).toEqual( new Set( overflow ) );
		} );

		it( 'advances the rotation window so successive polls send different overflow rooms', async () => {
			mockPostSyncUpdate.mockResolvedValue( { rooms: [] } );

			// Primary + 11 overflow rooms, 9 slots per request.
			registerPrimaryAndOverflow( pollingManager, 11 );

			await advancePollingTime( 0 );
			await advancePollingTime( 4000 );
			await advancePollingTime( 4000 );

			// Compare the two rotation polls (poll 0 is primary-only).
			const first = getRoomNames( 1 ).slice( 1 );
			const second = getRoomNames( 2 ).slice( 1 );

			expect( first ).not.toEqual( second );
			// Two rotation polls of 9 slots against 11 overflow rooms
			// cover the entire set.
			expect( new Set( [ ...first, ...second ] ).size ).toBe( 11 );
		} );

		it( 'advances the rotation window even when a poll fails', async () => {
			mockPostSyncUpdate.mockResolvedValueOnce( { rooms: [] } );

			// Primary + 11 overflow rooms, 9 slots per request.
			registerPrimaryAndOverflow( pollingManager, 11 );

			// Poll 1: primary only (fires synchronously at registration).
			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );
			expect( getRoomNames( 0 ) ).toEqual( [ 'primary' ] );

			// Poll 2 fails while sending primary + 9 overflow. The
			// rotation offset should still advance past this window.
			mockPostSyncUpdate.mockRejectedValueOnce( new Error( 'network' ) );
			await advancePollingTime( 4000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			const failedSent = getRoomNames( 1 );
			expect( failedSent ).toHaveLength( 10 );
			expect( failedSent[ 0 ] ).toBe( 'primary' );

			// Poll 3 retries after the failure and should send a different
			// overflow slice, proving the offset advanced despite the error.
			mockPostSyncUpdate.mockResolvedValueOnce( { rooms: [] } );
			await advancePollingTime( 2000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			const retrySent = getRoomNames( 2 );
			expect( retrySent ).toHaveLength( 10 );
			expect( retrySent[ 0 ] ).toBe( 'primary' );
			expect( retrySent ).not.toEqual( failedSent );
		} );

		it( 'chunks the page-hide disconnect beacon so each request stays under the cap', async () => {
			mockPostSyncUpdate.mockResolvedValue( { rooms: [] } );

			// 21 rooms at cap=10 => three beacons (10 + 10 + 1).
			registerPrimaryAndOverflow( pollingManager, 20 );

			// Flush the initial poll so the pagehide test observes
			// postSyncUpdateNonBlocking calls from the page-hide handler only.
			await advancePollingTime( 0 );
			mockPostSyncUpdateNonBlocking.mockClear();

			window.dispatchEvent( new Event( 'pagehide' ) );

			expect( mockPostSyncUpdateNonBlocking ).toHaveBeenCalledTimes( 3 );

			const beaconsSent = mockPostSyncUpdateNonBlocking.mock.calls.map(
				( call ) =>
					( call[ 0 ] as { rooms: { room: string }[] } ).rooms.length
			);
			expect( beaconsSent.every( ( n ) => n <= 10 ) ).toBe( true );
			expect( beaconsSent.reduce( ( a, b ) => a + b, 0 ) ).toBe( 21 );
		} );
	} );

	describe( 'network-aware polling', () => {
		beforeEach( () => {
			// Connection changes count the time already waited with Date.now().
			vi.useFakeTimers( {
				toFake: [ 'clearTimeout', 'setTimeout', 'Date' ],
			} );
		} );

		it( 'keeps the base interval until three successful polls exist when network info is unavailable', async () => {
			mockPerformanceNowForPolls( [
				{ duration: 600 },
				{ duration: 600 },
				{ duration: 600 },
				{ duration: 600 },
			] );
			mockPostSyncUpdate.mockResolvedValue( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc(),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			await advancePollingTime( 3999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			await advancePollingTime( 3999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			await advancePollingTime( 15999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 4 );
		} );

		it( 'widens collaborator polling to 10x after three very slow successful polls without network info', async () => {
			mockPerformanceNowForPolls( [
				{ duration: 1600 },
				{ duration: 1600 },
				{ duration: 1600 },
				{ duration: 1600 },
			] );
			mockPostSyncUpdate.mockResolvedValue(
				syncResponseWithCollaborators
			);

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc(),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			await advancePollingTime( 999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			await advancePollingTime( 999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			await advancePollingTime( 9999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 4 );
		} );

		it( 'returns to the base collaborator interval after three newer fast successful polls', async () => {
			mockPerformanceNowForPolls( [
				{ duration: 1600 },
				{ duration: 1600 },
				{ duration: 1600 },
				{ duration: 400 },
				{ duration: 400 },
				{ duration: 400 },
				{ duration: 400 },
			] );
			mockPostSyncUpdate.mockResolvedValue(
				syncResponseWithCollaborators
			);

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc(),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			await advancePollingTime( 1000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			await advancePollingTime( 1000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			await advancePollingTime( 9999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 4 );

			await advancePollingTime( 3999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 4 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 5 );

			await advancePollingTime( 3999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 5 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 6 );

			await advancePollingTime( 999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 6 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 7 );
		} );

		it( 'uses the Network Information API when available even if successful polls are slow', async () => {
			mockNetworkConnection( '4g' );
			mockPerformanceNowForPolls( [
				{ duration: 2000 },
				{ duration: 2000 },
				{ duration: 2000 },
				{ duration: 2000 },
			] );
			mockPostSyncUpdate.mockResolvedValue( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc(),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			await advancePollingTime( 3999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			await advancePollingTime( 3999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			await advancePollingTime( 3999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 4 );
		} );

		it( 'does not count failed polls toward RTT fallback and keeps the error retry schedule unchanged', async () => {
			mockPerformanceNowForPolls( [
				{ duration: 600 },
				{ duration: 600 },
				{ duration: 600, success: false },
				{ duration: 600 },
				{ duration: 600 },
			] );
			mockPostSyncUpdate
				.mockResolvedValueOnce( syncResponse )
				.mockResolvedValueOnce( syncResponse )
				.mockRejectedValueOnce( new Error( 'timeout' ) )
				.mockResolvedValueOnce( syncResponse )
				.mockResolvedValueOnce( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc(),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			await advancePollingTime( 4000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			await advancePollingTime( 4000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			// The failed poll uses the first solo retry delay (2s), not an
			// RTT-widened interval.
			await advancePollingTime( 1999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 4 );

			// Only the three successful polls count, so the fallback now
			// widens the 4s solo interval to 16s.
			await advancePollingTime( 15999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 4 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 5 );
		} );

		it( 'uses the background-tab interval while hidden even when RTT fallback is active', async () => {
			mockPerformanceNowForPolls( [
				{ duration: 1600 },
				{ duration: 1600 },
				{ duration: 1600 },
				{ duration: 1600 },
				{ duration: 1600 },
			] );
			const deferred = createDeferred< SyncResponse >();
			mockPostSyncUpdate
				.mockResolvedValueOnce( syncResponseWithCollaborators )
				.mockResolvedValueOnce( syncResponseWithCollaborators )
				.mockResolvedValueOnce( syncResponseWithCollaborators )
				.mockReturnValueOnce( deferred.promise )
				.mockResolvedValue( syncResponseWithCollaborators );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc(),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			await advancePollingTime( 1000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			await advancePollingTime( 1000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			await advancePollingTime( 10000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 4 );

			simulateVisibilityChange( 'hidden' );
			deferred.resolve( syncResponseWithCollaborators );

			await advancePollingTime( 0 );

			await advancePollingTime( 24999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 4 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 5 );
		} );

		it( 'clears RTT history when the final room unregisters', async () => {
			mockPerformanceNowForPolls( [
				{ duration: 1600 },
				{ duration: 1600 },
				{ duration: 1600 },
				{ duration: 100 },
				{ duration: 100 },
			] );
			mockPostSyncUpdate.mockResolvedValue( syncResponse );

			pollingManager.registerRoom( {
				room: 'first-room',
				doc: createMockDoc(),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			await advancePollingTime( 4000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );

			await advancePollingTime( 4000 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			pollingManager.unregisterRoom( 'first-room' );

			pollingManager.registerRoom( {
				room: 'second-room',
				doc: createMockDoc( 2 ),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 24999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 3 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 4 );

			await advancePollingTime( 3999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 4 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 5 );
		} );

		it( 'slows active polling on 3g connections', async () => {
			mockNetworkConnection( '3g' );
			mockPostSyncUpdate.mockResolvedValue( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc(),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			await advancePollingTime( 15999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );
		} );

		it( 'caps slow-network polling below the awareness timeout', async () => {
			mockNetworkConnection( 'slow-2g' );
			mockPostSyncUpdate.mockResolvedValue( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc(),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			await advancePollingTime( 24999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );
		} );

		it( 'reschedules pending polling when the connection changes', async () => {
			const network = mockNetworkConnection( '4g' );
			mockPostSyncUpdate.mockResolvedValue( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc(),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			network.setEffectiveType( '3g' );
			network.dispatchChange();

			await advancePollingTime( 3999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			await advancePollingTime( 12001 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );
		} );

		it( 'counts the time already waited when the connection slows down', async () => {
			const network = mockNetworkConnection( '3g' );
			mockPostSyncUpdate.mockResolvedValue( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc(),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			// 15s into the 16s 3g wait, the connection drops to slow-2g.
			await advancePollingTime( 15000 );
			network.setEffectiveType( 'slow-2g' );
			network.dispatchChange();

			// The next poll runs 25s after the previous one, not 25s after
			// the change, so the server never sees a 40s gap.
			await advancePollingTime( 9999 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			await advancePollingTime( 1 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );
		} );

		it( 'polls right away when the connection improves after the new interval has passed', async () => {
			const network = mockNetworkConnection( '3g' );
			mockPostSyncUpdate.mockResolvedValue( syncResponse );

			pollingManager.registerRoom( {
				room: 'test-room',
				doc: createMockDoc(),
				awareness: createMockAwareness(),
				log: vi.fn(),
				onStatusChange: vi.fn(),
			} );

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 1 );

			// 10s into the 16s 3g wait, the connection improves to 4g (4s).
			await advancePollingTime( 10000 );
			network.setEffectiveType( '4g' );
			network.dispatchChange();

			await advancePollingTime( 0 );
			expect( mockPostSyncUpdate ).toHaveBeenCalledTimes( 2 );
		} );
	} );
} );
