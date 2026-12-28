import { __ } from '@wordpress/i18n';
import { ToolbarButton } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import {
	rawHandler,
	serialize,
	privateApis as blocksPrivateApis,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { unlock } from '../lock-unlock';
import type { ConvertToBlocksButtonProps } from './types';

const { getInsertableBlocks } = unlock( blocksPrivateApis );

const ConvertToBlocksButton = ( { clientId }: ConvertToBlocksButtonProps ) => {
	const { replaceBlocks } = useDispatch( blockEditorStore );
	const block = useSelect(
		( select ) => {
			return select( blockEditorStore ).getBlock( clientId );
		},
		[ clientId ]
	);
	const { canInsertBlockType, getBlockName, getBlockRootClientId } =
		useSelect( blockEditorStore );

	return (
		<ToolbarButton
			onClick={ () => {
				const rootClientId = getBlockRootClientId( clientId );
				const blocks = getInsertableBlocks(
					rawHandler( { HTML: serialize( block! ) } ),
					getBlockName( rootClientId ),
					( { name }: Block ) =>
						canInsertBlockType( name, rootClientId )
				);

				if ( blocks ) {
					replaceBlocks( block!.clientId, blocks );
				}
			} }
		>
			{ __( 'Convert to blocks' ) }
		</ToolbarButton>
	);
};

export default ConvertToBlocksButton;
