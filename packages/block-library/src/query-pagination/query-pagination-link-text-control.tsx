import { __ } from '@wordpress/i18n';
import { InspectorControls } from '@wordpress/block-editor';
import {
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { InputControl } from '@wordpress/ui';
import { decodeEntities } from '@wordpress/html-entities';
import { escapeEditableHTML } from '@wordpress/escape-html';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import type { QueryPaginationLinkTextControlProps } from './types';

/**
 * The inspector field for the label of the Next Page and Previous Page blocks.
 * It is always available, because the label can't be edited on the canvas while
 * the Pagination block hides it.
 *
 * The canvas parses the label as HTML, so the text typed here is escaped, and
 * decoded again for the field. Otherwise the canvas would drop a typed `<b>`.
 *
 * The default label is the name of the block, so it also titles the panel.
 * Content-only editing shows the panels of both blocks together.
 */
export function QueryPaginationLinkTextControl( {
	value,
	defaultLabel,
	onChange,
}: QueryPaginationLinkTextControlProps ) {
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();
	return (
		<InspectorControls group="content">
			<ToolsPanel
				label={ defaultLabel }
				resetAll={ () => onChange( undefined ) }
				dropdownMenuProps={ dropdownMenuProps }
			>
				<ToolsPanelItem
					isShownByDefault
					label={ __( 'Text' ) }
					hasValue={ () => !! value }
					onDeselect={ () => onChange( undefined ) }
				>
					<InputControl
						label={ __( 'Text' ) }
						description={ __(
							'Screen readers announce this text even when the Pagination block hides it.'
						) }
						value={ decodeEntities( value ?? '' ) }
						onValueChange={ ( newValue ) =>
							onChange(
								escapeEditableHTML( newValue ) || undefined
							)
						}
						placeholder={ defaultLabel }
					/>
				</ToolsPanelItem>
			</ToolsPanel>
		</InspectorControls>
	);
}
