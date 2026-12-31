import { ToolbarGroup, ToolbarItem } from '@wordpress/components';
import BlockSettingsDropdown from './block-settings-dropdown';
import NoteIconToolbarSlotFill from '../../components/collab/note-icon-toolbar-slot';
import { useShowIconLabels } from '../use-show-icon-labels';
import type { BlockSettingsMenuProps } from './types';

function BlockSettingsMenu( { clientIds, ...props }: BlockSettingsMenuProps ) {
	const showIconLabels = useShowIconLabels();
	return (
		<ToolbarGroup>
			<NoteIconToolbarSlotFill.Slot fillProps={ { clientIds } } />

			<ToolbarItem>
				{ ( toggleProps ) => (
					<BlockSettingsDropdown
						clientIds={ clientIds }
						toggleProps={ {
							showTooltip: ! showIconLabels,
							...toggleProps,
							...( ! clientIds.length && {
								disabled: true,
								accessibleWhenDisabled: true,
							} ),
						} }
						{ ...props }
					/>
				) }
			</ToolbarItem>
		</ToolbarGroup>
	);
}

export default BlockSettingsMenu;
