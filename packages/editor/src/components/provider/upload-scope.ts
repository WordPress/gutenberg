import { store as coreStore } from '@wordpress/core-data';
import type { SelectFunction } from '@wordpress/data';
import { store as editorStore } from '../../store';

/**
 * Returns what an interrupted upload belongs to, so that it is only offered
 * again to the same user, in the same post of the same site.
 *
 * @param select Data select function.
 * @return The scope, or undefined until all of its parts are known.
 */
export default function getUploadScope(
	select: SelectFunction
): string | undefined {
	const { getCurrentUser, getEntityRecord } = select( coreStore );
	const { getCurrentPostId, getCurrentPostType } = select( editorStore );
	const site = getEntityRecord( 'root', '__unstableBase' ) as
		{ home?: string } | undefined;
	const parts = [
		site?.home,
		getCurrentUser()?.id,
		getCurrentPostType(),
		getCurrentPostId(),
	];
	return parts.every( Boolean ) ? parts.join( '|' ) : undefined;
}
