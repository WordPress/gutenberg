import { __ } from '@wordpress/i18n';
import {
	rawHandler,
	getBlockContent,
	privateApis as blocksPrivateApis,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { useDispatch, useSelect } from '@wordpress/data';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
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
		<Menu.Item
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
			<Menu.ItemLabel>{ __( 'Convert to Blocks' ) }</Menu.ItemLabel>
		</Menu.Item>
	);
}

export default BlockHTMLConvertButton;
