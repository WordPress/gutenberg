import { __ } from '@wordpress/i18n';
import {
	RangeControl,
	ToggleControl,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import {
	InspectorControls,
	useBlockEditContext,
} from '@wordpress/block-editor';
import { SelectControl } from '@wordpress/ui';
import { MIN_PREVIEW_HEIGHT, MAX_PREVIEW_HEIGHT } from './edit';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import type { FileBlockInspectorProps } from './types';

export default function FileBlockInspector( {
	hrefs,
	openInNewWindow,
	showDownloadButton,
	changeLinkDestinationOption,
	changeOpenInNewWindow,
	changeShowDownloadButton,
	displayPreview,
	changeDisplayPreview,
	previewHeight,
	changePreviewHeight,
}: FileBlockInspectorProps ) {
	const { href, textLinkHref, attachmentPage } = hrefs;
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();
	const { clientId } = useBlockEditContext();
	const isPdf = href.endsWith( '.pdf' );

	let linkDestinationItems: Array< { value: string; label: string } > = [
		{ value: href, label: __( 'URL' ) },
	];
	if ( attachmentPage ) {
		linkDestinationItems = [
			{ value: href, label: __( 'Media file' ) },
			{ value: attachmentPage, label: __( 'Attachment page' ) },
		];
	}

	return (
		<>
			<InspectorControls>
				<ToolsPanel
					label={ __( 'Settings' ) }
					resetAll={ () => {
						changeLinkDestinationOption( href );
						changeOpenInNewWindow( false );
						changeShowDownloadButton( true );
						if ( isPdf ) {
							changeDisplayPreview( true );
						}
					} }
					dropdownMenuProps={ dropdownMenuProps }
				>
					{ isPdf && (
						<ToolsPanelItem
							label={ __( 'Show inline embed' ) }
							isShownByDefault
							hasValue={ () => ! displayPreview }
							onDeselect={ () => changeDisplayPreview( true ) }
						>
							<ToggleControl
								label={ __( 'Show inline embed' ) }
								help={
									displayPreview
										? __(
												"Note: Most phone and tablet browsers won't display embedded PDFs."
											)
										: null
								}
								checked={ !! displayPreview }
								onChange={ changeDisplayPreview }
							/>
						</ToolsPanelItem>
					) }
					<ToolsPanelItem
						label={ __( 'Link to' ) }
						isShownByDefault
						hasValue={ () => textLinkHref !== href }
						onDeselect={ () => changeLinkDestinationOption( href ) }
					>
						<SelectControl
							label={ __( 'Link to' ) }
							value={
								linkDestinationItems.find(
									( item ) => item.value === textLinkHref
								) ?? linkDestinationItems[ 0 ]
							}
							items={ linkDestinationItems }
							onValueChange={ ( item ) =>
								item &&
								changeLinkDestinationOption( item.value! )
							}
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Open in new tab' ) }
						isShownByDefault
						hasValue={ () => !! openInNewWindow }
						onDeselect={ () => changeOpenInNewWindow( false ) }
					>
						<ToggleControl
							label={ __( 'Open in new tab' ) }
							checked={ openInNewWindow }
							onChange={ changeOpenInNewWindow }
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Show download button' ) }
						isShownByDefault
						hasValue={ () => ! showDownloadButton }
						onDeselect={ () => changeShowDownloadButton( true ) }
					>
						<ToggleControl
							label={ __( 'Show download button' ) }
							checked={ showDownloadButton }
							onChange={ changeShowDownloadButton }
						/>
					</ToolsPanelItem>
				</ToolsPanel>
			</InspectorControls>
			{ /* The embed's height is a dimension, so it joins the Dimensions
			panel. */ }
			{ isPdf && displayPreview && (
				<InspectorControls
					group="dimensions"
					resetAllFilter={ ( attrs: Record< string, unknown > ) => ( {
						...attrs,
						previewHeight: 600,
					} ) }
				>
					<ToolsPanelItem
						label={ __( 'Embed height' ) }
						isShownByDefault
						hasValue={ () => previewHeight !== 600 }
						onDeselect={ () => changePreviewHeight( 600 ) }
						panelId={ clientId }
					>
						<RangeControl
							label={ __( 'Embed height' ) }
							help={ __( 'In pixels.' ) }
							min={ MIN_PREVIEW_HEIGHT }
							max={ Math.max(
								MAX_PREVIEW_HEIGHT,
								previewHeight
							) }
							value={ previewHeight }
							onChange={ changePreviewHeight }
						/>
					</ToolsPanelItem>
				</InspectorControls>
			) }
		</>
	);
}
