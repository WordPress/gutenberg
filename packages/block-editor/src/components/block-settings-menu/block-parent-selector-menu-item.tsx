import { useRef } from '@wordpress/element';
import { useViewportMatch } from '@wordpress/compose';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import BlockIcon from '../block-icon';
import { useShowHoveredOrFocusedGestures } from '../block-toolbar/utils';
import { store as blockEditorStore } from '../../store';
import type { BlockParentSelectorMenuItemProps } from './types';

export default function BlockParentSelectorMenuItem( {
	parentClientId,
	parentBlockType,
}: BlockParentSelectorMenuItemProps ) {
	const isSmallViewport = useViewportMatch( 'medium', '<' );
	const { selectBlock } = useDispatch( blockEditorStore );

	// Allows highlighting the parent block outline when focusing or hovering
	// the parent block selector within the child.
	const menuItemRef = useRef< HTMLDivElement >( null );
	const gesturesProps = useShowHoveredOrFocusedGestures( {
		ref: menuItemRef,
		highlightParent: true,
	} );

	if ( ! isSmallViewport ) {
		return null;
	}

	return (
		<Menu.Item
			{ ...gesturesProps }
			ref={ menuItemRef }
			prefix={ <BlockIcon icon={ parentBlockType.icon } /> }
			onClick={ () => selectBlock( parentClientId ) }
		>
			<Menu.ItemLabel>
				{ sprintf(
					/* translators: %s: Name of the block's parent. */
					__( 'Select parent block (%s)' ),
					parentBlockType.title
				) }
			</Menu.ItemLabel>
		</Menu.Item>
	);
}
