import { __ } from '@wordpress/i18n';
import { MenuItem } from '@wordpress/components';
import {
	rawHandler,
	getBlockContent,
	privateApis as blocksPrivateApis,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { useDispatch, useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import type { BlockHTMLConvertButtonProps } from './types';

const { getInsertableBlocks } = unlock( blocksPrivateApis );

function BlockHTMLConvertButton( { clientId }: BlockHTMLConvertButtonProps ) {
	const block = useSelect(
		( select ) => select( blockEditorStore ).getBlock( clientId ),
		[ clientId ]
	);
	const { canInsertBlockType, getBlockName, getBlockRootClientId } =
		useSelect( blockEditorStore );
	const { replaceBlocks } = useDispatch( blockEditorStore );

	if ( ! block || block.name !== 'core/html' ) {
		return null;
	}

	return (
		<MenuItem
			onClick={ () => {
				const rootClientId = getBlockRootClientId( clientId );
				const blocks = getInsertableBlocks(
					rawHandler( { HTML: getBlockContent( block ) } ),
					getBlockName( rootClientId ),
					( { name }: Block ) =>
						canInsertBlockType( name, rootClientId )
				);

				if ( blocks ) {
					replaceBlocks( clientId, blocks );
				}
			} }
		>
			{ __( 'Convert to Blocks' ) }
		</MenuItem>
	);
}

export default BlockHTMLConvertButton;
