import { store as coreStore } from '@wordpress/core-data';
import type { SelectFunction } from '@wordpress/data';
import { store as editorStore } from '../../store';

/**
 * Returns what an interrupted upload belongs to, so that it is only offered
 * again to the same user, in the same post of the same site.
 *
 * @param select Data select function.
 * @return The scope, or undefined in a preview and until all parts are known.
 */
export default function getUploadScope(
	select: SelectFunction
): string | undefined {
	const { getCurrentUser, getEntityRecord } = select( coreStore );
	const { getCurrentPostId, getCurrentPostType, getEditorSettings } =
		select( editorStore );
	const site = getEntityRecord( 'root', '__unstableBase' ) as
		{ home?: string } | undefined;
	const postType = getCurrentPostType();
	const postId = getCurrentPostId();

	// Nothing is uploaded in a preview. Return before the user is requested.
	if (
		! site?.home ||
		! postType ||
		! postId ||
		getEditorSettings().isPreviewMode
	) {
		return undefined;
	}

	const userId = getCurrentUser()?.id;
	return userId
		? [ site.home, userId, postType, postId ].join( '|' )
		: undefined;
}
