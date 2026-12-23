import { __ } from '@wordpress/i18n';
import { rawHandler, getBlockContent } from '@wordpress/blocks';
import { useDispatch, useSelect } from '@wordpress/data';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import { store as blockEditorStore } from '../../store';
import type { BlockHTMLConvertButtonProps } from './types';

function BlockHTMLConvertButton( { clientId }: BlockHTMLConvertButtonProps ) {
	const block = useSelect(
		( select ) => select( blockEditorStore ).getBlock( clientId ),
		[ clientId ]
	);
	const { replaceBlocks } = useDispatch( blockEditorStore );

	if ( ! block || block.name !== 'core/html' ) {
		return null;
	}

	return (
		<Menu.Item
			onClick={ () =>
				replaceBlocks(
					clientId,
					rawHandler( { HTML: getBlockContent( block ) } )
				)
			}
		>
			<Menu.ItemLabel>{ __( 'Convert to Blocks' ) }</Menu.ItemLabel>
		</Menu.Item>
	);
}

export default BlockHTMLConvertButton;
