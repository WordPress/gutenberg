import {
	InspectorControls,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import {
	CheckboxControl as WCCheckboxControl,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useDispatch, useRegistry } from '@wordpress/data';
import TabToolbarControls from '../tabs/tab-toolbar-controls';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import type { TabPanelControlsProps } from './types';

export default function Controls( {
	clientId,
	tabsClientId,
	blockIndex,
	isDefaultTab,
}: TabPanelControlsProps ) {
	const registry = useRegistry();
	const { updateBlockAttributes } = useDispatch( blockEditorStore );
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	// Set or clear the default tab, clearing it on the other tab panels so
	// only one is marked.
	const setDefaultTab = ( isDefault: boolean ) => {
		const { getBlockOrder, getBlockRootClientId } =
			registry.select( blockEditorStore );
		const clientIds = getBlockOrder( getBlockRootClientId( clientId ) );

		updateBlockAttributes(
			clientIds,
			Object.fromEntries(
				clientIds.map( ( id ) => [
					id,
					{ isDefault: isDefault && id === clientId },
				] )
			),
			{ uniqueByBlock: true }
		);
	};

	return (
		<>
			<TabToolbarControls tabsClientId={ tabsClientId } />
			<InspectorControls>
				<ToolsPanel
					label={ __( 'Settings' ) }
					resetAll={ () => setDefaultTab( false ) }
					dropdownMenuProps={ dropdownMenuProps }
				>
					<ToolsPanelItem
						label={ __( 'Default tab' ) }
						hasValue={ () => isDefaultTab && blockIndex !== 0 }
						onDeselect={ () => setDefaultTab( false ) }
						isShownByDefault
					>
						<WCCheckboxControl
							label={ __( 'Default tab' ) }
							checked={ isDefaultTab }
							onChange={ setDefaultTab }
						/>
					</ToolsPanelItem>
				</ToolsPanel>
			</InspectorControls>
		</>
	);
}
