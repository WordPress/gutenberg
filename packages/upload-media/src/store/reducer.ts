import {
	type AccumulateSubSizeAction,
	type AddAction,
	type AddOperationsAction,
	type AddWarningAction,
	type CacheBlobUrlAction,
	type CancelAction,
	ItemStatus,
	type OperationFinishAction,
	type OperationStartAction,
	type PauseItemAction,
	type PauseQueueAction,
	type QueueItem,
	type RecordSubSizeErrorAction,
	type RemoveAction,
	type ResumeItemAction,
	type ResumeQueueAction,
	type RetryItemAction,
	type RevokeBlobUrlsAction,
	type ScheduleRetryAction,
	type State,
	Type,
	type UnknownAction,
	type UpdateProgressAction,
	type UpdateSettingsAction,
} from './types';
import { isSizeAboveLimitError, isStorageLimitError } from '../upload-error';
import {
	DEFAULT_MAX_CONCURRENT_UPLOADS,
	DEFAULT_MAX_CONCURRENT_IMAGE_PROCESSING,
	DEFAULT_RETRY_SETTINGS,
} from './constants';

const noop = () => {};

/**
 * Ranks how much an error explains the other sub-size failures, so the
 * reducer can keep the most specific cause instead of whichever arrived
 * first. A storage limit error outranks an upload limit error, which in
 * turn outranks a generic failure.
 *
 * @param error The recorded or incoming sub-size error.
 * @return Higher number means more specific.
 */
function subSizeErrorRank( error: unknown ): number {
	if ( isStorageLimitError( error ) ) {
		return 2;
	}
	if ( isSizeAboveLimitError( error ) ) {
		return 1;
	}
	return 0;
}

const DEFAULT_STATE: State = {
	queue: [],
	queueStatus: 'active',
	blobUrls: {},
	settings: {
		mediaUpload: noop,
		maxConcurrentUploads: DEFAULT_MAX_CONCURRENT_UPLOADS,
		maxConcurrentImageProcessing: DEFAULT_MAX_CONCURRENT_IMAGE_PROCESSING,
		retry: { ...DEFAULT_RETRY_SETTINGS },
	},
	failureCount: 0,
	warnings: [],
};

type Action =
	| AccumulateSubSizeAction
	| AddAction
	| AddWarningAction
	| RecordSubSizeErrorAction
	| RemoveAction
	| CancelAction
	| RetryItemAction
	| ScheduleRetryAction
	| PauseItemAction
	| ResumeItemAction
	| PauseQueueAction
	| ResumeQueueAction
	| AddOperationsAction
	| OperationFinishAction
	| OperationStartAction
	| CacheBlobUrlAction
	| RevokeBlobUrlsAction
	| UpdateProgressAction
	| UpdateSettingsAction
	| UnknownAction;

function reducer(
	state = DEFAULT_STATE,
	action: Action = { type: Type.Unknown }
) {
	switch ( action.type ) {
		case Type.PauseQueue: {
			return {
				...state,
				queueStatus: 'paused',
			};
		}

		case Type.ResumeQueue: {
			return {
				...state,
				queueStatus: 'active',
			};
		}

		case Type.PauseItem:
			return {
				...state,
				queue: state.queue.map( ( item ): QueueItem =>
					item.id === action.id
						? {
								...item,
								status: ItemStatus.Paused,
							}
						: item
				),
			};

		case Type.ResumeItem:
			return {
				...state,
				queue: state.queue.map( ( item ): QueueItem =>
					item.id === action.id
						? {
								...item,
								status: ItemStatus.Processing,
							}
						: item
				),
			};

		case Type.Add:
			return {
				...state,
				queue: [ ...state.queue, action.item ],
			};

		case Type.Cancel: {
			/*
			 * Only top-level items count as failures. A sub-size that fails on
			 * its own does not stop the attachment from being uploaded, and a
			 * sub-size failure bad enough to sink the whole attachment cancels
			 * the parent too - which is the cancellation counted here.
			 */
			const cancelled = state.queue.find(
				( item ) => item.id === action.id
			);
			return {
				...state,
				failureCount:
					cancelled && ! cancelled.parentId
						? state.failureCount + 1
						: state.failureCount,
				queue: state.queue.map( ( item ): QueueItem =>
					item.id === action.id
						? {
								...item,
								error: action.error,
							}
						: item
				),
			};
		}

		case Type.RetryItem:
			return {
				...state,
				queue: state.queue.map( ( item ): QueueItem =>
					item.id === action.id
						? {
								...item,
								status: ItemStatus.Processing,
								error: undefined,
								retryCount: ( item.retryCount ?? 0 ) + 1,
								abortController: new AbortController(),
								/*
								 * The failed operation is still recorded on
								 * the item: nothing finishes it when it
								 * fails, and while the item waits out the
								 * backoff that is what keeps it out of the
								 * concurrency pools. Clear it now that the
								 * item is about to run again, so processItem
								 * does not mistake it for an operation still
								 * in flight and skip the retry.
								 */
								currentOperation: undefined,
							}
						: item
				),
			};

		case Type.ScheduleRetry:
			return {
				...state,
				queue: state.queue.map( ( item ): QueueItem =>
					item.id === action.id
						? {
								...item,
								status: ItemStatus.PendingRetry,
								error: action.error,
								retryCount: action.retryCount,
								nextRetryTimestamp: action.nextRetryTimestamp,
							}
						: item
				),
			};

		case Type.Remove:
			return {
				...state,
				queue: state.queue.filter( ( item ) => item.id !== action.id ),
			};

		case Type.OperationStart: {
			return {
				...state,
				queue: state.queue.map( ( item ): QueueItem =>
					item.id === action.id
						? {
								...item,
								currentOperation: action.operation,
							}
						: item
				),
			};
		}

		case Type.AddOperations:
			return {
				...state,
				queue: state.queue.map( ( item ): QueueItem => {
					if ( item.id !== action.id ) {
						return item;
					}

					return {
						...item,
						operations: [
							...( item.operations || [] ),
							...action.operations,
						],
					};
				} ),
			};

		case Type.OperationFinish:
			return {
				...state,
				queue: state.queue.map( ( item ): QueueItem => {
					if ( item.id !== action.id ) {
						return item;
					}

					const operations = item.operations
						? item.operations.slice( 1 )
						: [];

					// Prevent an empty object if there's no attachment data.
					const attachment =
						item.attachment || action.item.attachment
							? {
									...item.attachment,
									...action.item.attachment,
								}
							: undefined;

					return {
						...item,
						currentOperation: undefined,
						operations,
						...action.item,
						attachment,
						additionalData: {
							...item.additionalData,
							...action.item.additionalData,
						},
					};
				} ),
			};

		case Type.CacheBlobUrl: {
			const blobUrls = state.blobUrls[ action.id ] || [];
			return {
				...state,
				blobUrls: {
					...state.blobUrls,
					[ action.id ]: [ ...blobUrls, action.blobUrl ],
				},
			};
		}

		case Type.RevokeBlobUrls: {
			const newBlobUrls = { ...state.blobUrls };
			delete newBlobUrls[ action.id ];

			return {
				...state,
				blobUrls: newBlobUrls,
			};
		}

		case Type.UpdateProgress:
			return {
				...state,
				queue: state.queue.map( ( item ): QueueItem =>
					item.id === action.id
						? {
								...item,
								progress: action.progress,
							}
						: item
				),
			};

		case Type.AccumulateSubSize:
			return {
				...state,
				queue: state.queue.map( ( item ): QueueItem =>
					item.id === action.id
						? {
								...item,
								subSizes: [
									...( item.subSizes || [] ),
									action.subSize,
								],
							}
						: item
				),
			};

		case Type.RecordSubSizeError:
			return {
				...state,
				queue: state.queue.map( ( item ): QueueItem => {
					if ( item.id !== action.id ) {
						return item;
					}
					// A more specific cause explains the vaguer failures
					// too, so it replaces an earlier, less specific one.
					// Storage stays on top: it alone explains why the
					// original-size variants failed.
					const keepsCurrent =
						item.subSizeError &&
						subSizeErrorRank( action.error ) <=
							subSizeErrorRank( item.subSizeError );
					return keepsCurrent
						? item
						: { ...item, subSizeError: action.error };
				} ),
			};

		case Type.AddWarning:
			return {
				...state,
				warnings: [ ...state.warnings, action.warning ],
			};

		case Type.UpdateSettings: {
			return {
				...state,
				settings: {
					...state.settings,
					...action.settings,
				},
			};
		}
	}

	return state;
}

export default reducer;
