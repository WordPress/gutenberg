/**
 * Putting the blocks back as they were, for a set of changes that failed
 * halfway.
 */
import { store as blockEditorStore } from '@wordpress/block-editor';

/**
 * Remember every block in the editor, controlled inner blocks included.
 *
 * @param registry Data registry holding the block editor store.
 * @return A function that puts back the blocks that changed since. Call it in
 * the same `registry.batch()` as the changes, so nothing sees them.
 */
export function rememberBlocks( registry: any ): () => void {
	const blockEditor = registry.select( blockEditorStore );
	const root = blockEditor.getBlocks();
	const controlled: Array< [ string, any[] ] > = blockEditor
		.getClientIdsWithDescendants()
		.filter( ( clientId: string ) =>
			blockEditor.areInnerBlocksControlled( clientId )
		)
		.map( ( clientId: string ) => [
			clientId,
			blockEditor.getBlocks( clientId ),
		] );
	return () => {
		const { resetBlocks, replaceInnerBlocks, setHasControlledInnerBlocks } =
			registry.dispatch( blockEditorStore );
		if ( blockEditor.getBlocks() !== root ) {
			resetBlocks( root );
		}
		// A reset leaves the blocks another entity controls to that entity.
		for ( const [ clientId, blocks ] of controlled ) {
			if ( ! blockEditor.areInnerBlocksControlled( clientId ) ) {
				setHasControlledInnerBlocks( clientId, true );
			}
			if ( blockEditor.getBlocks( clientId ) !== blocks ) {
				replaceInnerBlocks( clientId, blocks );
			}
		}
	};
}
