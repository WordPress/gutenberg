import { store as blockEditorStore } from '@wordpress/block-editor';
import type { SelectFunction } from '@wordpress/data';
import { store as editorStore } from '../../../store';
import {
	TEMPLATE_PART_POST_TYPE,
	TEMPLATE_POST_TYPE,
} from '../../../store/constants';

/**
 * Returns the name of the ancestor block that saves the given block to another
 * post, if there is one.
 *
 * A note attaches to the post being edited, so on such a block it would be
 * separated from the `noteId` saved with the block.
 *
 * @param select   Data store selector function.
 * @param clientId Block client ID.
 * @return Name of the ancestor block, or `undefined` if there is none.
 */
export function getSeparatelySavedAncestor(
	select: SelectFunction,
	clientId: string
): 'core/template-part' | 'core/navigation' | undefined {
	const { getBlockAttributes, getBlockParentsByBlockName } =
		select( blockEditorStore );

	if ( getBlockParentsByBlockName( clientId, 'core/template-part' ).length ) {
		return 'core/template-part';
	}

	// Posts have always offered notes inside Navigation blocks.
	const postType = select( editorStore ).getCurrentPostType();
	if (
		postType !== TEMPLATE_POST_TYPE &&
		postType !== TEMPLATE_PART_POST_TYPE
	) {
		return undefined;
	}

	// Without a `ref`, the menu items are saved in the template itself.
	const isInSavedMenu = getBlockParentsByBlockName(
		clientId,
		'core/navigation'
	).some( ( parentId: string ) => getBlockAttributes( parentId )?.ref );

	return isInSavedMenu ? 'core/navigation' : undefined;
}
