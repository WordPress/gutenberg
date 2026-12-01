/**
 * Editing mode for blocks that are part of the page when the template is shown.
 *
 * Post Title and Featured Image stay selectable. The Post Content wrapper is
 * not: it has nothing to edit, and selecting it gets in the way of the page.
 * Other block types added through `editor.postContentBlockTypes` stay
 * selectable, matching the post editor.
 *
 * @see https://github.com/WordPress/gutenberg/issues/87651
 */

export const UNSELECTABLE_EDITING_MODE = 'unselectable';

/**
 * @param blockName Block type name.
 * @return Editing mode to apply while the template is shown.
 */
export function getPageContentEditingMode(
	blockName: string
): 'unselectable' | 'contentOnly' {
	if ( blockName === 'core/post-content' ) {
		return UNSELECTABLE_EDITING_MODE;
	}
	return 'contentOnly';
}
