import {
	getFreeformContentHandlerName,
	getDefaultBlockName,
	__unstableSerializeAndClean,
	parse,
} from '@wordpress/blocks';
import { isInTheFuture, getDate } from '@wordpress/date';
import { addQueryArgs, cleanForSlug } from '@wordpress/url';
import { createSelector, createRegistrySelector } from '@wordpress/data';
import deprecated from '@wordpress/deprecated';
import { store as blockEditorStore } from '@wordpress/block-editor';
import {
	store as coreStore,
	privateApis as coreDataPrivateApis,
} from '@wordpress/core-data';
import { store as preferencesStore } from '@wordpress/preferences';
import {
	ATTACHMENT_POST_TYPE,
	EDIT_MERGE_PROPERTIES,
	PERMALINK_POSTNAME_REGEX,
	ONE_MINUTE_IN_MS,
	AUTOSAVE_PROPERTIES,
	EDITOR_INTENT_SUGGEST,
} from './constants';
import { getPostRawValue } from './reducer';
import { hasPendingSuggestionMarkers } from './utils/pending-suggestion-markers';
import { getEffectiveEditorIntent } from './utils/editor-intent';
import { isSuggestionModeEnabled } from '../components/suggestion-mode/gate';
import { unlock } from '../lock-unlock';
import { getDeviceTypeByCanvasWidth } from '../utils/device-type';
import type { EditorState, PostFieldProposal, PostRecord } from './types';

const { getTemplateInfo, getTemplatePartIcon } = unlock( coreDataPrivateApis );

/**
 * Shared reference to an empty object for cases where it is important to avoid
 * returning a new object reference on every invocation, as in a connected or
 * other pure component which performs `shouldComponentUpdate` check on props.
 * This should be used as a last resort, since the normalized data should be
 * maintained by the reducer result in state.
 */
const EMPTY_OBJECT: PostRecord = {};

/**
 * Returns true if any past editor history snapshots exist, or false otherwise.
 *
 * @param {Object} state Global application state.
 *
 * @return {boolean} Whether undo history exists.
 */
export const hasEditorUndo = createRegistrySelector( ( select ) => () => {
	return select( coreStore ).hasUndo();
} );

/**
 * Returns true if any future editor history snapshots exist, or false
 * otherwise.
 *
 * @param {Object} state Global application state.
 *
 * @return {boolean} Whether redo history exists.
 */
export const hasEditorRedo = createRegistrySelector( ( select ) => () => {
	return select( coreStore ).hasRedo();
} );

/**
 * Returns true if the currently edited post is yet to be saved, or false if
 * the post has been saved.
 *
 * @param {Object} state Global application state.
 *
 * @return {boolean} Whether the post is new.
 */
export function isEditedPostNew( state: EditorState ): boolean {
	return getCurrentPost( state ).status === 'auto-draft';
}

/**
 * Returns true if content includes unsaved changes, or false otherwise.
 *
 * @param state Editor state.
 *
 * @return Whether content includes unsaved changes.
 */
export function hasChangedContent( state: EditorState ): boolean {
	const edits = getPostEdits( state );
	return 'content' in edits;
}

/**
 * Returns true if there are unsaved values for the current edit session, or
 * false if the editing state matches the saved or new post.
 *
 * @param state Global application state.
 *
 * @return Whether unsaved values exist.
 */
export const isEditedPostDirty = createRegistrySelector(
	( select ) => ( state: EditorState ) => {
		// Edits should contain only fields which differ from the saved post (reset
		// at initial load and save complete). Thus, a non-empty edits state can be
		// inferred to contain unsaved values.
		const postType = getCurrentPostType( state );
		const postId = getCurrentPostId( state );
		return select( coreStore ).hasEditsForEntityRecord(
			'postType',
			postType as string,
			postId as string | number
		);
	}
);

/**
 * Returns true if there are unsaved edits for entities other than
 * the editor's post, and false otherwise.
 *
 * @param state Global application state.
 *
 * @return Whether there are edits or not.
 */
export const hasNonPostEntityChanges = createRegistrySelector(
	( select ) => ( state: EditorState ) => {
		const dirtyEntityRecords =
			select( coreStore ).__experimentalGetDirtyEntityRecords();
		const { type, id } = getCurrentPost( state );
		return dirtyEntityRecords.some(
			( entityRecord ) =>
				entityRecord.kind !== 'postType' ||
				entityRecord.name !== type ||
				entityRecord.key !== id
		);
	}
);

/**
 * Returns true if there are no unsaved values for the current edit session and
 * if the currently edited post is new (has never been saved before).
 *
 * @param state Global application state.
 *
 * @return Whether new post and unsaved values exist.
 */
export function isCleanNewPost( state: EditorState ): boolean {
	return ! isEditedPostDirty( state ) && isEditedPostNew( state );
}

/**
 * Returns the post currently being edited in its last known saved state, not
 * including unsaved edits. Returns an object containing relevant default post
 * values if the post has not yet been saved.
 *
 * @param state Global application state.
 *
 * @return Post object.
 */
export const getCurrentPost = createRegistrySelector(
	( select ) =>
		( state: EditorState ): PostRecord => {
			const postId = getCurrentPostId( state );
			const postType = getCurrentPostType( state );

			const post = select( coreStore ).getRawEntityRecord(
				'postType',
				postType as string,
				postId as string | number
			) as PostRecord | undefined;
			if ( post ) {
				return post;
			}

			// This exists for compatibility with the previous selector behavior
			// which would guarantee an object return based on the editor reducer's
			// default empty object state.
			return EMPTY_OBJECT;
		}
);

/**
 * Returns the post type of the post currently being edited.
 *
 * @param state Global application state.
 *
 * @example
 *
 *```js
 * const currentPostType = wp.data.select( 'core/editor' ).getCurrentPostType();
 *```
 * @return Post type.
 */
export function getCurrentPostType( state: EditorState ): string | null {
	return state.postType;
}

/**
 * Returns the ID of the post currently being edited, or null if the post has
 * not yet been saved.
 *
 * @param state Global application state.
 *
 * @return The current post ID (number) or template slug (string).
 */
export function getCurrentPostId( state: EditorState ): number | string | null {
	return state.postId;
}

/**
 * Returns the template ID currently being rendered/edited
 *
 * @param state Global application state.
 *
 * @return Template ID.
 */
export function getCurrentTemplateId( state: EditorState ): string | null {
	return state.templateId;
}

/**
 * Returns the number of revisions of the post currently being edited.
 *
 * @param state Global application state.
 *
 * @return Number of revisions.
 */
export function getCurrentPostRevisionsCount( state: EditorState ): number {
	return (
		getCurrentPost( state )._links?.[ 'version-history' ]?.[ 0 ]?.count ?? 0
	);
}

/**
 * Returns the last revision ID of the post currently being edited,
 * or null if the post has no revisions.
 *
 * @param state Global application state.
 *
 * @return ID of the last revision.
 */
export function getCurrentPostLastRevisionId(
	state: EditorState
): number | null {
	return (
		( getCurrentPost( state )._links?.[ 'predecessor-version' ]?.[ 0 ]
			?.id as number | undefined ) ?? null
	);
}

/**
 * Returns the post values which have been changed in the editor, including the
 * transient `blocks` and `selection` edits, which are not fields of the saved
 * post and so remain after a save. To check for unsaved changes, use
 * `isEditedPostDirty()`; for the edits that will be saved, use
 * `select( 'core' ).getEntityRecordNonTransientEdits()`.
 *
 * @param state Global application state.
 *
 * @return Object of key value pairs comprising the edits.
 */
export const getPostEdits = createRegistrySelector(
	( select ) =>
		( state: EditorState ): Record< string, unknown > => {
			const postType = getCurrentPostType( state );
			const postId = getCurrentPostId( state );
			return (
				( select( coreStore ).getEntityRecordEdits(
					'postType',
					postType as string,
					postId as string | number
				) as Record< string, unknown > | undefined ) || EMPTY_OBJECT
			);
		}
);

/**
 * Returns an attribute value of the saved post.
 *
 * @param state         Global application state.
 * @param attributeName Post attribute name.
 *
 * @return Post attribute value.
 */
export function getCurrentPostAttribute(
	state: EditorState,
	attributeName: string
): unknown {
	switch ( attributeName ) {
		case 'type':
			return getCurrentPostType( state );

		case 'id':
			return getCurrentPostId( state );

		default:
			const post = getCurrentPost( state );
			if ( ! post.hasOwnProperty( attributeName ) ) {
				break;
			}

			return getPostRawValue( post[ attributeName ] );
	}
	return undefined;
}

/**
 * Returns a single attribute of the post being edited, preferring the unsaved
 * edit if one exists, but merging with the attribute value for the last known
 * saved state of the post (this is needed for some nested attributes like meta).
 *
 * @param state         Global application state.
 * @param attributeName Post attribute name.
 *
 * @return Post attribute value.
 */
const getNestedEditedPostProperty = createSelector(
	( state: EditorState, attributeName: string ) => {
		const edits = getPostEdits( state );
		if ( ! edits.hasOwnProperty( attributeName ) ) {
			return getCurrentPostAttribute( state, attributeName );
		}

		return {
			...( getCurrentPostAttribute( state, attributeName ) as Record<
				string,
				unknown
			> ),
			...( edits[ attributeName ] as Record< string, unknown > ),
		};
	},
	( state: EditorState, attributeName: string ) => [
		getCurrentPostAttribute( state, attributeName ),
		getPostEdits( state )[ attributeName ],
	]
);

/**
 * Returns a single attribute of the post being edited, preferring the unsaved
 * edit if one exists, but falling back to the attribute for the last known
 * saved state of the post.
 *
 * While the editor is in Suggestion mode (experimental), a post field with a
 * pending suggestion returns the suggested value instead, so the fields the
 * suggester changed show what they proposed. The post itself keeps its value
 * until a reviewer accepts the suggestion: read the `core` entity record
 * (`getEditedEntityRecord`) for the value the post will be saved with. A
 * suggested meta value is merged into `meta`, and a suggested term field
 * returns term ids only, leaving out terms that do not exist yet.
 *
 * @param state         Global application state.
 * @param attributeName Post attribute name.
 *
 * @example
 *
 *```js
 * 	// Get specific media size based on the featured media ID
 * 	// Note: change sizes?.large for any registered size
 * 	const getFeaturedMediaUrl = useSelect( ( select ) => {
 * 		const getFeaturedMediaId =
 * 			select( 'core/editor' ).getEditedPostAttribute( 'featured_media' );
 * 		const media = select( 'core' ).getEntityRecord(
 * 			'postType',
 * 			'attachment',
 * 			getFeaturedMediaId
 * 		);
 *
 * 		return (
 * 			media?.media_details?.sizes?.large?.source_url || media?.source_url || ''
 * 		);
 * }, [] );
 *```
 *
 * @return Post attribute value.
 */
export function getEditedPostAttribute< K extends keyof PostRecord >(
	state: EditorState,
	attributeName: K
): PostRecord[ K ];
export function getEditedPostAttribute(
	state: EditorState,
	attributeName: string
): unknown;
export function getEditedPostAttribute(
	state: EditorState,
	attributeName: string
): unknown {
	// Special cases.
	switch ( attributeName ) {
		case 'content':
			return getEditedPostContent( state );
	}

	// While suggesting, a field with a pending proposal reads as the
	// proposed value, so every panel and plugin that reads the post through
	// this selector shows what the suggester proposed. The post itself keeps
	// its value until a reviewer accepts. See issue #73411.
	const proposals =
		getEffectiveEditorIntent( state ) === EDITOR_INTENT_SUGGEST
			? state.postFieldProposals
			: undefined;
	if ( proposals && attributeName !== 'meta' && proposals[ attributeName ] ) {
		return withoutProposedNewTerms( proposals[ attributeName ].proposed );
	}

	// Fall back to saved post value if not edited.
	const edits = getPostEdits( state );
	let value;
	if ( ! edits.hasOwnProperty( attributeName ) ) {
		value = getCurrentPostAttribute( state, attributeName );
	} else if ( EDIT_MERGE_PROPERTIES.has( attributeName ) ) {
		// Merge properties are objects which contain only the patch edit in
		// state, and thus must be merged with the current post attribute.
		value = getNestedEditedPostProperty( state, attributeName );
	} else {
		value = edits[ attributeName ];
	}

	if ( proposals && attributeName === 'meta' ) {
		return withProposedMeta(
			value as Record< string, unknown > | undefined,
			proposals
		);
	}
	return value;
}

/*
 * A terms proposal can name terms that do not exist yet (`{ name, parent }`
 * entries, created when a reviewer accepts). The post's term field only ever
 * holds term ids, so readers get the ids alone; the term pickers read the
 * new terms through `getProposedNewTerms`. Memoized per proposed value so the
 * selector stays referentially stable.
 */
const proposedTermIds = new WeakMap< unknown[], unknown[] >();
function withoutProposedNewTerms( value: unknown ): unknown {
	if (
		! Array.isArray( value ) ||
		value.every( ( item ) => typeof item !== 'object' )
	) {
		return value;
	}
	if ( ! proposedTermIds.has( value ) ) {
		proposedTermIds.set(
			value,
			value.filter( ( item ) => typeof item !== 'object' )
		);
	}
	return proposedTermIds.get( value );
}

/*
 * The meta object with proposed meta values laid over it, memoized on its
 * two inputs so a selector returning it stays referentially stable.
 */
let lastProposedMeta: {
	meta?: Record< string, unknown >;
	proposals?: Record< string, PostFieldProposal >;
	value: Record< string, unknown > | undefined | null;
} = { meta: undefined, proposals: undefined, value: null };
function withProposedMeta(
	meta: Record< string, unknown > | undefined,
	proposals: Record< string, PostFieldProposal >
) {
	if (
		lastProposedMeta.meta === meta &&
		lastProposedMeta.proposals === proposals
	) {
		return lastProposedMeta.value;
	}
	const metaProposals = Object.values( proposals ).filter(
		( proposal ) => proposal.attribute === 'meta'
	);
	const value = metaProposals.length
		? {
				...meta,
				...Object.fromEntries(
					metaProposals.map( ( proposal ) => [
						proposal.key as string,
						proposal.proposed,
					] )
				),
			}
		: meta;
	lastProposedMeta = { meta, proposals, value };
	return value;
}

/**
 * Returns an attribute value of the current autosave revision for a post, or
 * null if there is no autosave for the post.
 *
 * @deprecated since 5.6. Callers should use the `getAutosave( postType, postId, userId )` selector
 * 			   from the '@wordpress/core-data' package and access properties on the returned
 * 			   autosave object using getPostRawValue.
 *
 * @param      state         Global application state.
 * @param      attributeName Autosave attribute name.
 *
 * @return Autosave attribute value.
 */
export const getAutosaveAttribute = createRegistrySelector(
	( select ) => ( state: EditorState, attributeName: string ) => {
		if (
			! AUTOSAVE_PROPERTIES.includes( attributeName ) &&
			attributeName !== 'preview_link'
		) {
			return undefined;
		}

		const postType = getCurrentPostType( state );
		const postId = getCurrentPostId( state );
		const currentUserId = select( coreStore ).getCurrentUser()?.id;
		const autosave = select( coreStore ).getAutosave(
			postType as string,
			postId as string | number,
			currentUserId
		) as Record< string, unknown > | undefined;

		if ( autosave ) {
			return getPostRawValue( autosave[ attributeName ] );
		}

		return undefined;
	}
);

/**
 * Returns the current visibility of the post being edited, preferring the
 * unsaved value if different than the saved post. The return value is one of
 * "private", "password", or "public".
 *
 * @param state Global application state.
 *
 * @return Post visibility.
 */
export function getEditedPostVisibility( state: EditorState ): string {
	const status = getEditedPostAttribute( state, 'status' );
	if ( status === 'private' ) {
		return 'private';
	}

	const password = getEditedPostAttribute( state, 'password' );
	if ( password ) {
		return 'password';
	}

	return 'public';
}

/**
 * Returns true if post is pending review.
 *
 * @param state Global application state.
 *
 * @return Whether current post is pending review.
 */
export function isCurrentPostPending( state: EditorState ): boolean {
	return getCurrentPost( state ).status === 'pending';
}

/**
 * Return true if the current post has already been published.
 *
 * @param state         Global application state.
 * @param [currentPost] Explicit current post for bypassing registry selector.
 *
 * @return Whether the post has been published.
 */
export function isCurrentPostPublished(
	state: EditorState,
	currentPost?: PostRecord
): boolean {
	const post = currentPost || getCurrentPost( state );

	return (
		[ 'publish', 'private' ].indexOf( post.status! ) !== -1 ||
		( post.status === 'future' &&
			! isInTheFuture(
				new Date( Number( getDate( post.date! ) ) - ONE_MINUTE_IN_MS )
			) )
	);
}

/**
 * Returns true if post is already scheduled.
 *
 * @param state Global application state.
 *
 * @return Whether current post is scheduled to be posted.
 */
export function isCurrentPostScheduled( state: EditorState ): boolean {
	return (
		getCurrentPost( state ).status === 'future' &&
		! isCurrentPostPublished( state )
	);
}

/**
 * Return true if the post being edited can be published.
 *
 * @param state Global application state.
 *
 * @return Whether the post can been published.
 */
export function isEditedPostPublishable( state: EditorState ): boolean {
	const post = getCurrentPost( state );

	// TODO: Post being publishable should be superset of condition of post
	// being saveable. Currently this restriction is imposed at UI.
	//
	//  See: <PostPublishButton /> (`isButtonEnabled` assigned by `isSaveable`).

	// Attachments should only be publishable if they have unsaved changes.
	if ( post.type === ATTACHMENT_POST_TYPE ) {
		return isEditedPostDirty( state );
	}

	return (
		isEditedPostDirty( state ) ||
		[ 'publish', 'private', 'future' ].indexOf( post.status! ) === -1
	);
}

/**
 * Returns true if the post can be saved, or false otherwise. A post must
 * contain a title, an excerpt, or non-empty content to be valid for save.
 *
 * @param state Global application state.
 *
 * @return Whether the post can be saved.
 */
export function isEditedPostSaveable( state: EditorState ): boolean {
	if ( isSavingPost( state ) ) {
		return false;
	}

	// TODO: Post should not be saveable if not dirty. Cannot be added here at
	// this time since posts where meta boxes are present can be saved even if
	// the post is not dirty. Currently this restriction is imposed at UI, but
	// should be moved here.
	//
	//  See: `isEditedPostPublishable` (includes `isEditedPostDirty` condition)
	//  See: <PostSavedState /> (`forceIsDirty` prop)
	//  See: <PostPublishButton /> (`forceIsDirty` prop)
	//  See: https://github.com/WordPress/gutenberg/pull/4184.

	return (
		!! getEditedPostAttribute( state, 'title' ) ||
		!! getEditedPostAttribute( state, 'excerpt' ) ||
		! isEditedPostEmpty( state )
	);
}

/**
 * Returns true if the edited post has content. A post has content if it has at
 * least one saveable block or otherwise has a non-empty content property
 * assigned.
 *
 * @param state Global application state.
 *
 * @return Whether post has content.
 */
export const isEditedPostEmpty = createRegistrySelector(
	( select ) => ( state: EditorState ) => {
		// While the condition of truthy content string is sufficient to determine
		// emptiness, testing saveable blocks length is a trivial operation. Since
		// this function can be called frequently, optimize for the fast case as a
		// condition of the mere existence of blocks. Note that the value of edited
		// content takes precedent over block content, and must fall through to the
		// default logic.
		const postId = getCurrentPostId( state );
		const postType = getCurrentPostType( state );
		const record = select( coreStore ).getEditedEntityRecord(
			'postType',
			postType as string,
			postId as string | number
		) as PostRecord | undefined;
		if ( typeof record!.content !== 'function' ) {
			return ! record!.content;
		}

		const blocks = getEditedPostAttribute( state, 'blocks' ) as Array< {
			name: string;
		} >;

		if ( blocks.length === 0 ) {
			return true;
		}

		// Pierce the abstraction of the serializer in knowing that blocks are
		// joined with newlines such that even if every individual block
		// produces an empty save result, the serialized content is non-empty.
		if ( blocks.length > 1 ) {
			return false;
		}

		// There are two conditions under which the optimization cannot be
		// assumed, and a fallthrough to getEditedPostContent must occur:
		//
		// 1. getBlocksForSerialization has special treatment in omitting a
		//    single unmodified default block.
		// 2. Comment delimiters are omitted for a freeform or unregistered
		//    block in its serialization. The freeform block specifically may
		//    produce an empty string in its saved output.
		//
		// For all other content, the single block is assumed to make a post
		// non-empty, if only by virtue of its own comment delimiters.
		const blockName = blocks[ 0 ].name;
		if (
			blockName !== getDefaultBlockName() &&
			blockName !== getFreeformContentHandlerName()
		) {
			return false;
		}

		return ! getEditedPostContent( state );
	}
);

/**
 * Returns true if the post can be autosaved, or false otherwise.
 *
 * @param {Object} state    Global application state.
 * @param {Object} autosave A raw autosave object from the REST API.
 *
 * @return {boolean} Whether the post can be autosaved.
 */
export const isEditedPostAutosaveable = createRegistrySelector(
	( select ) => ( state ) => {
		// A post must contain a title, an excerpt, or non-empty content to be valid for autosaving.
		if ( ! isEditedPostSaveable( state ) ) {
			return false;
		}

		// A post is not autosavable when there is a post autosave lock.
		if ( isPostAutosavingLocked( state ) ) {
			return false;
		}

		const postType = getCurrentPostType( state );
		const postTypeObject = select( coreStore ).getPostType(
			postType as string
		);

		if ( ! postTypeObject?.supports?.autosave ) {
			return false;
		}

		const postId = getCurrentPostId( state );
		const hasFetchedAutosave = select( coreStore ).hasFetchedAutosaves(
			postType as string,
			postId as string | number
		);
		const currentUserId = select( coreStore ).getCurrentUser()?.id;

		// Disable reason - this line causes the side-effect of fetching the autosave
		// via a resolver, moving below the return would result in the autosave never
		// being fetched.

		const autosave = select( coreStore ).getAutosave(
			postType as string,
			postId as string | number,
			currentUserId
		) as Record< string, unknown > | undefined;

		// If any existing autosaves have not yet been fetched, this function is
		// unable to determine if the post is autosaveable, so return false.
		if ( ! hasFetchedAutosave ) {
			return false;
		}

		// If we don't already have an autosave, the post is autosaveable.
		if ( ! autosave ) {
			return true;
		}

		// To avoid an expensive content serialization, use the content dirtiness
		// flag in place of content field comparison against the known autosave.
		// This is not strictly accurate, and relies on a tolerance toward autosave
		// request failures for unnecessary saves.
		if ( hasChangedContent( state ) ) {
			return true;
		}

		// If title, excerpt, or meta have changed, the post is autosaveable.
		return [ 'title', 'excerpt', 'meta' ].some(
			( field ) =>
				getPostRawValue( autosave[ field ] ) !==
				getEditedPostAttribute( state, field )
		);
	}
);

/**
 * Return true if the post being edited is being scheduled. Preferring the
 * unsaved status values.
 *
 * @param state Global application state.
 *
 * @return Whether the post has been published.
 */
export function isEditedPostBeingScheduled( state: EditorState ): boolean {
	const date = getEditedPostAttribute( state, 'date' );
	// Offset the date by one minute (network latency).
	const checkedDate = new Date(
		Number( getDate( date! ) ) - ONE_MINUTE_IN_MS
	);

	return isInTheFuture( checkedDate );
}

/**
 * Returns whether the current post should be considered to have a "floating"
 * date (i.e. that it would publish "Immediately" rather than at a set time).
 *
 * Unlike in the PHP backend, the REST API returns a full date string for posts
 * where the 0000-00-00T00:00:00 placeholder is present in the database. To
 * infer that a post is set to publish "Immediately" we check whether the date
 * and modified date are the same.
 *
 * @param state Editor state.
 *
 * @return Whether the edited post has a floating date value.
 */
export function isEditedPostDateFloating( state: EditorState ): boolean {
	const date = getEditedPostAttribute( state, 'date' );
	const modified = getEditedPostAttribute( state, 'modified' );

	// This should be the status of the persisted post
	// It shouldn't use the "edited" status otherwise it breaks the
	// inferred post data floating status
	// See https://github.com/WordPress/gutenberg/issues/28083.
	const status = getCurrentPost( state ).status;
	if (
		status === 'draft' ||
		status === 'auto-draft' ||
		status === 'pending'
	) {
		return date === modified || date === null;
	}
	return false;
}

/**
 * Returns true if the post is currently being deleted, or false otherwise.
 *
 * @param state Editor state.
 *
 * @return Whether post is being deleted.
 */
export function isDeletingPost( state: EditorState ): boolean {
	return !! state.deleting.pending;
}

/**
 * Returns true if the post is currently being saved, or false otherwise.
 *
 * @param state Global application state.
 *
 * @return Whether post is being saved.
 */
export function isSavingPost( state: EditorState ): boolean {
	return !! state.saving.pending;
}

/**
 * Returns true if non-post entities are currently being saved, or false otherwise.
 *
 * @param state Global application state.
 *
 * @return Whether non-post entities are being saved.
 */
export const isSavingNonPostEntityChanges = createRegistrySelector(
	( select ) => ( state: EditorState ) => {
		const entitiesBeingSaved =
			select( coreStore ).__experimentalGetEntitiesBeingSaved();
		const { type, id } = getCurrentPost( state );
		return entitiesBeingSaved.some(
			( entityRecord ) =>
				entityRecord.kind !== 'postType' ||
				entityRecord.name !== type ||
				entityRecord.key !== id
		);
	}
);

/**
 * Returns true if a previous post save was attempted successfully, or false
 * otherwise.
 *
 * @param state Global application state.
 *
 * @return Whether the post was saved successfully.
 */
export const didPostSaveRequestSucceed = createRegistrySelector(
	( select ) => ( state: EditorState ) => {
		const postType = getCurrentPostType( state );
		const postId = getCurrentPostId( state );
		return ! select( coreStore ).getLastEntitySaveError(
			'postType',
			postType as string,
			postId as string | number
		);
	}
);

/**
 * Returns true if a previous post save was attempted but failed, or false
 * otherwise.
 *
 * @param state Global application state.
 *
 * @return Whether the post save failed.
 */
export const didPostSaveRequestFail = createRegistrySelector(
	( select ) => ( state: EditorState ) => {
		const postType = getCurrentPostType( state );
		const postId = getCurrentPostId( state );
		return !! select( coreStore ).getLastEntitySaveError(
			'postType',
			postType as string,
			postId as string | number
		);
	}
);

/**
 * Returns true if the post is autosaving, or false otherwise.
 *
 * @param state Global application state.
 *
 * @return Whether the post is autosaving.
 */
export function isAutosavingPost( state: EditorState ): boolean {
	return isSavingPost( state ) && Boolean( state.saving.options?.isAutosave );
}

/**
 * Returns true if the post is being previewed, or false otherwise.
 *
 * @param state Global application state.
 *
 * @return Whether the post is being previewed.
 */
export function isPreviewingPost( state: EditorState ): boolean {
	return isSavingPost( state ) && Boolean( state.saving.options?.isPreview );
}

/**
 * Returns the post preview link
 *
 * @param state Global application state.
 *
 * @return Preview Link.
 */
export function getEditedPostPreviewLink(
	state: EditorState
): string | undefined {
	if ( state.saving.pending || isSavingPost( state ) ) {
		return undefined;
	}

	let previewLink = getAutosaveAttribute( state, 'preview_link' ) as
		string | undefined;
	// Fix for issue: https://github.com/WordPress/gutenberg/issues/33616
	// If the post is draft, ignore the preview link from the autosave record,
	// because the preview could be a stale autosave if the post was switched from
	// published to draft.
	// See: https://github.com/WordPress/gutenberg/pull/37952.
	if ( ! previewLink || 'draft' === getCurrentPost( state ).status ) {
		previewLink = getEditedPostAttribute( state, 'link' );
		if ( previewLink ) {
			previewLink = addQueryArgs( previewLink, { preview: true } );
		}
	}
	const featuredImageId = getEditedPostAttribute( state, 'featured_media' );

	if ( previewLink && featuredImageId ) {
		return addQueryArgs( previewLink, { _thumbnail_id: featuredImageId } );
	}

	return previewLink;
}

/**
 * Returns a suggested post format for the current post, inferred only if there
 * is a single block within the post and it is of a type known to match a
 * default post format. Returns null if the format cannot be determined.
 *
 * @return Suggested post format.
 */
export const getSuggestedPostFormat = createRegistrySelector(
	( select ) => () => {
		const blocks = select( blockEditorStore ).getBlocks();

		if ( blocks.length > 2 ) {
			return null;
		}

		let name;
		// If there is only one block in the content of the post grab its name
		// so we can derive a suitable post format from it.
		if ( blocks.length === 1 ) {
			name = blocks[ 0 ].name;
			// Check for core/embed `video` and `audio` eligible suggestions.
			if ( name === 'core/embed' ) {
				const provider = blocks[ 0 ].attributes?.providerNameSlug;
				if ( [ 'youtube', 'vimeo' ].includes( provider as string ) ) {
					name = 'core/video';
				} else if (
					[ 'spotify', 'soundcloud' ].includes( provider as string )
				) {
					name = 'core/audio';
				}
			}
		}

		// If there are two blocks in the content and the last one is a text blocks
		// grab the name of the first one to also suggest a post format from it.
		if ( blocks.length === 2 && blocks[ 1 ].name === 'core/paragraph' ) {
			name = blocks[ 0 ].name;
		}

		// We only convert to default post formats in core.
		switch ( name ) {
			case 'core/image':
				return 'image';
			case 'core/quote':
			case 'core/pullquote':
				return 'quote';
			case 'core/gallery':
				return 'gallery';
			case 'core/video':
				return 'video';
			case 'core/audio':
				return 'audio';
			default:
				return null;
		}
	}
);

/**
 * Returns the content of the post being edited.
 *
 * @param state Global application state.
 *
 * @return Post content.
 */
export const getEditedPostContent = createRegistrySelector(
	( select ) => ( state: EditorState ) => {
		const postId = getCurrentPostId( state );
		const postType = getCurrentPostType( state );
		const record = select( coreStore ).getEditedEntityRecord(
			'postType',
			postType as string,
			postId as string | number
		) as
			| {
					content?: string | ( ( r: unknown ) => string );
					blocks?: Parameters<
						typeof __unstableSerializeAndClean
					>[ 0 ];
			  }
			| undefined;
		if ( record ) {
			if ( typeof record.content === 'function' ) {
				return record.content( record );
			} else if ( record.blocks ) {
				return __unstableSerializeAndClean( record.blocks );
			} else if ( record.content ) {
				return record.content;
			}
		}
		return '';
	}
);

/**
 * Returns true if the post is being published, or false otherwise.
 *
 * @param state Global application state.
 *
 * @return Whether post is being published.
 */
export function isPublishingPost( state: EditorState ): boolean {
	return (
		isSavingPost( state ) &&
		! isCurrentPostPublished( state ) &&
		getEditedPostAttribute( state, 'status' ) === 'publish'
	);
}

/**
 * Returns whether the permalink is editable or not.
 *
 * @param state Editor state.
 *
 * @return Whether or not the permalink is editable.
 */
export function isPermalinkEditable( state: EditorState ): boolean {
	const permalinkTemplate = getEditedPostAttribute(
		state,
		'permalink_template'
	);

	return PERMALINK_POSTNAME_REGEX.test( permalinkTemplate! );
}

/**
 * Returns the permalink for the post.
 *
 * @param state Editor state.
 *
 * @return The permalink, or null if the post is not viewable.
 */
export function getPermalink( state: EditorState ): string | null {
	const permalinkParts = getPermalinkParts( state );
	if ( ! permalinkParts ) {
		return null;
	}

	const { prefix, postName, suffix } = permalinkParts;

	if ( isPermalinkEditable( state ) ) {
		// A post without a slug or a title has no pretty permalink yet, so
		// use its plain one (`?p=ID`).
		if ( ! postName ) {
			return (
				( getCurrentPostAttribute( state, 'link' ) as
					string | undefined ) ?? null
			);
		}
		return prefix + postName + suffix;
	}

	return prefix;
}

/**
 * Returns the slug for the post being edited: the edited or saved slug if one
 * is set, otherwise the slug derived from the current title, which is what
 * WordPress uses when the post is published. Returns an empty string for a
 * post with neither.
 *
 * The server-generated slug isn't used: it comes from the saved title, so it
 * lags behind title edits, and for a new post it comes from the `Auto Draft`
 * placeholder.
 *
 * @param state Editor state.
 *
 * @return The current slug to be displayed in the editor
 */
export function getEditedPostSlug( state: EditorState ): string {
	return (
		getEditedPostAttribute( state, 'slug' ) ||
		cleanForSlug( getEditedPostAttribute( state, 'title' ) as string )
	);
}

/**
 * Returns the permalink for a post, split into its three parts: the prefix,
 * the postName, and the suffix.
 *
 * @param state Editor state.
 *
 * @return An object containing the prefix, postName, and suffix for
 *         the permalink, or null if the post is not viewable.
 */
export function getPermalinkParts( state: EditorState ) {
	const permalinkTemplate = getEditedPostAttribute(
		state,
		'permalink_template'
	);
	if ( ! permalinkTemplate ) {
		return null;
	}

	const postName = getEditedPostSlug( state );

	const [ prefix, suffix ] = permalinkTemplate.split(
		PERMALINK_POSTNAME_REGEX
	);

	return {
		prefix,
		postName,
		suffix,
	};
}

/**
 * Returns whether the post is locked.
 *
 * @param state Global application state.
 *
 * @return Is locked.
 */
export function isPostLocked( state: EditorState ): boolean {
	return state.postLock.isLocked;
}

/**
 * Returns whether post saving is locked.
 *
 * @param {Object} state Global application state.
 *
 * @example
 * ```jsx
 * import { __ } from '@wordpress/i18n';
 * import { store as editorStore } from '@wordpress/editor';
 * import { useSelect } from '@wordpress/data';
 *
 * const ExampleComponent = () => {
 * 	const isSavingLocked = useSelect(
 * 		( select ) => select( editorStore ).isPostSavingLocked(),
 * 		[]
 * 	);
 *
 * 	return isSavingLocked ? (
 * 		<p>{ __( 'Post saving is locked' ) }</p>
 * 	) : (
 * 		<p>{ __( 'Post saving is not locked' ) }</p>
 * 	);
 * };
 * ```
 *
 * @return {boolean} Is locked.
 */
export function isPostSavingLocked( state: EditorState ): boolean {
	return Object.keys( state.postSavingLock ).length > 0;
}

/**
 * Returns whether post autosaving is locked.
 *
 * @param state Global application state.
 *
 * @example
 * ```jsx
 * import { __ } from '@wordpress/i18n';
 * import { store as editorStore } from '@wordpress/editor';
 * import { useSelect } from '@wordpress/data';
 *
 * const ExampleComponent = () => {
 * 	const isAutoSavingLocked = useSelect(
 * 		( select ) => select( editorStore ).isPostAutosavingLocked(),
 * 		[]
 * 	);
 *
 * 	return isAutoSavingLocked ? (
 * 		<p>{ __( 'Post auto saving is locked' ) }</p>
 * 	) : (
 * 		<p>{ __( 'Post auto saving is not locked' ) }</p>
 * 	);
 * };
 * ```
 *
 * @return Is locked.
 */
export function isPostAutosavingLocked( state: EditorState ): boolean {
	return Object.keys( state.postAutosavingLock ).length > 0;
}

/**
 * Returns whether the edition of the post has been taken over.
 *
 * @param state Global application state.
 *
 * @return Is post lock takeover.
 */
export function isPostLockTakeover( state: EditorState ) {
	return state.postLock.isTakeover;
}

/**
 * Returns details about the post lock user.
 *
 * @param state Global application state.
 *
 * @return A user object.
 */
export function getPostLockUser( state: EditorState ) {
	return state.postLock.user;
}

/**
 * Returns the active post lock.
 *
 * @param state Global application state.
 *
 * @return The lock object.
 */
export function getActivePostLock( state: EditorState ) {
	return state.postLock.activePostLock;
}

/**
 * Returns whether or not the user has the unfiltered_html capability.
 *
 * @param state Editor state.
 *
 * @return Whether the user can or can't post unfiltered HTML.
 */
export function canUserUseUnfilteredHTML( state: EditorState ): boolean {
	return Boolean(
		getCurrentPost( state )._links?.hasOwnProperty(
			'wp:action-unfiltered-html'
		)
	);
}

/**
 * Returns whether the pre-publish panel should be shown
 * or skipped when the user clicks the "publish" button.
 *
 * @return Whether the pre-publish panel should be shown or not.
 */
export const isPublishSidebarEnabled = createRegistrySelector(
	( select ) => () =>
		!! select( preferencesStore ).get( 'core', 'isPublishSidebarEnabled' )
);

/**
 * Return the current block list.
 *
 * @param state
 * @return Block list.
 */
export const getEditorBlocks = createSelector(
	( state: EditorState ) => {
		return (
			( getEditedPostAttribute( state, 'blocks' ) as
				ReturnType< typeof parse > | undefined ) ||
			parse( getEditedPostContent( state ) )
		);
	},
	( state: EditorState ) => [
		getEditedPostAttribute( state, 'blocks' ),
		getEditedPostContent( state ),
	]
);

/**
 * Returns true if the given panel was programmatically removed, or false otherwise.
 * All panels are not removed by default.
 *
 * @param state     Global application state.
 * @param panelName A string that identifies the panel.
 *
 * @return Whether or not the panel is removed.
 */
export function isEditorPanelRemoved(
	state: EditorState,
	panelName: string
): boolean {
	return state.removedPanels.includes( panelName );
}

/**
 * Returns true if the given panel is enabled, or false otherwise. Panels are
 * enabled by default.
 *
 * @param state     Global application state.
 * @param panelName A string that identifies the panel.
 *
 * @return Whether or not the panel is enabled.
 */
export const isEditorPanelEnabled = createRegistrySelector(
	( select ) => ( state: EditorState, panelName: string ) => {
		// For backward compatibility, we check edit-post
		// even though now this is in "editor" package.
		const inactivePanels = select( preferencesStore ).get(
			'core',
			'inactivePanels'
		);
		return (
			! isEditorPanelRemoved( state, panelName ) &&
			! inactivePanels?.includes( panelName )
		);
	}
);

/**
 * Returns true if the given panel is open, or false otherwise. Panels are
 * closed by default.
 *
 * @param {Object} state     Global application state.
 * @param {string} panelName A string that identifies the panel.
 *
 * @return {boolean} Whether or not the panel is open.
 */
export const isEditorPanelOpened = createRegistrySelector(
	( select ) => ( state, panelName ) => {
		// For backward compatibility, we check edit-post
		// even though now this is in "editor" package.
		const openPanels = select( preferencesStore ).get(
			'core',
			'openPanels'
		);
		return !! openPanels?.includes( panelName );
	}
);

/**
 * A block selection object.
 *
 * This type is duplicated to avoid creating circular dependencies.
 *
 * @see {import("@wordpress/block-editor/src/store/actions").WPBlockSelection}
 * @see {import("@wordpress/block-editor/src/store/selectors").WPBlockSelection}
 * @see {import("@wordpress/core-data/src/types").WPBlockSelection}
 *
 * @typedef {Object} WPBlockSelection
 *
 * @property {string} clientId     A block client ID.
 * @property {string} attributeKey A block attribute key.
 * @property {number} offset       An attribute value offset, based on the rich
 *                                 text value. See `wp.richText.create`.
 */

/**
 * Returns the current selection start.
 *
 * @deprecated since Gutenberg 10.0.0.
 *
 * @param      state
 * @return The selection start.
 */
export function getEditorSelectionStart( state: EditorState ) {
	deprecated( "select('core/editor').getEditorSelectionStart", {
		since: '5.8',
		alternative: "select('core/editor').getEditorSelection",
	} );
	return (
		getEditedPostAttribute( state, 'selection' ) as
			{ selectionStart?: unknown } | undefined
	 )?.selectionStart;
}

/**
 * Returns the current selection end.
 *
 * @deprecated since Gutenberg 10.0.0.
 *
 * @param      state
 * @return The selection end.
 */
export function getEditorSelectionEnd( state: EditorState ) {
	deprecated( "select('core/editor').getEditorSelectionStart", {
		since: '5.8',
		alternative: "select('core/editor').getEditorSelection",
	} );
	return (
		getEditedPostAttribute( state, 'selection' ) as
			{ selectionEnd?: unknown } | undefined
	 )?.selectionEnd;
}

/**
 * Returns the current selection.
 *
 * @param state
 * @return The selection end.
 */
export function getEditorSelection( state: EditorState ) {
	return getEditedPostAttribute( state, 'selection' );
}

/**
 * Is the editor ready
 *
 * @param state
 * @return is Ready.
 */
export function __unstableIsEditorReady( state: EditorState ): boolean {
	return !! state.postId;
}

/**
 * Returns the post editor settings.
 *
 * @param state Editor state.
 *
 * @return The editor settings object.
 */
export function getEditorSettings( state: EditorState ) {
	return state.editorSettings;
}

/**
 * Returns the post editor's rendering mode.
 *
 * @param state Editor state.
 *
 * @return Rendering mode.
 */
export function getRenderingMode( state: EditorState ) {
	return state.renderingMode;
}

/**
 * Returns the current editing canvas device type.
 *
 * @param state Global application state.
 *
 * @return Device type.
 */
export const getDeviceType = createRegistrySelector(
	( select ) => ( state: EditorState ) => {
		const blockEditorSelect = unlock( select( blockEditorStore ) );
		const isZoomOut = blockEditorSelect.isZoomOut();
		if ( isZoomOut ) {
			return 'Desktop';
		}
		const canvasWidth = state.canvasWidth;
		const viewportSettings =
			blockEditorSelect.getSettings().__experimentalFeatures?.viewport;
		return getDeviceTypeByCanvasWidth( canvasWidth, viewportSettings );
	}
);

/**
 * Returns true if the list view is opened.
 *
 * @param state Global application state.
 *
 * @return Whether the list view is opened.
 */
export function isListViewOpened( state: EditorState ): boolean {
	return state.listViewPanel;
}

/**
 * Returns true if the inserter is opened.
 *
 * @param state Global application state.
 *
 * @return Whether the inserter is opened.
 */
export function isInserterOpened( state: EditorState ): boolean {
	return !! state.blockInserterPanel;
}

/**
 * Returns the current editing mode.
 *
 * @param {Object} state Global application state.
 *
 * @return {string} Editing mode.
 */
export const getEditorMode = createRegistrySelector( ( select ) => {
	/*
	 * The marker probe is memoized on the edited record rather than run per
	 * call: this selector has a subscriber in most of the editor chrome, and
	 * `getEditedPostContent` re-serializes the record's blocks whenever it
	 * holds any, so probing on every call would serialize the document once
	 * per subscriber per state change. The edited record is itself memoized
	 * by core-data, so its identity changes exactly when the content can.
	 */
	const hasPendingSuggestionMarkersInPost = createSelector(
		( state ) =>
			hasPendingSuggestionMarkers( getEditedPostContent( state ) ),
		( state ) => [
			select( coreStore ).getEditedEntityRecord(
				'postType',
				getCurrentPostType( state ) as string,
				getCurrentPostId( state ) as string | number
			),
		]
	);

	return ( state ) => {
		/*
		 * The `suggest` intent reports `visual` whatever the stored
		 * preference says. The code editor is a raw `post_content`
		 * textarea: it has nowhere to render an inline marker, and the
		 * document it hands back is re-parsed from scratch, so an edit made
		 * there is not capturable as a suggestion and destroys the markers
		 * already in the post. Answering here keeps every consumer of
		 * this selector - the interface, the header, the document tools, the
		 * mode switcher - agreed on one mode, and leaves the preference
		 * untouched so returning to the `edit` intent returns the user to the
		 * code editor.
		 *
		 * The intent is read through the helper rather than the private
		 * `getEditorIntent` selector because private-selectors.ts imports
		 * from this module, so importing it back would close a cycle.
		 */
		if ( getEffectiveEditorIntent( state ) === EDITOR_INTENT_SUGGEST ) {
			return 'visual';
		}

		const mode =
			select( preferencesStore ).get( 'core', 'editorMode' ) ?? 'visual';

		/*
		 * The same refusal, for the same reason, one intent later. Markers
		 * left unresolved when the user goes back to Editing - or already in
		 * the post when it loads - are just as destructible, and neither
		 * route dispatches `switchEditorMode`, so its guard never runs: the
		 * mask simply lifts and the stored `text` preference puts the raw
		 * `post_content` textarea back on screen with the markers in it.
		 * Answering here covers both, and leaves the preference alone so the
		 * code editor returns once the suggestions are resolved.
		 *
		 * Probing costs a serialization of the document, so it is gated on
		 * the preference actually being `text`: a visual-editor session -
		 * every session by default - never pays for it, and a code-editor
		 * session is not re-serializing per keystroke the way the canvas is.
		 *
		 * Without the experiment nothing can resolve the markers, so the
		 * mask would withhold the code editor on such a post for good.
		 */
		if (
			mode === 'text' &&
			isSuggestionModeEnabled() &&
			hasPendingSuggestionMarkersInPost( state )
		) {
			return 'visual';
		}

		return mode;
	};
} );

/*
 * Backward compatibility
 */

/**
 * Returns state object prior to a specified optimist transaction ID, or `null`
 * if the transaction corresponding to the given ID cannot be found.
 *
 * @deprecated since Gutenberg 9.7.0.
 */
export function getStateBeforeOptimisticTransaction() {
	deprecated( "select('core/editor').getStateBeforeOptimisticTransaction", {
		since: '5.7',
		hint: 'No state history is kept on this store anymore',
	} );

	return null;
}
/**
 * Returns true if an optimistic transaction is pending commit, for which the
 * before state satisfies the given predicate function.
 *
 * @deprecated since Gutenberg 9.7.0.
 */
export function inSomeHistory() {
	deprecated( "select('core/editor').inSomeHistory", {
		since: '5.7',
		hint: 'No state history is kept on this store anymore',
	} );
	return false;
}

function getBlockEditorSelector( name: string ) {
	return createRegistrySelector(
		( select ) =>
			( _state: EditorState, ...args: unknown[] ) => {
				deprecated( "`wp.data.select( 'core/editor' )." + name + '`', {
					since: '5.3',
					alternative:
						"`wp.data.select( 'core/block-editor' )." + name + '`',
					version: '6.2',
				} );

				return (
					select( blockEditorStore ) as Record<
						string,
						( ...selectorArgs: unknown[] ) => unknown
					>
				 )[ name ]( ...args );
			}
	);
}

/**
 * @see getBlockName in core/block-editor store.
 */
export const getBlockName = getBlockEditorSelector( 'getBlockName' );

/**
 * @see isBlockValid in core/block-editor store.
 */
export const isBlockValid = getBlockEditorSelector( 'isBlockValid' );

/**
 * @see getBlockAttributes in core/block-editor store.
 */
export const getBlockAttributes =
	getBlockEditorSelector( 'getBlockAttributes' );

/**
 * @see getBlock in core/block-editor store.
 */
export const getBlock = getBlockEditorSelector( 'getBlock' );

/**
 * @see getBlocks in core/block-editor store.
 */
export const getBlocks = getBlockEditorSelector( 'getBlocks' );

/**
 * @see getClientIdsOfDescendants in core/block-editor store.
 */
export const getClientIdsOfDescendants = getBlockEditorSelector(
	'getClientIdsOfDescendants'
);

/**
 * @see getClientIdsWithDescendants in core/block-editor store.
 */
export const getClientIdsWithDescendants = getBlockEditorSelector(
	'getClientIdsWithDescendants'
);

/**
 * @see getGlobalBlockCount in core/block-editor store.
 */
export const getGlobalBlockCount = getBlockEditorSelector(
	'getGlobalBlockCount'
);

/**
 * @see getBlocksByClientId in core/block-editor store.
 */
export const getBlocksByClientId = getBlockEditorSelector(
	'getBlocksByClientId'
);

/**
 * @see getBlockCount in core/block-editor store.
 */
export const getBlockCount = getBlockEditorSelector( 'getBlockCount' );

/**
 * @see getBlockSelectionStart in core/block-editor store.
 */
export const getBlockSelectionStart = getBlockEditorSelector(
	'getBlockSelectionStart'
);

/**
 * @see getBlockSelectionEnd in core/block-editor store.
 */
export const getBlockSelectionEnd = getBlockEditorSelector(
	'getBlockSelectionEnd'
);

/**
 * @see getSelectedBlockCount in core/block-editor store.
 */
export const getSelectedBlockCount = getBlockEditorSelector(
	'getSelectedBlockCount'
);

/**
 * @see hasSelectedBlock in core/block-editor store.
 */
export const hasSelectedBlock = getBlockEditorSelector( 'hasSelectedBlock' );

/**
 * @see getSelectedBlockClientId in core/block-editor store.
 */
export const getSelectedBlockClientId = getBlockEditorSelector(
	'getSelectedBlockClientId'
);

/**
 * @see getSelectedBlock in core/block-editor store.
 */
export const getSelectedBlock = getBlockEditorSelector( 'getSelectedBlock' );

/**
 * @see getBlockRootClientId in core/block-editor store.
 */
export const getBlockRootClientId = getBlockEditorSelector(
	'getBlockRootClientId'
);

/**
 * @see getBlockHierarchyRootClientId in core/block-editor store.
 */
export const getBlockHierarchyRootClientId = getBlockEditorSelector(
	'getBlockHierarchyRootClientId'
);

/**
 * @see getAdjacentBlockClientId in core/block-editor store.
 */
export const getAdjacentBlockClientId = getBlockEditorSelector(
	'getAdjacentBlockClientId'
);

/**
 * @see getPreviousBlockClientId in core/block-editor store.
 */
export const getPreviousBlockClientId = getBlockEditorSelector(
	'getPreviousBlockClientId'
);

/**
 * @see getNextBlockClientId in core/block-editor store.
 */
export const getNextBlockClientId = getBlockEditorSelector(
	'getNextBlockClientId'
);

/**
 * @see getSelectedBlocksInitialCaretPosition in core/block-editor store.
 */
export const getSelectedBlocksInitialCaretPosition = getBlockEditorSelector(
	'getSelectedBlocksInitialCaretPosition'
);

/**
 * @see getMultiSelectedBlockClientIds in core/block-editor store.
 */
export const getMultiSelectedBlockClientIds = getBlockEditorSelector(
	'getMultiSelectedBlockClientIds'
);

/**
 * @see getMultiSelectedBlocks in core/block-editor store.
 */
export const getMultiSelectedBlocks = getBlockEditorSelector(
	'getMultiSelectedBlocks'
);

/**
 * @see getFirstMultiSelectedBlockClientId in core/block-editor store.
 */
export const getFirstMultiSelectedBlockClientId = getBlockEditorSelector(
	'getFirstMultiSelectedBlockClientId'
);

/**
 * @see getLastMultiSelectedBlockClientId in core/block-editor store.
 */
export const getLastMultiSelectedBlockClientId = getBlockEditorSelector(
	'getLastMultiSelectedBlockClientId'
);

/**
 * @see isFirstMultiSelectedBlock in core/block-editor store.
 */
export const isFirstMultiSelectedBlock = getBlockEditorSelector(
	'isFirstMultiSelectedBlock'
);

/**
 * @see isBlockMultiSelected in core/block-editor store.
 */
export const isBlockMultiSelected = getBlockEditorSelector(
	'isBlockMultiSelected'
);

/**
 * @see isAncestorMultiSelected in core/block-editor store.
 */
export const isAncestorMultiSelected = getBlockEditorSelector(
	'isAncestorMultiSelected'
);

/**
 * @see getMultiSelectedBlocksStartClientId in core/block-editor store.
 */
export const getMultiSelectedBlocksStartClientId = getBlockEditorSelector(
	'getMultiSelectedBlocksStartClientId'
);

/**
 * @see getMultiSelectedBlocksEndClientId in core/block-editor store.
 */
export const getMultiSelectedBlocksEndClientId = getBlockEditorSelector(
	'getMultiSelectedBlocksEndClientId'
);

/**
 * @see getBlockOrder in core/block-editor store.
 */
export const getBlockOrder = getBlockEditorSelector( 'getBlockOrder' );

/**
 * @see getBlockIndex in core/block-editor store.
 */
export const getBlockIndex = getBlockEditorSelector( 'getBlockIndex' );

/**
 * @see isBlockSelected in core/block-editor store.
 */
export const isBlockSelected = getBlockEditorSelector( 'isBlockSelected' );

/**
 * @see hasSelectedInnerBlock in core/block-editor store.
 */
export const hasSelectedInnerBlock = getBlockEditorSelector(
	'hasSelectedInnerBlock'
);

/**
 * @see isBlockWithinSelection in core/block-editor store.
 */
export const isBlockWithinSelection = getBlockEditorSelector(
	'isBlockWithinSelection'
);

/**
 * @see hasMultiSelection in core/block-editor store.
 */
export const hasMultiSelection = getBlockEditorSelector( 'hasMultiSelection' );

/**
 * @see isMultiSelecting in core/block-editor store.
 */
export const isMultiSelecting = getBlockEditorSelector( 'isMultiSelecting' );

/**
 * @see isSelectionEnabled in core/block-editor store.
 */
export const isSelectionEnabled =
	getBlockEditorSelector( 'isSelectionEnabled' );

/**
 * @see getBlockMode in core/block-editor store.
 */
export const getBlockMode = getBlockEditorSelector( 'getBlockMode' );

/**
 * @see isTyping in core/block-editor store.
 */
export const isTyping = getBlockEditorSelector( 'isTyping' );

/**
 * @see isCaretWithinFormattedText in core/block-editor store.
 */
export const isCaretWithinFormattedText = getBlockEditorSelector(
	'isCaretWithinFormattedText'
);

/**
 * @see getBlockInsertionPoint in core/block-editor store.
 */
export const getBlockInsertionPoint = getBlockEditorSelector(
	'getBlockInsertionPoint'
);

/**
 * @see isBlockInsertionPointVisible in core/block-editor store.
 */
export const isBlockInsertionPointVisible = getBlockEditorSelector(
	'isBlockInsertionPointVisible'
);

/**
 * @see isValidTemplate in core/block-editor store.
 */
export const isValidTemplate = getBlockEditorSelector( 'isValidTemplate' );

/**
 * @see getTemplate in core/block-editor store.
 */
export const getTemplate = getBlockEditorSelector( 'getTemplate' );

/**
 * @see getTemplateLock in core/block-editor store.
 */
export const getTemplateLock = getBlockEditorSelector( 'getTemplateLock' );

/**
 * @see canInsertBlockType in core/block-editor store.
 */
export const canInsertBlockType =
	getBlockEditorSelector( 'canInsertBlockType' );

/**
 * @see getInserterItems in core/block-editor store.
 */
export const getInserterItems = getBlockEditorSelector( 'getInserterItems' );

/**
 * @see hasInserterItems in core/block-editor store.
 */
export const hasInserterItems = getBlockEditorSelector( 'hasInserterItems' );

/**
 * @see getBlockListSettings in core/block-editor store.
 */
export const getBlockListSettings = getBlockEditorSelector(
	'getBlockListSettings'
);

export const __experimentalGetDefaultTemplateTypes = createRegistrySelector(
	( select ) => () => {
		deprecated(
			"select('core/editor').__experimentalGetDefaultTemplateTypes",
			{
				since: '6.8',
				alternative:
					"select('core/core-data').getCurrentTheme()?.default_template_types",
			}
		);
		return select( coreStore ).getCurrentTheme()?.default_template_types;
	}
);

/**
 * Returns the default template part areas.
 *
 * @param {Object} state Global application state.
 *
 * @return {Array} The template part areas.
 */
export const __experimentalGetDefaultTemplatePartAreas = createRegistrySelector(
	( select ) =>
		createSelector( () => {
			deprecated(
				"select('core/editor').__experimentalGetDefaultTemplatePartAreas",
				{
					since: '6.8',
					alternative:
						"select('core/core-data').getCurrentTheme()?.default_template_part_areas",
				}
			);

			const areas = ( select( coreStore ).getCurrentTheme()
				?.default_template_part_areas || [] ) as Array< {
				icon?: string;
				[ key: string ]: unknown;
			} >;

			return areas.map( ( item ) => {
				return { ...item, icon: getTemplatePartIcon( item.icon ) };
			} );
		} )
);

/**
 * Returns a default template type searched by slug.
 *
 * @param state Global application state.
 * @param slug  The template type slug.
 *
 * @return The template type.
 */
export const __experimentalGetDefaultTemplateType = createRegistrySelector(
	( select ) =>
		createSelector( ( _state: EditorState, slug: string ) => {
			deprecated(
				"select('core/editor').__experimentalGetDefaultTemplateType",
				{
					since: '6.8',
				}
			);
			const templateTypes = select( coreStore ).getCurrentTheme()
				?.default_template_types as
				Record< string, { slug?: string } > | undefined;

			if ( ! templateTypes ) {
				return EMPTY_OBJECT;
			}

			return (
				Object.values( templateTypes ).find(
					( type ) => type.slug === slug
				) ?? EMPTY_OBJECT
			);
		} )
);

/**
 * Given a template entity, return information about it which is ready to be
 * rendered, such as the title, description, and icon.
 *
 * @param state    Global application state.
 * @param template The template for which we need information.
 * @return Information about the template, including title, description, and icon.
 */
export const __experimentalGetTemplateInfo = createRegistrySelector(
	( select ) =>
		createSelector( ( _state: EditorState, template: unknown ) => {
			deprecated( "select('core/editor').__experimentalGetTemplateInfo", {
				since: '6.8',
			} );

			if ( ! template ) {
				return EMPTY_OBJECT;
			}

			const currentTheme = select( coreStore ).getCurrentTheme();

			const templateTypes = currentTheme?.default_template_types || [];
			const templateAreas =
				currentTheme?.default_template_part_areas || [];

			return getTemplateInfo( {
				template,
				templateAreas,
				templateTypes,
			} );
		} )
);

/**
 * Returns a post type label depending on the current post.
 *
 * @param state Global application state.
 *
 * @return The post type label if available, otherwise undefined.
 */
export const getPostTypeLabel = createRegistrySelector(
	( select ) => ( state: EditorState ) => {
		const currentPostType = getCurrentPostType( state );
		const postType = select( coreStore ).getPostType(
			currentPostType as string
		);
		return postType?.labels?.singular_name;
	}
);

/**
 * Returns true if the publish sidebar is opened.
 *
 * @param state Global application state
 *
 * @return Whether the publish sidebar is open.
 */
export function isPublishSidebarOpened( state: EditorState ): boolean {
	return state.publishSidebarActive;
}
