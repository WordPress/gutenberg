import { useEvent, useRefEffect } from '@wordpress/compose';
import { useSelect } from '@wordpress/data';
import { getScrollContainer } from '@wordpress/dom';
import {
	useCallback,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { isRTL } from '@wordpress/i18n';
import { store as blockEditorStore } from '../../store';
import { useBlockElement } from '../block-list/use-block-props/use-block-refs';
import { hasStickyOrFixedPositionValue } from '../../hooks/position';
import { getElementBounds } from '../../utils/dom';
import type {
	BlockToolbarPopoverPositionProps,
	UseBlockToolbarPopoverPropsOptions,
} from './types';
import type { PositionAttributes } from '../../hooks/types';

const COMMON_PROPS = {
	// Keeps the literal placement the popover expects.
	placement: 'top-start' as const,
};

// By default the toolbar sets the `shift` prop. If the user scrolls the page
// down the toolbar will stay on screen by adopting a sticky position at the
// top of the viewport.
const DEFAULT_PROPS = {
	...COMMON_PROPS,
	flip: false,
	shift: true,
};

// When there isn't enough height between the top of the block and the editor
// canvas, the `shift` prop is set to `false`, as it will cause the block to be
// obscured. The `flip` behavior is enabled, which positions the toolbar below
// the block. This only happens if the block is smaller than the viewport, as
// otherwise the toolbar will be off-screen.
const RESTRICTED_HEIGHT_PROPS = {
	...COMMON_PROPS,
	flip: true,
	shift: false,
};

/**
 * Get the room the parent selector takes before the block toolbar, with the
 * gap between them.
 *
 * @param popoverNode The block toolbar popover.
 * @param toolbarNode The toolbar box, which follows the parent selector.
 *
 * @return The room in pixels.
 */
function getParentSelectorRoom(
	popoverNode: HTMLElement,
	toolbarNode: HTMLElement
) {
	const popoverRect = popoverNode.getBoundingClientRect();
	const toolbarRect = toolbarNode.getBoundingClientRect();
	// With text labels, the toolbar can wrap below the parent selector, and
	// then it starts its own row at the popover's start.
	return isRTL()
		? popoverRect.right - toolbarRect.right
		: toolbarRect.left - popoverRect.left;
}

/**
 * Get the popover props for the block toolbar, determined by the space at the top of the canvas and the toolbar height.
 *
 * @param contentElement       The DOM element that represents the editor content or canvas.
 * @param selectedBlockElement The outer DOM element of the first selected block.
 * @param scrollContainer      The scrollable container for the contentElement.
 * @param toolbarHeight        The height of the toolbar in pixels.
 * @param isSticky             Whether or not the selected block is sticky or fixed.
 *
 * @return The popover props used to determine the position of the toolbar.
 */
function getProps(
	contentElement: HTMLElement | null | undefined,
	selectedBlockElement: Element | null | undefined,
	scrollContainer: Element | undefined,
	toolbarHeight: number,
	isSticky: boolean
): BlockToolbarPopoverPositionProps {
	if ( ! contentElement || ! selectedBlockElement ) {
		return DEFAULT_PROPS;
	}

	// Get how far the content area has been scrolled.
	const scrollTop = scrollContainer?.scrollTop || 0;

	const blockRect = getElementBounds( selectedBlockElement );
	const contentRect = contentElement.getBoundingClientRect();

	// Get the vertical position of top of the visible content area.
	const topOfContentElementInViewport = scrollTop + contentRect.top;

	// The document element's clientHeight represents the viewport height.
	const viewportHeight =
		contentElement.ownerDocument.documentElement.clientHeight;

	// The restricted height area is calculated as the sum of the
	// vertical position of the visible content area, plus the height
	// of the block toolbar.
	const restrictedTopArea = topOfContentElementInViewport + toolbarHeight;
	const hasSpaceForToolbarAbove = blockRect.top > restrictedTopArea;

	const isBlockTallerThanViewport =
		blockRect.height > viewportHeight - toolbarHeight;

	// Sticky blocks are treated as if they will never have enough space for the toolbar above.
	if (
		! isSticky &&
		( hasSpaceForToolbarAbove || isBlockTallerThanViewport )
	) {
		return DEFAULT_PROPS;
	}

	return RESTRICTED_HEIGHT_PROPS;
}

/**
 * Get how far the toolbar moves toward the block's inline start, so the
 * parent selector sits outside the block. When there isn't enough room before
 * the block, the toolbar doesn't move and the parent selector starts at the
 * block's start.
 *
 * @param contentElement       The DOM element that represents the editor content or canvas.
 * @param selectedBlockElement The outer DOM element of the first selected block.
 * @param parentSelectorRoom   The room the parent selector takes before the toolbar, in pixels.
 *
 * @return The distance in pixels.
 */
function getParentSelectorOffset(
	contentElement: HTMLElement | null | undefined,
	selectedBlockElement: Element | null | undefined,
	parentSelectorRoom: number
) {
	if ( ! contentElement || ! selectedBlockElement || ! parentSelectorRoom ) {
		return 0;
	}

	const blockRect = getElementBounds( selectedBlockElement );
	const contentRect = contentElement.getBoundingClientRect();
	const spaceBeforeBlock = isRTL()
		? contentRect.right - blockRect.right
		: blockRect.left - contentRect.left;

	return spaceBeforeBlock >= parentSelectorRoom ? parentSelectorRoom : 0;
}

/**
 * Determines the desired popover positioning behavior, returning a set of appropriate props.
 *
 * @param elements
 * @param elements.contentElement The DOM element that represents the editor content or canvas.
 * @param elements.clientId       The clientId of the first selected block.
 * @param elements.toolbarRef     The toolbar box, which follows the parent selector in the popover.
 *
 * @return The popover props used to determine the position of the toolbar.
 */
export default function useBlockToolbarPopoverProps( {
	contentElement,
	clientId,
	toolbarRef,
}: UseBlockToolbarPopoverPropsOptions ) {
	const selectedBlockElement = useBlockElement( clientId );
	const [ toolbarHeight, setToolbarHeight ] = useState( 0 );
	const { blockIndex, isSticky, selectedClientId } = useSelect(
		( select ) => {
			const {
				getBlockIndex,
				getBlockAttributes,
				getSelectedBlockClientId,
			} = select( blockEditorStore );
			return {
				blockIndex: getBlockIndex( clientId ),
				selectedClientId: getSelectedBlockClientId(),
				isSticky: hasStickyOrFixedPositionValue(
					// The function reads the position style, if any.
					getBlockAttributes( clientId ) as
						PositionAttributes | undefined
				),
			};
		},
		[ clientId ]
	);
	const scrollContainer = useMemo( () => {
		if ( ! contentElement ) {
			return;
		}
		return getScrollContainer( contentElement );
	}, [ contentElement ] );
	const popoverNodeRef = useRef< HTMLElement | null >( null );
	const [ props, setProps ] = useState( () =>
		getProps(
			contentElement,
			selectedBlockElement,
			scrollContainer,
			toolbarHeight,
			isSticky
		)
	);
	const [ parentSelectorOffset, setParentSelectorOffset ] = useState( 0 );

	// Separate states, so that React skips the render when neither changes.
	const updateProps = useCallback( () => {
		setProps(
			getProps(
				contentElement,
				selectedBlockElement,
				scrollContainer,
				toolbarHeight,
				isSticky
			)
		);
		// While the popover isn't rendered, for example when typing, keep the
		// last offset for when it shows again.
		if ( popoverNodeRef.current && toolbarRef?.current ) {
			setParentSelectorOffset(
				getParentSelectorOffset(
					contentElement,
					selectedBlockElement,
					getParentSelectorRoom(
						popoverNodeRef.current,
						toolbarRef.current
					)
				)
			);
		}
	}, [
		contentElement,
		selectedBlockElement,
		scrollContainer,
		toolbarHeight,
		isSticky,
		toolbarRef,
	] );

	// Stable, so that the popover isn't observed again when the props change.
	const onPopoverChange = useEvent( updateProps );
	const popoverRef = useRefEffect(
		( popoverNode: HTMLElement ) => {
			popoverNodeRef.current = popoverNode;
			setToolbarHeight( popoverNode.offsetHeight );
			// On mount, the layout effect below runs before the popover renders.
			onPopoverChange();

			// The parent selector's room changes with its contents, such as
			// the inserter next to it.
			const view = popoverNode.ownerDocument.defaultView;
			const resizeObserver = view?.ResizeObserver
				? new view.ResizeObserver( onPopoverChange )
				: undefined;
			resizeObserver?.observe( popoverNode );

			return () => {
				resizeObserver?.disconnect();
				popoverNodeRef.current = null;
			};
		},
		[ onPopoverChange ]
	);

	// Update props when the block is moved. This also ensures the props are
	// correct on initial mount, and when the selected block or content element
	// changes (since the callback ref will update). The selected block can also
	// change without `clientId`, as the children of a block that captures
	// toolbars share its popover, and that can add or remove the parent selector.
	useLayoutEffect( updateProps, [
		blockIndex,
		selectedClientId,
		updateProps,
	] );

	// Update props when the viewport is resized or the block is resized.
	useLayoutEffect( () => {
		if ( ! contentElement || ! selectedBlockElement ) {
			return;
		}

		// Update the toolbar props on viewport resize.
		const contentView = contentElement?.ownerDocument?.defaultView;
		contentView?.addEventListener?.( 'resize', updateProps );

		// Update the toolbar props on block resize.
		let resizeObserver: ResizeObserver | undefined;
		const blockView = selectedBlockElement?.ownerDocument?.defaultView;
		if ( blockView?.ResizeObserver ) {
			resizeObserver = new blockView.ResizeObserver( updateProps );
			resizeObserver.observe( selectedBlockElement );
		}

		return () => {
			contentView?.removeEventListener?.( 'resize', updateProps );

			if ( resizeObserver ) {
				resizeObserver.disconnect();
			}
		};
	}, [ updateProps, contentElement, selectedBlockElement ] );

	const offset = useMemo(
		() => ( { crossAxis: -parentSelectorOffset } ),
		[ parentSelectorOffset ]
	);

	return {
		...props,
		offset,
		ref: popoverRef,
	};
}
