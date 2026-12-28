import { useEffect, useState, useCallback, useRef } from '@wordpress/element';
import { useSelect, useDispatch } from '@wordpress/data';
import { EntityProvider } from '@wordpress/core-data';
import {
	__unstableDisclosureContent as DisclosureContent,
	Panel,
	PanelBody,
} from '@wordpress/components';
import { useBlockProps } from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import type { RefObject } from '@wordpress/element';
import WidgetAreaInnerBlocks from './inner-blocks';
import { store as editWidgetsStore } from '../../../store';
import useIsDraggingWithin from './use-is-dragging-within';
import type { WidgetAreaAttributes } from '../types';

export default function WidgetAreaEdit( {
	clientId,
	attributes: { id, name },
}: BlockEditProps< WidgetAreaAttributes > ) {
	const isOpen = useSelect(
		( select ) =>
			select( editWidgetsStore ).getIsWidgetAreaOpen( clientId ),
		[ clientId ]
	);
	const { setIsWidgetAreaOpen } = useDispatch( editWidgetsStore );

	const wrapper = useRef< HTMLDivElement >( undefined );
	const setOpen = useCallback(
		( openState: boolean ) => setIsWidgetAreaOpen( clientId, openState ),
		[ clientId ]
	);
	const isDragging = useIsDragging( wrapper );
	const isDraggingWithin = useIsDraggingWithin( wrapper );

	const [ openedWhileDragging, setOpenedWhileDragging ] = useState( false );
	useEffect( () => {
		if ( ! isDragging ) {
			setOpenedWhileDragging( false );
			return;
		}

		if ( isDraggingWithin && ! isOpen ) {
			setOpen( true );
			setOpenedWhileDragging( true );
		} else if ( ! isDraggingWithin && isOpen && openedWhileDragging ) {
			setOpen( false );
		}
	}, [ isOpen, isDragging, isDraggingWithin, openedWhileDragging ] );

	const blockProps = useBlockProps();

	return (
		<div { ...blockProps }>
			<Panel ref={ wrapper as RefObject< HTMLDivElement > }>
				<PanelBody
					title={ name }
					opened={ isOpen }
					onToggle={ () => {
						setIsWidgetAreaOpen( clientId, ! isOpen );
					} }
					scrollAfterOpen={ ! isDragging }
				>
					{ ( { opened } ) => (
						// This is required to ensure LegacyWidget blocks are not
						// unmounted when the panel is collapsed. Unmounting legacy
						// widgets may have unintended consequences (e.g.  TinyMCE
						// not being properly reinitialized)
						<DisclosureContent
							className="wp-block-widget-area__panel-body-content"
							visible={ opened }
						>
							<EntityProvider
								kind="root"
								type="postType"
								id={ `widget-area-${ id }` }
							>
								<WidgetAreaInnerBlocks id={ id } />
							</EntityProvider>
						</DisclosureContent>
					) }
				</PanelBody>
			</Panel>
		</div>
	);
}

/**
 * A React hook to determine if dragging is active.
 *
 * @param elementRef The target elementRef object.
 *
 * @return Is dragging within the entire document.
 */
const useIsDragging = ( elementRef: RefObject< HTMLElement | undefined > ) => {
	const [ isDragging, setIsDragging ] = useState( false );

	useEffect( () => {
		const { ownerDocument } = elementRef.current!;

		function handleDragStart() {
			setIsDragging( true );
		}

		function handleDragEnd() {
			setIsDragging( false );
		}

		ownerDocument.addEventListener( 'dragstart', handleDragStart );
		ownerDocument.addEventListener( 'dragend', handleDragEnd );

		return () => {
			ownerDocument.removeEventListener( 'dragstart', handleDragStart );
			ownerDocument.removeEventListener( 'dragend', handleDragEnd );
		};
	}, [] );

	return isDragging;
};
