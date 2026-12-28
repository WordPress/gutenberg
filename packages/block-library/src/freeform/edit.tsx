import {
	BlockControls,
	BlockIcon,
	useBlockProps,
	store as blockEditorStore,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import {
	Button as WCButton,
	Placeholder,
	ToolbarGroup,
	ToolbarButton,
} from '@wordpress/components';
import { useState, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { classic } from '@wordpress/icons';
import type { BlockEditProps } from '@wordpress/blocks';
import { unlock } from '../lock-unlock';
import ConvertToBlocksButton from './convert-to-blocks-button';
import ModalEdit from './modal';
import type { FreeformAttributes } from './types';

const { SafeRawHTML } = unlock( blockEditorPrivateApis );

export default function FreeformEdit( {
	attributes,
	setAttributes,
	clientId,
}: BlockEditProps< FreeformAttributes > ) {
	const { content } = attributes;
	const [ isOpen, setOpen ] = useState( false );
	const editButtonRef = useRef< HTMLButtonElement | null >( null );

	const canRemove = useSelect(
		( select ) => select( blockEditorStore ).canRemoveBlock( clientId ),
		[ clientId ]
	);

	return (
		<>
			{ canRemove && (
				<BlockControls>
					<ToolbarGroup>
						<ConvertToBlocksButton clientId={ clientId } />
					</ToolbarGroup>
				</BlockControls>
			) }
			<BlockControls>
				<ToolbarGroup>
					<ToolbarButton
						ref={ editButtonRef }
						onClick={ () => setOpen( true ) }
					>
						{ __( 'Edit' ) }
					</ToolbarButton>
				</ToolbarGroup>
			</BlockControls>
			<div { ...useBlockProps() }>
				{ content ? (
					<SafeRawHTML html={ content } />
				) : (
					<Placeholder
						icon={ <BlockIcon icon={ classic } /> }
						label={ __( 'Classic' ) }
						instructions={ __(
							'Use the classic editor to add content.'
						) }
					>
						<WCButton
							__next40pxDefaultSize
							variant="primary"
							onClick={ () => setOpen( true ) }
						>
							{ __( 'Edit contents' ) }
						</WCButton>
					</Placeholder>
				) }
				{ isOpen && (
					<ModalEdit
						clientId={ clientId }
						content={ content }
						onClose={ () => {
							setOpen( false );
							if ( editButtonRef.current ) {
								editButtonRef.current.focus();
							}
						} }
						onChange={ ( newContent ) =>
							setAttributes( { content: newContent } )
						}
					/>
				) }
			</div>
		</>
	);
}
