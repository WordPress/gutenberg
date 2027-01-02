import { _x } from '@wordpress/i18n';
import { useSelect, useDispatch } from '@wordpress/data';
import { keyboardShortcut } from '@wordpress/keycodes';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import { store as blockEditorStore } from '../../store';
import { groupBlocks } from '../../utils/group-blocks';
import useConvertToGroupButtonProps from './use-convert-to-group-button-props';
import BlockGroupToolbar from './toolbar';
import type { ConvertToGroupButtonProps } from './types';

function ConvertToGroupButton( {
	clientIds,
	isGroupable,
	isUngroupable,
	onUngroup,
	blocksSelection,
	groupingBlockName,
}: ConvertToGroupButtonProps ) {
	const { getSelectedBlockClientIds } = useSelect( blockEditorStore );
	const { replaceBlocks } = useDispatch( blockEditorStore );
	const onConvertToGroup = () => {
		const newBlocks = groupBlocks( blocksSelection, groupingBlockName );
		if ( newBlocks ) {
			replaceBlocks( clientIds, newBlocks );
		}
	};

	const onConvertFromGroup = () => {
		let innerBlocks = blocksSelection[ 0 ].innerBlocks;
		if ( ! innerBlocks.length ) {
			return;
		}
		if ( onUngroup ) {
			innerBlocks = onUngroup(
				blocksSelection[ 0 ].attributes,
				blocksSelection[ 0 ].innerBlocks
			);
		}
		replaceBlocks( clientIds, innerBlocks );
	};

	if ( ! isGroupable && ! isUngroupable ) {
		return null;
	}

	const selectedBlockClientIds = getSelectedBlockClientIds();

	return (
		<>
			{ isGroupable && (
				<Menu.Item
					shortcut={
						selectedBlockClientIds.length > 1
							? keyboardShortcut.primary( 'g' )
							: undefined
					}
					onClick={ onConvertToGroup }
				>
					<Menu.ItemLabel>{ _x( 'Group', 'verb' ) }</Menu.ItemLabel>
				</Menu.Item>
			) }
			{ isUngroupable && (
				<Menu.Item onClick={ onConvertFromGroup }>
					<Menu.ItemLabel>
						{ _x(
							'Ungroup',
							'Ungrouping blocks from within a grouping block back into individual blocks within the Editor'
						) }
					</Menu.ItemLabel>
				</Menu.Item>
			) }
		</>
	);
}

export {
	BlockGroupToolbar,
	ConvertToGroupButton,
	useConvertToGroupButtonProps,
};
