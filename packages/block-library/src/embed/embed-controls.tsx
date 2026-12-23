import { __ } from '@wordpress/i18n';
import {
	ToolbarButton,
	ToggleControl,
	ToolbarGroup,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import {
	BlockControls,
	InspectorControls,
	useBlockEditContext,
} from '@wordpress/block-editor';
import { pencil } from '@wordpress/icons';
import type { EmbedControlsProps } from './types';

function getResponsiveHelp( checked: boolean ) {
	return checked
		? __(
				'This embed will preserve its aspect ratio when the browser is resized.'
			)
		: __(
				'This embed may not preserve its aspect ratio when the browser is resized.'
			);
}

const EmbedControls = ( {
	blockSupportsResponsive,
	showEditButton,
	themeSupportsResponsive,
	allowResponsive,
	toggleResponsive,
	switchBackToURLInput,
}: EmbedControlsProps ) => {
	const { clientId } = useBlockEditContext();

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					{ showEditButton && (
						<ToolbarButton
							className="components-toolbar__control"
							label={ __( 'Edit URL' ) }
							icon={ pencil }
							onClick={ switchBackToURLInput }
						/>
					) }
				</ToolbarGroup>
			</BlockControls>
			{ themeSupportsResponsive && blockSupportsResponsive && (
				<InspectorControls
					group="dimensions"
					resetAllFilter={ ( attrs: Record< string, unknown > ) => ( {
						...attrs,
						allowResponsive: true,
					} ) }
				>
					<ToolsPanelItem
						label={ __( 'Resize for smaller devices' ) }
						isShownByDefault
						panelId={ clientId }
						hasValue={ () => ! allowResponsive }
						onDeselect={ () => toggleResponsive( true ) }
					>
						<ToggleControl
							label={ __( 'Resize for smaller devices' ) }
							checked={ allowResponsive }
							help={ getResponsiveHelp }
							onChange={ toggleResponsive }
						/>
					</ToolsPanelItem>
				</InspectorControls>
			) }
		</>
	);
};

export default EmbedControls;
