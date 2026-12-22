import { __ } from '@wordpress/i18n';
import { getBlockType, hasBlockSupport } from '@wordpress/blocks';
import { useDispatch, useSelect } from '@wordpress/data';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import { store as blockEditorStore } from '../../store';
import type { BlockModeToggleProps } from './types';

export default function BlockModeToggle( { clientId }: BlockModeToggleProps ) {
	const { blockType, mode, enabled } = useSelect(
		( select ) => {
			const { getBlock, getBlockMode, getSettings } =
				select( blockEditorStore );
			const block = getBlock( clientId );

			return {
				mode: getBlockMode( clientId ),
				blockType: block ? getBlockType( block.name ) : null,
				enabled: getSettings().codeEditingEnabled && !! block?.isValid,
			};
		},
		[ clientId ]
	);
	const { toggleBlockMode } = useDispatch( blockEditorStore );

	if (
		! blockType ||
		! hasBlockSupport( blockType, 'html', true ) ||
		! enabled
	) {
		return null;
	}

	const label =
		mode === 'visual' ? __( 'Edit as HTML' ) : __( 'Edit visually' );

	return (
		<Menu.Item onClick={ () => toggleBlockMode( clientId ) }>
			<Menu.ItemLabel>{ label }</Menu.ItemLabel>
		</Menu.Item>
	);
}
