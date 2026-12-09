import { __, _x } from '@wordpress/i18n';
import {
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import {
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { SelectControl } from '@wordpress/ui';
import getPlacementProps from './get-placement-props';
import TabToolbarControls from './tab-toolbar-controls';
import useTabListItemsSync from './use-tab-list-items-sync';
import type { TabsAttributes } from './types';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';

function Edit( {
	attributes,
	clientId,
	setAttributes,
}: BlockEditProps< TabsAttributes > ) {
	useTabListItemsSync( clientId );
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();
	const isBeside = attributes.tabPlacement === 'beside';
	const above = { value: 'above', label: _x( 'Above', 'Tab placement' ) };
	const beside = { value: 'beside', label: _x( 'Beside', 'Tab placement' ) };
	const resetTabPlacement = () =>
		setAttributes( { tabPlacement: undefined } );

	const blockProps = useBlockProps( getPlacementProps( attributes ) );

	// The template in the block type settings only specifies the two
	// structural child blocks, without inner block entries for
	// core/tab-list or core/tab-panels.
	//
	// If inner blocks were included in that template,
	// `synchronizeBlocksWithTemplate` (called whenever templateLock === 'all')
	// would recurse into the containers and truncate them to the template
	// count, causing data loss when a saved block with more than two tabs is
	// re-opened in the editor.
	//
	// Initial tab/panel creation is delegated to the tab-panels template
	// (templateLock: false, applied only when empty).
	const innerBlockProps = useInnerBlocksProps( blockProps, {
		__experimentalCaptureToolbars: true,
		templateLock: 'all',
		renderAppender: false,
	} );

	return (
		<>
			<InspectorControls>
				<ToolsPanel
					label={ __( 'Settings' ) }
					resetAll={ resetTabPlacement }
					dropdownMenuProps={ dropdownMenuProps }
				>
					<ToolsPanelItem
						label={ __( 'Tab placement' ) }
						isShownByDefault
						hasValue={ () => isBeside }
						onDeselect={ resetTabPlacement }
					>
						<SelectControl
							label={ __( 'Tab placement' ) }
							items={ [ above, beside ] }
							value={ isBeside ? beside : above }
							onValueChange={ ( item ) => {
								setAttributes( {
									tabPlacement:
										item?.value === 'beside'
											? 'beside'
											: undefined,
								} );
							} }
						/>
					</ToolsPanelItem>
				</ToolsPanel>
			</InspectorControls>
			<div { ...innerBlockProps }>
				<TabToolbarControls tabsClientId={ clientId } />
				{ innerBlockProps.children }
			</div>
		</>
	);
}

export default Edit;
