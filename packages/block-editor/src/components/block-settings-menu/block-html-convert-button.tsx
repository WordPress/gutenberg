import { __ } from '@wordpress/i18n';
import { MenuItem } from '@wordpress/components';
import { rawHandler, getBlockContent } from '@wordpress/blocks';
import { useDispatch, useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '../../store';
import type { BlockHTMLConvertButtonProps } from './types';

function BlockHTMLConvertButton( { clientId }: BlockHTMLConvertButtonProps ) {
	const block = useSelect(
		( select ) => select( blockEditorStore ).getBlock( clientId ),
		[ clientId ]
	);
	const { canInsertBlockType, getBlockRootClientId } =
		useSelect( blockEditorStore );
	const { replaceBlocks } = useDispatch( blockEditorStore );

	if ( ! block || block.name !== 'core/html' ) {
		return null;
	}

	return (
		<MenuItem
			onClick={ () =>
				replaceBlocks(
					clientId,
					rawHandler( {
						HTML: getBlockContent( block ),
						isBlockTypeAllowed: ( name ) =>
							canInsertBlockType(
								name,
								getBlockRootClientId( clientId )
							),
					} )
				)
			}
		>
			{ __( 'Convert to Blocks' ) }
		</MenuItem>
	);
}

export default BlockHTMLConvertButton;
