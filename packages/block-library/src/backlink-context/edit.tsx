import type { BlockEditProps } from '@wordpress/blocks';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { SwitchControl } from '@wordpress/ui';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import type { BacklinkContextAttributes } from './types';

export default function BacklinkContextEdit( {
	attributes: { isLink },
	setAttributes,
}: BlockEditProps< BacklinkContextAttributes > ) {
	const blockProps = useBlockProps();
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	// The sentence depends on the page being viewed, which the editor
	// doesn't know in a template, so show a stand-in sentence.
	const sample = __(
		'The sentence in this post that links to the page being viewed.'
	);

	return (
		<>
			<InspectorControls>
				<ToolsPanel
					label={ __( 'Settings' ) }
					resetAll={ () => setAttributes( { isLink: false } ) }
					dropdownMenuProps={ dropdownMenuProps }
				>
					<ToolsPanelItem
						label={ __( 'Make sentence a link' ) }
						isShownByDefault
						hasValue={ () => isLink }
						onDeselect={ () => setAttributes( { isLink: false } ) }
					>
						<SwitchControl
							label={ __( 'Make sentence a link' ) }
							description={ __(
								'Link the sentence to the post it comes from. Useful when posts have no titles.'
							) }
							checked={ isLink }
							onCheckedChange={ ( value: boolean ) =>
								setAttributes( { isLink: value } )
							}
						/>
					</ToolsPanelItem>
				</ToolsPanel>
			</InspectorControls>
			<p { ...blockProps }>
				{ isLink ? (
					<a
						href="#backlink-context-pseudo-link"
						onClick={ ( event ) => event.preventDefault() }
					>
						{ sample }
					</a>
				) : (
					sample
				) }
			</p>
		</>
	);
}
