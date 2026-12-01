import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { useBlockEditingMode } from '@wordpress/block-editor';
import type { NavigationLinkEntityRecord } from '../types';

/**
 * A React hook to determine if a navigation link or submenu's parent link is invalid.
 *
 * @param kind    The kind of link (post-type, custom, taxonomy, etc).
 * @param type    The type of post (post, page, etc).
 * @param id      The post or term id.
 * @param enabled Whether to enable the validation check.
 *
 * @return Array containing [isInvalid, isDraft] booleans.
 */
export const useIsInvalidLink = (
	kind?: string,
	type?: string,
	id?: number | string | null,
	enabled?: boolean
): [ boolean, boolean ] => {
	const isPostType =
		kind === 'post-type' || type === 'post' || type === 'page';
	const hasId = Number.isInteger( id );
	const blockEditingMode = useBlockEditingMode();

	const { postStatus, isDeleted } = useSelect(
		( select ) => {
			if ( ! isPostType ) {
				return { postStatus: null, isDeleted: false };
			}

			// Fetching the posts status is an "expensive" operation. Especially for sites with large navigations.
			// When the block is rendered in a template or other disabled contexts we can skip this check in order
			// to avoid all these additional requests that don't really add any value in that mode.
			if ( blockEditingMode === 'disabled' || ! enabled ) {
				return { postStatus: null, isDeleted: false };
			}

			const { getEntityRecord, hasFinishedResolution } =
				select( coreStore );
			const entityRecord = getEntityRecord(
				'postType',
				type ?? '',
				id ?? 0
			) as NavigationLinkEntityRecord | undefined;
			const hasResolved = hasFinishedResolution( 'getEntityRecord', [
				'postType',
				type,
				id,
			] );

			// If resolution has finished and entityRecord is undefined, the entity was deleted.
			const deleted = hasResolved && entityRecord === undefined;

			return {
				postStatus: entityRecord?.status,
				isDeleted: deleted,
			};
		},
		[ isPostType, blockEditingMode, enabled, type, id ]
	);

	// Check Navigation Link validity if:
	// 1. Link is 'post-type'.
	// 2. It has an id.
	// 3. It's neither null, nor undefined, as valid items might be either of those while loading.
	// If those conditions are met, check if
	// 1. The post status is trash (trashed).
	// 2. The entity doesn't exist (deleted).
	// If either of those is true, invalidate.
	const isInvalid = Boolean(
		isPostType &&
		hasId &&
		( isDeleted || ( postStatus && 'trash' === postStatus ) )
	);
	const isDraft = 'draft' === postStatus;

	return [ isInvalid, isDraft ];
};
