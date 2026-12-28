import { useDispatch, useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { ToolbarButton } from '@wordpress/components';
import {
	createBlock,
	rawHandler,
	privateApis as blocksPrivateApis,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import { unlock } from '../../../lock-unlock';
import type { RawInstance } from '../types';

const { getInsertableBlocks } = unlock( blocksPrivateApis );

interface ConvertToBlocksButtonProps {
	clientId: string;
	rawInstance: RawInstance;
}

export default function ConvertToBlocksButton( {
	clientId,
	rawInstance,
}: ConvertToBlocksButtonProps ) {
	const { replaceBlocks } = useDispatch( blockEditorStore );
	const { canInsertBlockType, getBlockName, getBlockRootClientId } =
		useSelect( blockEditorStore );

	return (
		<ToolbarButton
			onClick={ () => {
				const blocks = rawHandler( { HTML: rawInstance.text! } );

				if ( rawInstance.title ) {
					blocks.unshift(
						createBlock( 'core/heading', {
							content: rawInstance.title,
						} )
					);
				}

				const rootClientId = getBlockRootClientId( clientId );
				const insertableBlocks = getInsertableBlocks(
					blocks,
					getBlockName( rootClientId ),
					( { name }: Block ) =>
						canInsertBlockType( name, rootClientId )
				);

				if ( insertableBlocks ) {
					replaceBlocks( clientId, insertableBlocks );
				}
			} }
		>
			{ __( 'Convert to blocks' ) }
		</ToolbarButton>
	);
}
