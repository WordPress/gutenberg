import { __ } from '@wordpress/i18n';
import { DropdownMenu, ToolbarGroup, ToolbarItem } from '@wordpress/components';
import BlockStylesMenu from '../block-switcher/block-styles-menu';
import { useShowIconLabels } from '../use-show-icon-labels';
import type { BlockStylesDropdownProps } from './types';

export default function BlockStylesDropdown( {
	clientIds,
	children,
	label,
	text,
}: BlockStylesDropdownProps ) {
	const showIconLabels = useShowIconLabels();
	return (
		<ToolbarGroup>
			<ToolbarItem>
				{ ( toggleProps ) => (
					<DropdownMenu
						className="block-editor-block-switcher"
						label={ label }
						popoverProps={ {
							placement: 'bottom-start',
							className: 'block-editor-block-switcher__popover',
						} }
						icon={ children }
						text={ text }
						toggleProps={ {
							description: __( 'Change block style' ),
							showTooltip: ! showIconLabels,
							...toggleProps,
						} }
						menuProps={ { orientation: 'both' } }
					>
						{ ( { onClose } ) => (
							<div className="block-editor-block-switcher__container">
								<BlockStylesMenu
									hoveredBlock={ {
										clientId: clientIds[ 0 ],
									} }
									onSwitch={ onClose }
								/>
							</div>
						) }
					</DropdownMenu>
				) }
			</ToolbarItem>
		</ToolbarGroup>
	);
}
