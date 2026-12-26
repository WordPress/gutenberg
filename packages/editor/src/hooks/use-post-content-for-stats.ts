import { store as blockEditorStore } from '@wordpress/block-editor';
import { __unstableSerializeAndClean } from '@wordpress/blocks';
import { useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { unlock } from '../lock-unlock';
import { store as editorStore } from '../store';

/**
 * Returns the post content and the text of its synced patterns for counting.
 * The saved post contains only references to these patterns.
 */
export default function usePostContentForStats() {
	const content = useSelect(
		( select ) => select( editorStore ).getEditedPostContent(),
		[]
	);
	const patterns = useSelect( ( select ) => {
		const {
			areInnerBlocksControlled,
			getBlockName,
			getBlockParents,
			getBlocks,
			getBlocksByName,
		} = select( blockEditorStore );
		const patternIds = getBlocksByName( 'core/block' );
		if ( ! patternIds.length ) {
			return [];
		}

		const { getRenderingMode, getPostBlocksByName } = unlock(
			select( editorStore )
		);
		const inTemplate = getRenderingMode() === 'template-locked';
		const postContentId = inTemplate
			? getPostBlocksByName( 'core/post-content' )[ 0 ]
			: undefined;

		return patternIds
			.filter( ( id ) => {
				// Include nested patterns, but exclude content belonging to
				// other entities, such as a template part or navigation menu.
				const owner = getBlockParents( id, true ).find(
					( parent ) =>
						areInnerBlocksControlled( parent ) &&
						getBlockName( parent ) !== 'core/block'
				);
				return inTemplate
					? !! postContentId && owner === postContentId
					: ! owner;
			} )
			.map( ( id ) => getBlocks( id ) );
	}, [] );

	// Each instance contributes its own blocks. Nested pattern references
	// serialize as comments, so their contents are counted exactly once.
	return useMemo( () => {
		if ( ! patterns.length ) {
			return content;
		}
		return [ content, ...patterns.map( __unstableSerializeAndClean ) ].join(
			'\n'
		);
	}, [ content, patterns ] );
}
