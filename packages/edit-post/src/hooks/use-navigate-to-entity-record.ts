import { useCallback, useReducer } from '@wordpress/element';
import { useSelect, useDispatch, useRegistry } from '@wordpress/data';
import { store as editorStore } from '@wordpress/editor';
import { store as coreStore } from '@wordpress/core-data';
import { unlock } from '../lock-unlock';
import type {
	PostHistoryAction,
	PostHistoryItem,
	PostReference,
} from './types';

/**
 * A hook that records the 'entity' history in the post editor as a user
 * navigates between editing a post and editing the post template or patterns.
 *
 * Implemented as a stack, so a little similar to the browser history API.
 *
 * Used to control displaying UI elements like the back button.
 *
 * @param initialPostId        The post id of the post when the editor loaded.
 * @param initialPostType      The post type of the post when the editor loaded.
 * @param defaultRenderingMode The rendering mode to switch to when navigating.
 *
 * @return An object containing the `currentPost` variable and
 *         `onNavigateToEntityRecord` and `onNavigateToPreviousEntityRecord` functions.
 */
export default function useNavigateToEntityRecord(
	initialPostId: number,
	initialPostType: string,
	defaultRenderingMode: string
) {
	const registry = useRegistry();
	const [ postHistory, dispatch ] = useReducer(
		(
			historyState: PostHistoryItem[],
			{
				type,
				post,
				previousRenderingMode,
				selectedBlockClientId,
			}: PostHistoryAction
		) => {
			if ( type === 'push' ) {
				// Update the current item with the selected block clientId before pushing new item
				const updatedHistory = [ ...historyState ];
				const currentIndex = updatedHistory.length - 1;
				updatedHistory[ currentIndex ] = {
					...updatedHistory[ currentIndex ],
					selectedBlockClientId,
				};
				return [ ...updatedHistory, { post, previousRenderingMode } ];
			}
			if ( type === 'pop' ) {
				// Remove the current item from history
				if ( historyState.length > 1 ) {
					return historyState.slice( 0, -1 );
				}
			}
			return historyState;
		},
		[
			{
				post: { postId: initialPostId, postType: initialPostType },
			},
		]
	);
	const { post, previousRenderingMode } =
		postHistory[ postHistory.length - 1 ];

	const { getRenderingMode } = useSelect( editorStore );
	const { setRenderingMode, openRevisionOfPost } = unlock(
		useDispatch( editorStore )
	);
	const { editEntityRecord } = useDispatch( coreStore );

	const onNavigateToEntityRecord = useCallback(
		( params: PostReference ) => {
			// Read entity selection (already has external IDs from onChangeSelection)
			const entityEdits = registry
				.select( coreStore )
				.getEntityRecordEdits( 'postType', post.postType, post.postId );
			const externalClientId =
				entityEdits?.selection?.selectionStart?.clientId ?? null;

			dispatch( {
				type: 'push',
				post: { postId: params.postId, postType: params.postType },
				// Save the current rendering mode so we can restore it when navigating back.
				previousRenderingMode: getRenderingMode(),
				selectedBlockClientId: externalClientId,
			} );
			setRenderingMode( defaultRenderingMode );
			if ( params.revisionId ) {
				openRevisionOfPost( {
					postType: params.postType,
					postId: params.postId,
					revisionId: params.revisionId,
				} );
			}
		},
		[
			openRevisionOfPost,
			registry,
			post.postType,
			post.postId,
			getRenderingMode,
			setRenderingMode,
			defaultRenderingMode,
		]
	);

	const onNavigateToPreviousEntityRecord = useCallback( () => {
		// Get the item we're navigating back to (second to last in history)
		// to set its selection on the entity record
		if ( postHistory.length > 1 ) {
			const previousItem = postHistory[ postHistory.length - 2 ];

			if ( previousItem.selectedBlockClientId ) {
				// Set the selection on the entity we're navigating back to
				editEntityRecord(
					'postType',
					previousItem.post.postType,
					previousItem.post.postId,
					{
						selection: {
							selectionStart: {
								clientId: previousItem.selectedBlockClientId,
							},
							selectionEnd: {
								clientId: previousItem.selectedBlockClientId,
							},
						},
					},
					{ undoIgnore: true }
				);
			}
		}
		dispatch( {
			type: 'pop',
		} );
		if ( previousRenderingMode ) {
			setRenderingMode( previousRenderingMode );
		}
	}, [
		setRenderingMode,
		previousRenderingMode,
		postHistory,
		editEntityRecord,
	] );

	return {
		currentPost: post,
		onNavigateToEntityRecord,
		onNavigateToPreviousEntityRecord:
			postHistory.length > 1
				? onNavigateToPreviousEntityRecord
				: undefined,
	};
}
