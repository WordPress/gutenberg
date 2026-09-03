import clsx from 'clsx';
import { useSelect } from '@wordpress/data';
import { useMemo, useReducer, useLayoutEffect } from '@wordpress/element';
import { Popover as WCPopover } from '@wordpress/components';
import { isRTL } from '@wordpress/i18n';
import { store as blockEditorStore } from '../../store';
import { useBlockElement } from '../block-list/use-block-props/use-block-refs';
import usePopoverScroll from './use-popover-scroll';
import {
	getClearLine,
	getLayoutFrame,
	getLayoutRect,
	getVisibleGap,
	toClientRect,
} from '../../utils/dom';
import type { BlockPopoverInbetweenProps } from './types';

const MAX_POPOVER_RECOMPUTE_COUNTER = Number.MAX_SAFE_INTEGER;

/**
 * Positions a popover in the gap between two sibling blocks (or before/after
 * the first/last block) for the in-between insertion point UI.
 *
 * @param {Object}                        props                       Component props.
 * @param {string}                        props.previousClientId      Client id of the block before the gap.
 * @param {string}                        props.nextClientId          Client id of the block after the gap.
 * @param {import('react').ReactNode}     props.children              Popover contents.
 * @param {string}                        props.__unstablePopoverSlot Optional popover slot name.
 * @param {Object}                        props.__unstableContentRef  Ref to the scrollable canvas content.
 * @param {string}                        props.operation             Insertion operation type.
 * @param {string}                        props.nearestSide           Preferred side for group operations.
 * @param {boolean}                       props.placeBeforeFirstBlock When true and there is no previous block, place the popover above the first block (title-gap inserter).
 * @return {JSX.Element|null} In-between popover, or null when not visible.
 */
function BlockPopoverInbetween( {
	previousClientId,
	nextClientId,
	children,
	__unstablePopoverSlot,
	__unstableContentRef,
	operation = 'insert',
	nearestSide = 'right',
	// When true and there is no previous block, place the popover in the gap
	// above the first block (title-gap inserter). Leave false for drag-and-drop
	// and other index-0 indicators that expect a zero-height line.
	placeBeforeFirstBlock = false,
	...props
}: BlockPopoverInbetweenProps ) {
	// This is a temporary hack to get the inbetween inserter to recompute properly.
	const [ popoverRecomputeCounter, forcePopoverRecompute ] = useReducer(
		// Module is there to make sure that the counter doesn't overflow.
		( s: number ) => ( s + 1 ) % MAX_POPOVER_RECOMPUTE_COUNTER,
		0
	);

	const { orientation, rootClientId, isVisible } = useSelect(
		( select ) => {
			const {
				getBlockListSettings,
				getBlockRootClientId,
				isBlockVisible,
			} = select( blockEditorStore );

			// At least one neighboring block is set.
			const _rootClientId = getBlockRootClientId(
				( previousClientId ?? nextClientId )!
			);
			return {
				orientation:
					getBlockListSettings( _rootClientId )?.orientation ||
					'vertical',
				rootClientId: _rootClientId,
				// An absent neighboring block is looked up as a missing one.
				isVisible:
					isBlockVisible( previousClientId as string ) &&
					isBlockVisible( nextClientId as string ),
			};
		},
		[ previousClientId, nextClientId ]
	);
	// An absent neighboring block has no element.
	const previousElement = useBlockElement( previousClientId as string );
	const nextElement = useBlockElement( nextClientId as string );
	const isVertical = orientation === 'vertical';

	const popoverAnchor = useMemo( () => {
		if (
			// popoverRecomputeCounter is by definition always equal or greater than 0.
			// This check is only there to satisfy the correctness of the
			// exhaustive-deps rule for the `useMemo` hook.
			popoverRecomputeCounter < 0 ||
			( ! previousElement && ! nextElement ) ||
			! isVisible
		) {
			return undefined;
		}

		const contextElement =
			operation === 'group'
				? nextElement || previousElement
				: previousElement || nextElement;

		return {
			contextElement,
			getBoundingClientRect() {
				// A transformed block keeps its place in the layout, so the
				// insertion point stays in the gap between layout boxes.
				const frame = getLayoutFrame( contextElement!.parentElement );
				const previousRect = previousElement
					? getLayoutRect( previousElement, frame )
					: null;
				const nextRect = nextElement
					? getLayoutRect( nextElement, frame )
					: null;

				// At least one of the elements exists, see the check above.
				let left = 0;
				let top = 0;
				let width = 0;
				let height = 0;

				if ( operation === 'group' ) {
					const targetRect = ( nextRect || previousRect )!;
					top = targetRect.top;
					// No spacing is likely around blocks in this operation.
					// So width of the inserter containing rect is set to 0.
					width = 0;
					height = targetRect.bottom - targetRect.top;
					// Popover calculates its distance from mid-block so some
					// adjustments are needed to make it appear in the right place.
					left =
						nearestSide === 'left'
							? targetRect.left - 2
							: targetRect.right - 2;
				} else if ( isVertical ) {
					// vertical
					top = previousRect ? previousRect.bottom : nextRect!.top;
					width =
						nextRect && previousRect
							? ( previousRect.width + nextRect.width ) / 2
							: ( previousRect || nextRect )!.width;
					height =
						nextRect && previousRect
							? nextRect.top - previousRect.bottom
							: 0;
					left =
						nextRect && previousRect
							? ( previousRect.left + nextRect.left ) / 2
							: ( previousRect || nextRect )!.left;

					// Title-gap inserter only: lift the popover into the gap
					// above the first block so the "+" does not overlap it.
					if (
						placeBeforeFirstBlock &&
						! previousRect &&
						nextRect &&
						nextElement
					) {
						const { defaultView } = nextElement.ownerDocument;
						const marginTop = defaultView
							? parseFloat(
									defaultView.getComputedStyle( nextElement )
										.marginTop
							  ) || 0
							: 0;
						// Match $button-size-small so a centered "+" sits fully
						// above the block when margin is 0.
						const minInserterGap = 24;
						const gapHeight = Math.max( marginTop, minInserterGap );
						top = nextRect.top - gapHeight;
						height = gapHeight;
					}
				} else {
					top = previousRect ? previousRect.top : nextRect!.top;
					height = previousRect
						? previousRect.height
						: nextRect!.height;

					if ( isRTL() ) {
						// non vertical, rtl
						left = nextRect ? nextRect.right : previousRect!.left;
						width =
							previousRect && nextRect
								? previousRect.left - nextRect.right
								: 0;
					} else {
						// non vertical, ltr
						left = previousRect
							? previousRect.right
							: nextRect!.left;
						width =
							previousRect && nextRect
								? nextRect.left - previousRect.right
								: 0;
					}

					// Avoid a negative width which happens when the next rect
					// is on the next line.
					width = Math.max( width, 0 );
				}

				const rect = toClientRect(
					frame,
					new window.DOMRect( left, top, width, height )
				);

				// Centre the line in the space left between the painted
				// blocks, or shorten it to clear them. The block still lands
				// in the layout gap.
				if (
					isVertical &&
					operation !== 'group' &&
					previousElement &&
					nextElement
				) {
					return (
						getVisibleGap(
							previousElement,
							nextElement,
							frame,
							rect
						) ??
						getClearLine(
							previousElement,
							nextElement,
							frame,
							rect
						) ??
						rect
					);
				}

				return rect;
			},
		};
	}, [
		previousElement,
		nextElement,
		popoverRecomputeCounter,
		isVertical,
		isVisible,
		operation,
		nearestSide,
		placeBeforeFirstBlock,
	] );

	const popoverScrollRef = usePopoverScroll( __unstableContentRef );

	// This is only needed for a smooth transition when moving blocks.
	// When blocks are moved up/down, their position can be set by
	// updating the `transform` property manually (i.e. without using CSS
	// transitions or animations). The animation, which can also scroll the block
	// editor, can sometimes cause the position of the Popover to get out of sync.
	// A MutationObserver is therefore used to make sure that changes to the
	// selectedElement's attribute (i.e. `transform`) can be tracked and used to
	// trigger the Popover to rerender.
	useLayoutEffect( () => {
		if ( ! previousElement ) {
			return;
		}
		const observer = new window.MutationObserver( forcePopoverRecompute );
		observer.observe( previousElement, { attributes: true } );

		return () => {
			observer.disconnect();
		};
	}, [ previousElement ] );

	useLayoutEffect( () => {
		if ( ! nextElement ) {
			return;
		}
		const observer = new window.MutationObserver( forcePopoverRecompute );
		observer.observe( nextElement, { attributes: true } );

		return () => {
			observer.disconnect();
		};
	}, [ nextElement ] );

	useLayoutEffect( () => {
		if ( ! previousElement ) {
			return;
		}
		// Block elements live in a document with a window.
		previousElement.ownerDocument.defaultView!.addEventListener(
			'resize',
			forcePopoverRecompute
		);
		return () => {
			previousElement.ownerDocument.defaultView?.removeEventListener(
				'resize',
				forcePopoverRecompute
			);
		};
	}, [ previousElement ] );

	// If there's either a previous or a next element, show the inbetween popover.
	// Note that drag and drop uses the inbetween popover to show the drop indicator
	// before the first block and after the last block.
	if ( ( ! previousElement && ! nextElement ) || ! isVisible ) {
		return null;
	}

	// While ideally it would be enough to capture the
	// bubbling focus event from the Inserter, due to the
	// characteristics of click focusing of `button`s in
	// Firefox and Safari, it is not reliable.
	//
	// See: https://developer.mozilla.org/en-US/docs/Web/HTML/Element/button#Clicking_and_focus
	return (
		<WCPopover
			ref={ popoverScrollRef }
			animate={ false }
			anchor={ popoverAnchor }
			focusOnMount={ false }
			// Render in the old slot if needed for backward compatibility,
			// otherwise render in place (not in the default popover slot).
			__unstableSlotName={ __unstablePopoverSlot }
			inline={ ! __unstablePopoverSlot }
			// Forces a remount of the popover when its position changes
			// This makes sure the popover doesn't animate from its previous position.
			key={ nextClientId + '--' + rootClientId }
			{ ...props }
			className={ clsx(
				'block-editor-block-popover',
				'block-editor-block-popover__inbetween',
				props.className
			) }
			resize={ false }
			flip={ false }
			placement="overlay"
			variant="unstyled"
		>
			<div className="block-editor-block-popover__inbetween-container">
				{ children }
			</div>
		</WCPopover>
	);
}

export default BlockPopoverInbetween;
