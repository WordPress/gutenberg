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
import { useDispatch } from '@wordpress/data';
import TabToolbarControls from '../tabs/tab-toolbar-controls';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import type { TabPanelControlsProps } from './types';

export default function Controls( {
	tabsClientId,
	blockIndex,
	isDefaultTab,
}: TabPanelControlsProps ) {
	const { updateBlockAttributes } = useDispatch( blockEditorStore );
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	return (
		<>
			<TabToolbarControls tabsClientId={ tabsClientId } />
			<InspectorControls>
				<ToolsPanel
					label={ __( 'Settings' ) }
					resetAll={ () => {
						if ( tabsClientId ) {
							updateBlockAttributes( tabsClientId, {
								activeTabIndex: 0,
							} );
						}
					} }
					dropdownMenuProps={ dropdownMenuProps }
				>
					<ToolsPanelItem
						label={ __( 'Default tab' ) }
						hasValue={ () => isDefaultTab && blockIndex !== 0 }
						onDeselect={ () => {
							if ( tabsClientId ) {
								updateBlockAttributes( tabsClientId, {
									activeTabIndex: 0,
								} );
							}
						} }
						isShownByDefault
					>
						<WCCheckboxControl
							label={ __( 'Default tab' ) }
							checked={ isDefaultTab }
							onChange={ ( value ) => {
								if ( tabsClientId ) {
									updateBlockAttributes( tabsClientId, {
										activeTabIndex: value ? blockIndex : 0,
									} );
								}
							} }
						/>
					</ToolsPanelItem>
				</ToolsPanel>
			</InspectorControls>
		</>
	);
}
