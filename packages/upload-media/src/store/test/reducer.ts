import { describe, expect, it, vi } from 'vitest';
import reducer from '../reducer';
import {
	ItemStatus,
	OperationType,
	type QueueItem,
	type State,
	Type,
} from '../types';

describe( 'reducer', () => {
	describe( `${ Type.Add }`, () => {
		it( 'adds an item to the queue', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.Add,
				item: {
					id: '2',
					status: ItemStatus.Processing,
				} as QueueItem,
			} );

			expect( state ).toEqual( {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: expect.any( Function ),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
					} as QueueItem,
					{
						id: '2',
						status: ItemStatus.Processing,
					},
				],
			} );
		} );
	} );

	describe( `${ Type.Cancel }`, () => {
		it( 'removes an item from the queue', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
					} as QueueItem,
					{
						id: '2',
						status: ItemStatus.Processing,
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.Cancel,
				id: '2',
				error: new Error(),
			} );

			expect( state ).toEqual( {
				queueStatus: 'active',
				failureCount: 1,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: expect.any( Function ),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
					},
					{
						id: '2',
						status: ItemStatus.Processing,
						error: expect.any( Error ),
					},
				],
			} );
		} );

		it( 'does not count a sub-size failure as a failed upload', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
					} as QueueItem,
					{
						id: '1-thumb',
						parentId: '1',
						status: ItemStatus.Processing,
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.Cancel,
				id: '1-thumb',
				error: new Error(),
			} );

			expect( state.failureCount ).toBe( 0 );
		} );

		it( 'does not count a cancellation for an item that already left the queue', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 2,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [],
			};
			const state = reducer( initialState, {
				type: Type.Cancel,
				id: '1',
				error: new Error(),
			} );

			expect( state.failureCount ).toBe( 2 );
		} );
	} );

	describe( `${ Type.Remove }`, () => {
		it( 'removes an item from the queue', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
					} as QueueItem,
					{
						id: '2',
						status: ItemStatus.Processing,
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.Remove,
				id: '1',
			} );

			expect( state ).toEqual( {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: expect.any( Function ),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '2',
						status: ItemStatus.Processing,
					},
				],
			} );
		} );
	} );

	describe( `${ Type.AddOperations }`, () => {
		it( 'appends operations to the list', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
						operations: [ OperationType.Upload ],
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.AddOperations,
				id: '1',
				operations: [ OperationType.Upload ],
			} );

			expect( state ).toEqual( {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: expect.any( Function ),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
						operations: [
							OperationType.Upload,
							OperationType.Upload,
						],
					},
				],
			} );
		} );
	} );

	describe( `${ Type.OperationStart }`, () => {
		it( 'marks an item as processing', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
						operations: [ OperationType.Upload ],
					} as QueueItem,
					{
						id: '2',
						status: ItemStatus.Processing,
						operations: [ OperationType.Upload ],
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.OperationStart,
				id: '2',
				operation: OperationType.Upload,
			} );

			expect( state ).toEqual( {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: expect.any( Function ),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
						operations: [ OperationType.Upload ],
					},
					{
						id: '2',
						status: ItemStatus.Processing,
						operations: [ OperationType.Upload ],
						currentOperation: OperationType.Upload,
					},
				],
			} );
		} );
	} );

	describe( `${ Type.OperationFinish }`, () => {
		it( 'marks an item as processing', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						additionalData: {},
						attachment: {},
						status: ItemStatus.Processing,
						operations: [ OperationType.Upload ],
						currentOperation: OperationType.Upload,
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.OperationFinish,
				id: '1',
				item: {},
			} );

			expect( state ).toEqual( {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: expect.any( Function ),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						additionalData: {},
						attachment: {},
						status: ItemStatus.Processing,
						currentOperation: undefined,
						operations: [],
					},
				],
			} );
		} );
	} );

	describe( `${ Type.PauseItem }`, () => {
		it( 'pauses a specific item', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
					} as QueueItem,
					{
						id: '2',
						status: ItemStatus.Processing,
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.PauseItem,
				id: '2',
			} );

			expect( state.queue[ 0 ].status ).toBe( ItemStatus.Processing );
			expect( state.queue[ 1 ].status ).toBe( ItemStatus.Paused );
		} );
	} );

	describe( `${ Type.ResumeItem }`, () => {
		it( 'resumes a paused item', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Paused,
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.ResumeItem,
				id: '1',
			} );

			expect( state.queue[ 0 ].status ).toBe( ItemStatus.Processing );
		} );
	} );

	describe( `${ Type.RetryItem }`, () => {
		it( 'retries a failed item', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
						error: new Error( 'Upload failed' ),
						retryCount: 0,
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.RetryItem,
				id: '1',
			} );

			expect( state.queue[ 0 ].status ).toBe( ItemStatus.Processing );
			expect( state.queue[ 0 ].error ).toBeUndefined();
			expect( state.queue[ 0 ].retryCount ).toBe( 1 );
		} );

		it( 'increments retry count on subsequent retries', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
						error: new Error( 'Upload failed' ),
						retryCount: 2,
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.RetryItem,
				id: '1',
			} );

			expect( state.queue[ 0 ].retryCount ).toBe( 3 );
		} );

		it( 'creates a fresh AbortController when retrying', () => {
			const oldController = new AbortController();
			oldController.abort();
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.PendingRetry,
						error: new Error( 'Upload failed' ),
						retryCount: 1,
						abortController: oldController,
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.RetryItem,
				id: '1',
			} );

			expect( state.queue[ 0 ].abortController ).toBeInstanceOf(
				AbortController
			);
			expect( state.queue[ 0 ].abortController ).not.toBe(
				oldController
			);
			expect( state.queue[ 0 ].abortController?.signal.aborted ).toBe(
				false
			);
		} );
	} );

	describe( `${ Type.ScheduleRetry }`, () => {
		it( 'sets item status to PendingRetry', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.ScheduleRetry,
				id: '1',
				error: new Error( 'Network error' ),
				retryCount: 0,
				nextRetryTimestamp: Date.now() + 1000,
			} );

			expect( state.queue[ 0 ].status ).toBe( ItemStatus.PendingRetry );
		} );

		it( 'sets error from action', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
					} as QueueItem,
				],
			};
			const error = new Error( 'Network error' );
			const state = reducer( initialState, {
				type: Type.ScheduleRetry,
				id: '1',
				error,
				retryCount: 0,
				nextRetryTimestamp: Date.now() + 1000,
			} );

			expect( state.queue[ 0 ].error ).toBe( error );
		} );

		it( 'does not modify other items in queue', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
					} as QueueItem,
					{
						id: '2',
						status: ItemStatus.Queued,
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.ScheduleRetry,
				id: '1',
				error: new Error( 'Network error' ),
				retryCount: 0,
				nextRetryTimestamp: Date.now() + 1000,
			} );

			expect( state.queue[ 0 ].status ).toBe( ItemStatus.PendingRetry );
			expect( state.queue[ 1 ].status ).toBe( ItemStatus.Queued );
			expect( state.queue[ 1 ].error ).toBeUndefined();
		} );
	} );

	describe( `${ Type.PauseQueue }`, () => {
		it( 'transitions queueStatus from active to paused', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [],
			};
			const state = reducer( initialState, {
				type: Type.PauseQueue,
			} );

			expect( state.queueStatus ).toBe( 'paused' );
		} );

		it( 'is idempotent when queue is already paused', () => {
			const initialState: State = {
				queueStatus: 'paused',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [],
			};
			const state = reducer( initialState, {
				type: Type.PauseQueue,
			} );

			expect( state.queueStatus ).toBe( 'paused' );
		} );

		it( 'preserves other state fields', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: { '1': [ 'blob:foo' ] },
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.PauseQueue,
			} );

			expect( state.queue ).toEqual( initialState.queue );
			expect( state.blobUrls ).toEqual( initialState.blobUrls );
		} );
	} );

	describe( `${ Type.ResumeQueue }`, () => {
		it( 'transitions queueStatus from paused to active', () => {
			const initialState: State = {
				queueStatus: 'paused',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [],
			};
			const state = reducer( initialState, {
				type: Type.ResumeQueue,
			} );

			expect( state.queueStatus ).toBe( 'active' );
		} );

		it( 'is idempotent when queue is already active', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [],
			};
			const state = reducer( initialState, {
				type: Type.ResumeQueue,
			} );

			expect( state.queueStatus ).toBe( 'active' );
		} );

		it( 'preserves item statuses', () => {
			const initialState: State = {
				queueStatus: 'paused',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.PendingRetry,
					} as QueueItem,
					{
						id: '2',
						status: ItemStatus.Processing,
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.ResumeQueue,
			} );

			expect( state.queue[ 0 ].status ).toBe( ItemStatus.PendingRetry );
			expect( state.queue[ 1 ].status ).toBe( ItemStatus.Processing );
		} );
	} );

	describe( `${ Type.UpdateProgress }`, () => {
		it( 'updates the progress of an item', () => {
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [
					{
						id: '1',
						status: ItemStatus.Processing,
						progress: 0,
					} as QueueItem,
				],
			};
			const state = reducer( initialState, {
				type: Type.UpdateProgress,
				id: '1',
				progress: 50,
			} );

			expect( state.queue[ 0 ].progress ).toBe( 50 );
		} );
	} );

	describe( `${ Type.RecordSubSizeError }`, () => {
		const storageError = Object.assign( new Error( 'No space' ), {
			code: 'STORAGE_LIMIT_REACHED',
		} );
		const networkError = new Error( 'Network request failed' );

		const reduce = ( subSizeError: Error | undefined, error: Error ) =>
			reducer(
				{
					queueStatus: 'active',
					failureCount: 0,
					warnings: [],
					blobUrls: {},
					settings: {
						mediaUpload: vi.fn(),
						maxConcurrentUploads: 5,
						maxConcurrentImageProcessing: 2,
					},
					queue: [
						{
							id: '1',
							status: ItemStatus.Processing,
							subSizeError,
						} as QueueItem,
					],
				},
				{ type: Type.RecordSubSizeError, id: '1', error }
			).queue[ 0 ].subSizeError;

		it( 'records the first error', () => {
			expect( reduce( undefined, networkError ) ).toBe( networkError );
		} );

		it( 'keeps the first error when a later one is of the same kind', () => {
			expect( reduce( networkError, new Error( 'Again' ) ) ).toBe(
				networkError
			);
		} );

		it( 'prefers a storage limit error over an earlier error', () => {
			expect( reduce( networkError, storageError ) ).toBe( storageError );
		} );

		it( 'keeps a storage limit error over a later error', () => {
			expect( reduce( storageError, networkError ) ).toBe( storageError );
		} );
	} );

	describe( `${ Type.AddWarning }`, () => {
		it( 'appends the warning', () => {
			const first = { id: '1', code: 'GENERAL', message: 'First' };
			const second = { id: '2', code: 'GENERAL', message: 'Second' };
			const initialState: State = {
				queueStatus: 'active',
				failureCount: 0,
				warnings: [ first ],
				blobUrls: {},
				settings: {
					mediaUpload: vi.fn(),
					maxConcurrentUploads: 5,
					maxConcurrentImageProcessing: 2,
				},
				queue: [],
			};

			const state = reducer( initialState, {
				type: Type.AddWarning,
				warning: second,
			} );

			expect( state.warnings ).toEqual( [ first, second ] );
		} );
	} );

	describe( 'LoadPersisted', () => {
		it( 'appends loaded items to the queue', () => {
			const item = {
				id: 'p1',
				status: ItemStatus.PendingResume,
			} as any;
			const state = reducer( undefined, {
				type: Type.LoadPersisted,
				items: [ item ],
			} as any );
			expect( state.queue ).toHaveLength( 1 );
			expect( state.queue[ 0 ].id ).toBe( 'p1' );
		} );

		it( 'skips items already present in the queue', () => {
			const existing = {
				id: 'p1',
				status: ItemStatus.Processing,
			} as any;
			const initial = {
				...reducer( undefined, { type: Type.Unknown } as any ),
				queue: [ existing ],
			};
			const state = reducer( initial, {
				type: Type.LoadPersisted,
				items: [
					{ id: 'p1', status: ItemStatus.PendingResume } as any,
					{ id: 'p2', status: ItemStatus.PendingResume } as any,
				],
			} as any );
			expect( state.queue ).toHaveLength( 2 );
			// The existing item keeps its current state.
			expect( state.queue[ 0 ] ).toBe( existing );
			expect( state.queue[ 1 ].id ).toBe( 'p2' );
		} );
	} );

	describe( 'RegisterCallbacks', () => {
		it( 'attaches callbacks to the matching item', () => {
			const onChange = vi.fn();
			const initial = {
				...reducer( undefined, { type: Type.Unknown } as any ),
				queue: [
					{ id: 'p1', status: ItemStatus.PendingResume } as any,
				],
			};
			const state = reducer( initial, {
				type: Type.RegisterCallbacks,
				id: 'p1',
				onChange,
			} as any );
			expect( state.queue[ 0 ].onChange ).toBe( onChange );
		} );

		it( 'preserves existing callbacks when an action field is undefined', () => {
			const existingOnError = vi.fn();
			const initial = {
				...reducer( undefined, { type: Type.Unknown } as any ),
				queue: [
					{
						id: 'p1',
						status: ItemStatus.PendingResume,
						onError: existingOnError,
					} as any,
				],
			};
			const state = reducer( initial, {
				type: Type.RegisterCallbacks,
				id: 'p1',
				onChange: vi.fn(),
				// onError deliberately omitted
			} as any );
			expect( state.queue[ 0 ].onError ).toBe( existingOnError );
		} );
	} );
} );
