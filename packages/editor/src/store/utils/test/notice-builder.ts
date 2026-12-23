import { describe, expect, it } from 'vitest';
import {
	getNotificationArgumentsForSaveSuccess,
	getNotificationArgumentsForSaveFail,
	getNotificationArgumentsForTrashFail,
} from '../notice-builder';

describe( 'getNotificationArgumentsForSaveSuccess()', () => {
	const postType = {
		labels: {
			item_reverted_to_draft: 'draft',
			item_published: 'publish',
			item_published_privately: 'private',
			item_scheduled: 'scheduled',
			item_updated: 'updated',
			view_item: 'view',
			item_trashed: 'trash',
		},
		viewable: false,
	};
	const previousPost = {
		status: 'publish',
		link: 'some_link',
	};
	const post = { ...previousPost };
	const defaultExpectedAction = {
		id: 'editor-save',
		actions: [],
		type: 'snackbar',
	};
	const saveSuccessCases: [
		string,
		[ string, string, boolean ],
		unknown[],
	][] = [
		[
			'when previous post is not published and post will not be published',
			[ 'draft', 'draft', false ],
			[ 'Draft saved.', defaultExpectedAction ],
		],
		[
			'when previous post is published and post will be unpublished',
			[ 'publish', 'draft', false ],
			[ 'draft', defaultExpectedAction ],
		],
		[
			'when previous post is not published and post will be published',
			[ 'draft', 'publish', false ],
			[ 'publish', defaultExpectedAction ],
		],
		[
			'when previous post is not published and post will be privately ' +
				'published',
			[ 'draft', 'private', false ],
			[ 'private', defaultExpectedAction ],
		],
		[
			'when previous post is not published and post will be scheduled for ' +
				'publishing',
			[ 'draft', 'future', false ],
			[ 'scheduled', defaultExpectedAction ],
		],
		[
			'when both are considered published',
			[ 'private', 'publish', false ],
			[ 'updated', defaultExpectedAction ],
		],
		[
			'when both are considered published and the post type is viewable',
			[ 'private', 'publish', true ],
			[
				'updated',
				{
					...defaultExpectedAction,
					actions: [
						{ label: 'view', openInNewTab: true, url: 'some_link' },
					],
				},
			],
		],
		[
			'when post will be trashed',
			[ 'publish', 'trash', true ],
			[ 'trash', defaultExpectedAction ],
		],
	];
	saveSuccessCases.forEach(
		( [
			description,
			[ previousPostStatus, postStatus, isViewable ],
			expectedValue,
		] ) => {
			it( description, () => {
				previousPost.status = previousPostStatus;
				post.status = postStatus;
				postType.viewable = isViewable;
				expect(
					getNotificationArgumentsForSaveSuccess( {
						previousPost,
						post,
						postType,
					} )
				).toEqual( expectedValue );
			} );
		}
	);
	it( 'uses the item_draft_saved label when saving a draft', () => {
		expect(
			getNotificationArgumentsForSaveSuccess( {
				previousPost: { status: 'draft' },
				post: { status: 'draft' },
				postType: {
					labels: { ...postType.labels, item_draft_saved: 'drafted' },
					viewable: false,
				},
			} )
		).toEqual( [ 'drafted', defaultExpectedAction ] );
	} );
} );
describe( 'getNotificationArgumentsForSaveFail()', () => {
	const error = { code: '42', message: 'Something went wrong.' };
	const post = { status: 'publish' };
	const edits = { status: 'publish' };
	const defaultExpectedAction = { id: 'editor-save' };
	const saveFailCases: [
		string,
		string,
		[ string, string ],
		unknown[],
		{ isAutosave?: boolean }?,
	][] = [
		[
			'when error code is `rest_autosave_no_changes`',
			'rest_autosave_no_changes',
			[ 'publish', 'publish' ],
			[],
		],
		[
			'when post is not published and edits is published',
			'',
			[ 'draft', 'publish' ],
			[
				'Publishing failed. Keep this page open and try publishing again.',
				defaultExpectedAction,
			],
		],
		[
			'when post is published and edits is privately published',
			'',
			[ 'draft', 'private' ],
			[
				'Publishing failed. Keep this page open and try publishing again.',
				defaultExpectedAction,
			],
		],
		[
			'when post is published and edits is scheduled to be published',
			'',
			[ 'draft', 'future' ],
			[
				'Scheduling failed. Keep this page open and try scheduling again.',
				defaultExpectedAction,
			],
		],
		[
			'when post is published and edits is published',
			'',
			[ 'publish', 'publish' ],
			[
				'Updating failed. Keep this page open and try updating again.',
				defaultExpectedAction,
			],
		],
		[
			'when post is published and the update failed offline',
			'offline_error',
			[ 'publish', 'publish' ],
			[
				'Updating failed because you were offline. Please verify your connection and try again.',
				defaultExpectedAction,
			],
		],
		[
			'when post is not published and stays a draft',
			'',
			[ 'draft', 'draft' ],
			[
				'Saving failed. Keep this page open and try saving again.',
				defaultExpectedAction,
			],
		],
		[
			'when post is not published and saving the draft failed offline',
			'offline_error',
			[ 'draft', 'draft' ],
			[
				'Saving failed because you were offline. Please verify your connection and try again.',
				defaultExpectedAction,
			],
		],
		[
			'when the save is an autosave',
			'',
			[ 'publish', 'publish' ],
			[
				'Auto-save failed. You can also save manually.',
				{ id: 'editor-autosave' },
			],
			{ isAutosave: true },
		],
		[
			'when the autosave got no response',
			'fetch_error',
			[ 'publish', 'publish' ],
			[
				'Auto-save failed because there was no response from the server. You can also save manually.',
				{ id: 'editor-autosave' },
			],
			{ isAutosave: true },
		],
	];
	saveFailCases.forEach(
		( [
			description,
			errorCode,
			[ postStatus, editsStatus ],
			expectedValue,
			options = {},
		] ) => {
			it( description, () => {
				post.status = postStatus;
				error.code = errorCode;
				edits.status = editsStatus;
				expect(
					getNotificationArgumentsForSaveFail( {
						post,
						edits,
						error,
						options,
					} )
				).toEqual( expectedValue );
			} );
		}
	);
} );
describe( 'getNotificationArgumentsForTrashFail()', () => {
	const trashFailCases: [
		string,
		{ code: string | number; message?: string },
		string,
	][] = [
		[
			'when there is an error message and the error code is not "unknown_error"',
			{ message: 'foo', code: '' },
			'foo',
		],
		[
			'when there is an error message and the error code is "unknown error"',
			{ message: 'foo', code: 'unknown_error' },
			'Trashing failed',
		],
		[
			'when there is not an error message',
			{ code: 42 },
			'Trashing failed',
		],
	];
	trashFailCases.forEach( ( [ description, error, message ] ) => {
		it( description, () => {
			const expectedValue = [ message, { id: 'editor-trash-fail' } ];
			expect( getNotificationArgumentsForTrashFail( { error } ) ).toEqual(
				expectedValue
			);
		} );
	} );
} );
