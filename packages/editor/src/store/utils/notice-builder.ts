import { __ } from '@wordpress/i18n';
import { ATTACHMENT_POST_TYPE } from '../constants';
import type {
	NoticeAction,
	SaveFailData,
	SaveSuccessData,
	TrashFailData,
} from './types';

const AUTO_SAVE_FAILURE_NOTICE = __(
	'Auto-save failed. You can also save manually.'
);

const AUTO_SAVE_NO_RESPONSE_FAILURE_NOTICE = __(
	'Auto-save failed because there was no response from the server. You can also save manually.'
);

const AUTO_SAVE_OFFLINE_FAILURE_NOTICE = __(
	'Auto-save failed because you were offline. You can also save manually once you’re back online.'
);

/**
 * Builds the arguments for a success notification dispatch.
 *
 * @param data Incoming data to build the arguments from.
 *
 * @return Arguments for dispatch. An empty array signals no
 *         notification should be sent.
 */
export function getNotificationArgumentsForSaveSuccess(
	data: SaveSuccessData
) {
	const { previousPost, post, postType } = data;
	// Autosaves are neither shown a notice nor redirected.
	if ( data.options?.isAutosave ) {
		return [];
	}

	const publishStatus = [ 'publish', 'private', 'future' ];
	const isPublished = publishStatus.includes( previousPost.status! );
	const willPublish = publishStatus.includes( post.status! );
	const willTrash =
		post.status === 'trash' && previousPost.status !== 'trash';

	let noticeMessage;
	let shouldShowLink = postType?.viewable ?? false;
	let isDraft;

	// Always should a notice, which will be spoken for accessibility.
	if ( willTrash ) {
		noticeMessage = postType.labels.item_trashed;
		shouldShowLink = false;
	} else if ( post.type === ATTACHMENT_POST_TYPE ) {
		// Attachments should always show a simple updated message because they don't have a draft state.
		noticeMessage = __( 'Media updated.' );
		shouldShowLink = false;
	} else if ( ! isPublished && ! willPublish ) {
		// If saving a non-published post, don't show notice.
		noticeMessage =
			postType?.labels?.item_draft_saved ?? __( 'Draft saved.' );
		isDraft = true;
	} else if ( isPublished && ! willPublish ) {
		// If undoing publish status, show specific notice.
		noticeMessage = postType.labels.item_reverted_to_draft;
		shouldShowLink = false;
	} else if ( ! isPublished && willPublish ) {
		// If publishing or scheduling a post, show the corresponding
		// publish message.
		noticeMessage = (
			{
				publish: postType.labels.item_published,
				private: postType.labels.item_published_privately,
				future: postType.labels.item_scheduled,
			} as Record< string, string >
		 )[ post.status! ];
	} else {
		// Generic fallback notice.
		noticeMessage = postType.labels.item_updated;
	}

	const actions: NoticeAction[] = [];
	if ( shouldShowLink ) {
		actions.push( {
			label: isDraft ? __( 'View Preview' ) : postType.labels.view_item,
			url: post.link,
			openInNewTab: true,
		} );
	}
	return [
		noticeMessage,
		{
			id: 'editor-save',
			type: 'snackbar',
			actions,
		},
	];
}

/**
 * Builds the fail notification arguments for dispatch.
 *
 * @param data Incoming data to build the arguments with.
 *
 * @return Arguments for dispatch. An empty array signals no
 *         notification should be sent.
 */
export function getNotificationArgumentsForSaveFail( data: SaveFailData ) {
	const { post, edits, error, options } = data;
	if ( error && 'rest_autosave_no_changes' === error.code ) {
		// Autosave requested a new autosave, but there were no changes. This shouldn't
		// result in an error notice for the user.
		return [];
	}

	const publishStatus = [ 'publish', 'private', 'future' ];
	const isPublished = publishStatus.indexOf( post.status! ) !== -1;
	const id = options?.isAutosave ? 'editor-autosave' : 'editor-save';

	if ( error.code === 'offline_error' ) {
		const messages: Record< string, string > = {
			publish: __(
				'Publishing failed because you were offline. Please verify your connection and try again.'
			),
			private: __(
				'Publishing failed because you were offline. Please verify your connection and try again.'
			),
			future: __(
				'Scheduling failed because you were offline. Please verify your connection and try again.'
			),
			default: isPublished
				? __(
						'Updating failed because you were offline. Please verify your connection and try again.'
					)
				: __(
						'Saving failed because you were offline. Please verify your connection and try again.'
					),
		};

		let noticeMessage =
			! isPublished && edits.status! in messages
				? messages[ edits.status! ]
				: messages.default;

		if ( options?.isAutosave ) {
			noticeMessage = AUTO_SAVE_OFFLINE_FAILURE_NOTICE;
		}

		return [ noticeMessage, { id } ];
	}

	const messages: Record< string, string > = {
		publish: __(
			'Publishing failed. Keep this page open and try publishing again.'
		),
		private: __(
			'Publishing failed. Keep this page open and try publishing again.'
		),
		future: __(
			'Scheduling failed. Keep this page open and try scheduling again.'
		),
		default: isPublished
			? __(
					'Updating failed. Keep this page open and try updating again.'
				)
			: __( 'Saving failed. Keep this page open and try saving again.' ),
	};

	let noticeMessage =
		! isPublished && edits.status! in messages
			? messages[ edits.status! ]
			: messages.default;

	if ( options?.isAutosave ) {
		noticeMessage =
			error.code === 'fetch_error' || error.code === 'timeout_error'
				? AUTO_SAVE_NO_RESPONSE_FAILURE_NOTICE
				: AUTO_SAVE_FAILURE_NOTICE;
	}

	return [ noticeMessage, { id } ];
}

/**
 * Builds the trash fail notification arguments for dispatch.
 *
 * @param data
 *
 * @return Arguments for dispatch.
 */
export function getNotificationArgumentsForTrashFail( data: TrashFailData ) {
	return [
		data.error.message && data.error.code !== 'unknown_error'
			? data.error.message
			: __( 'Trashing failed' ),
		{
			id: 'editor-trash-fail',
		},
	];
}
