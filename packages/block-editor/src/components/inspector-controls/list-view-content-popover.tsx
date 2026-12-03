import {
	createSlotFill,
	Popover as WCPopover,
	__experimentalUseSlotFills as useSlotFills,
} from '@wordpress/components';
import type { SyntheticEvent } from 'react';
import { useState, useLayoutEffect } from '@wordpress/element';
import { useViewportMatch } from '@wordpress/compose';
import { useSelect, useDispatch, useRegistry } from '@wordpress/data';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import type { ListViewContentPopoverProps } from './types';

// Create private slot-fill for ListViewContentPanel
const LIST_VIEW_CONTENT_PANEL_SLOT = Symbol( 'ListViewContentPopover' );
const { Fill, Slot } = createSlotFill( LIST_VIEW_CONTENT_PANEL_SLOT );

export { Fill as ListViewContentFill };

// Hook to determine popover placement for inspector controls
function useInspectorPopoverPlacement() {
	const isMobile = useViewportMatch( 'medium', '<' );
	return ! isMobile
		? {
				popoverProps: {
					placement: 'left-start' as const,
					offset: 35,
					resize: false,
				},
			}
		: {};
}

/**
 * Displays a popover for the List View block inspector support.
 * Blocks can use `<InspectorControls group="content">` to display their
 * controls in this popover when inside a section with a parent that has
 * List View block support. The routing is handled automatically by
 * `InspectorControlsFill`.
 *
 * @param props
 * @param props.listViewRef Ref to the List View slot for the block inspector.
 */
export function ListViewContentPopover( {
	listViewRef,
}: ListViewContentPopoverProps ) {
	const { popoverProps } = useInspectorPopoverPlacement();
	const fills = useSlotFills( LIST_VIEW_CONTENT_PANEL_SLOT );
	const hasFills = Boolean( fills && fills.length );

	// Get both the selected client ID and the popover open state.
	const { selectedClientId, isOpen } = useSelect( ( select ) => {
		const { getSelectedBlockClientId } = select( blockEditorStore );
		const privateSelectors = unlock( select( blockEditorStore ) );

		return {
			selectedClientId: getSelectedBlockClientId(),
			isOpen: privateSelectors.isListViewContentPanelOpen(),
		};
	}, [] );

	// Query DOM for the selected block row element in List View.
	const [ anchorElement, setAnchorElement ] = useState< Element | null >(
		null
	);

	useLayoutEffect( () => {
		if ( ! selectedClientId || ! listViewRef?.current ) {
			setAnchorElement( null );
			return;
		}

		// Query for the block in list view to anchor the popover.
		// Ensures the vertical positioning of the popover matches the
		// selected block in List View.
		const element = listViewRef.current.querySelector(
			`[data-block="${ selectedClientId }"]`
		);

		setAnchorElement( element );
	}, [ selectedClientId, listViewRef ] );

	const { closeListViewContentPanel } = unlock(
		useDispatch( blockEditorStore )
	);
	const registry = useRegistry();

	// The popover closes when focus leaves it, after a delay. Clicking a row
	// moves focus to it, then selects its block and opens the popover for it.
	// A quick click can do both before the delayed close runs, so keep the
	// popover open when focus moved to the row of the block now selected.
	function onFocusOutside( event: SyntheticEvent ) {
		const focusTarget =
			'relatedTarget' in event && event.relatedTarget instanceof Element
				? event.relatedTarget
				: null;
		const row = focusTarget
			?.closest( '.block-editor-list-view-block-select-button' )
			?.closest( '[data-block]' );
		if (
			row &&
			listViewRef?.current?.contains( row ) &&
			row.getAttribute( 'data-block' ) ===
				registry.select( blockEditorStore ).getSelectedBlockClientId()
		) {
			return;
		}
		closeListViewContentPanel();
	}

	// Only render when explicitly open.
	if ( ! isOpen || ! hasFills || ! anchorElement ) {
		return null;
	}

	// The slot rendered in the popover doesn't use `bubblesVirtually`, this has a downside
	// that certain context providers (like `BlockEditContext`) are not available
	// to fills.
	// The upside is that it allows nested popovers to function correctly. If `bubblesVirtually`
	// is set opening a nest popover triggers the `onFocusOutside` of this popover and closes it.
	// Is there a solution that has no trade-offs?
	return (
		<WCPopover
			{ ...( popoverProps ?? {} ) }
			className="block-editor-inspector-list-view-content-popover"
			anchor={ anchorElement }
			onClose={ closeListViewContentPanel }
			onFocusOutside={ onFocusOutside }
		>
			<div style={ { width: '280px' } }>
				<Slot />
			</div>
		</WCPopover>
	);
}
