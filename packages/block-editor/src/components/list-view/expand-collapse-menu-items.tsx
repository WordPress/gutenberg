import { MenuGroup, MenuItem } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { useListViewContext } from './context';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import type { ClientIdsTreeNode } from '../../store/types';
import type { ListViewExpandCollapseMenuItemsProps } from './types';

/**
 * Returns the client IDs of every block in a List View tree.
 *
 * @param tree Tree of List View blocks.
 */
function flattenTree( tree: ClientIdsTreeNode[] ): string[] {
	return tree.flatMap( ( { clientId, innerBlocks } ) => [
		clientId,
		...flattenTree( innerBlocks ),
	] );
}

/**
 * Menu items of a List View row that expand or collapse the selected blocks
 * together with every block nested inside them.
 *
 * @param props           Component props.
 * @param props.clientIds Client IDs of the blocks of the menu.
 * @param props.onClose   Closes the menu.
 */
export default function ListViewExpandCollapseMenuItems( {
	clientIds,
	onClose,
}: ListViewExpandCollapseMenuItemsProps ) {
	const { updateExpansion } = useListViewContext();
	// Use the tree List View renders, so blocks whose nesting List View
	// hides (such as synced patterns) don't offer the items.
	const hasNestedBlocks = useSelect(
		( select ) => {
			const { getListViewClientIdsTree } = unlock(
				select( blockEditorStore )
			);
			return clientIds.some(
				( clientId ) => getListViewClientIdsTree( clientId ).length
			);
		},
		[ clientIds ]
	);
	const blockEditorSelectors = useSelect( blockEditorStore );

	if ( ! hasNestedBlocks || ! updateExpansion ) {
		return null;
	}

	function updateAll( type: 'expand' | 'collapse' ) {
		const { getListViewClientIdsTree } = unlock( blockEditorSelectors );
		updateExpansion( {
			type,
			clientIds: [
				...clientIds,
				...clientIds.flatMap( ( clientId ) =>
					flattenTree( getListViewClientIdsTree( clientId ) )
				),
			],
		} );
		onClose();
	}

	return (
		<MenuGroup>
			<MenuItem onClick={ () => updateAll( 'expand' ) }>
				{ __( 'Expand all' ) }
			</MenuItem>
			<MenuItem onClick={ () => updateAll( 'collapse' ) }>
				{ __( 'Collapse all' ) }
			</MenuItem>
		</MenuGroup>
	);
}
