import { MenuGroup, MenuItem } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { useListViewContext } from './context';
import { store as blockEditorStore } from '../../store';
import type { ListViewExpandCollapseMenuItemsProps } from './types';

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
	const hasNestedBlocks = useSelect(
		( select ) => {
			const { getBlockCount } = select( blockEditorStore );
			return clientIds.some( ( clientId ) => getBlockCount( clientId ) );
		},
		[ clientIds ]
	);
	const { getClientIdsOfDescendants } = useSelect( blockEditorStore );

	if ( ! hasNestedBlocks || ! updateExpansion ) {
		return null;
	}

	function updateAll( type: 'expand' | 'collapse' ) {
		updateExpansion( {
			type,
			clientIds: [
				...clientIds,
				...getClientIdsOfDescendants( clientIds ),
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
