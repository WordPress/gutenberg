import type { RefCallback } from 'react';
import { useSelect } from '@wordpress/data';
import { useState, useCallback, useEffect } from '@wordpress/element';
import {
	useThrottle,
	__experimentalUseDropZone as useDropZone,
	usePrevious,
} from '@wordpress/compose';
import { isRTL } from '@wordpress/i18n';
import {
	getDistanceToNearestEdge,
	isPointContainedByRect,
} from '../../utils/math';
import useAutoGridDrop from '../grid/use-auto-grid-drop';
import useOnBlockDrop from '../use-on-block-drop';
import { store as blockEditorStore } from '../../store';
import type { EdgeName, Point } from '../../utils/math';
import type {
	ListViewDropZoneBlock,
	ListViewDropZoneTarget,
	UseListViewDropZoneOptions,
} from './types';

// When the indentation level, the corresponding left margin in `style.scss`
// must be updated as well to ensure the drop zone is aligned with the indentation.
export const NESTING_LEVEL_INDENTATION = 24;

/**
 * Determines whether the user is positioning the dragged block to be
 * moved up to a parent level.
 *
 * Determined based on nesting level indentation of the current block.
 *
 * @param point        The point representing the cursor position when dragging.
 * @param rect         The rectangle.
 * @param nestingLevel The nesting level of the block.
 * @param rtl          Whether the editor is in RTL mode.
 * @return Whether the gesture is an upward gesture.
 */
function isUpGesture(
	point: Point,
	rect: DOMRect,
	nestingLevel = 1,
	rtl = false
): boolean {
	// If the block is nested, and the user is dragging to the bottom
	// left of the block (or bottom right in RTL languages), then it is an upward gesture.
	const blockIndentPosition = rtl
		? rect.right - nestingLevel * NESTING_LEVEL_INDENTATION
		: rect.left + nestingLevel * NESTING_LEVEL_INDENTATION;
	return rtl ? point.x > blockIndentPosition : point.x < blockIndentPosition;
}

/**
 * Returns how many nesting levels up the user is attempting to drag to.
 *
 * The relative parent level is calculated based on how far
 * the cursor is from the provided nesting level (e.g. of a candidate block
 * that the user is hovering over). The nesting level is considered "desired"
 * because it is not guaranteed that the user will be able to drag to the desired level.
 *
 * The returned integer can be used to access an ascending array
 * of parent blocks, where the first item is the block the user
 * is hovering over, and the last item is the root block.
 *
 * @param point        The point representing the cursor position when dragging.
 * @param rect         The rectangle.
 * @param nestingLevel The nesting level of the block.
 * @param rtl          Whether the editor is in RTL mode.
 * @return The desired relative parent level.
 */
function getDesiredRelativeParentLevel(
	point: Point,
	rect: DOMRect,
	nestingLevel = 1,
	rtl = false
): number {
	// In RTL languages, the block indent position is from the right edge of the block.
	// In LTR languages, the block indent position is from the left edge of the block.
	const blockIndentPosition = rtl
		? rect.right - nestingLevel * NESTING_LEVEL_INDENTATION
		: rect.left + nestingLevel * NESTING_LEVEL_INDENTATION;

	const distanceBetweenPointAndBlockIndentPosition = rtl
		? blockIndentPosition - point.x
		: point.x - blockIndentPosition;

	const desiredParentLevel = Math.round(
		distanceBetweenPointAndBlockIndentPosition / NESTING_LEVEL_INDENTATION
	);

	return Math.abs( desiredParentLevel );
}

/**
 * Returns an array of the parent blocks of the block the user is dropping to.
 *
 * @param candidateBlockData The block the user is dropping to.
 * @param blocksData         Data about the blocks in list view.
 * @return An array of block parents, including the block the user is dropping to.
 */
function getCandidateBlockParents(
	candidateBlockData: ListViewDropZoneBlock,
	blocksData: ListViewDropZoneBlock[]
): ListViewDropZoneBlock[] {
	const candidateBlockParents: ListViewDropZoneBlock[] = [];
	let currentBlockData: ListViewDropZoneBlock | undefined =
		candidateBlockData;

	while ( currentBlockData ) {
		candidateBlockParents.push( { ...currentBlockData } );
		currentBlockData = blocksData.find(
			( blockData ) =>
				// The loop condition checks the current block.
				blockData.clientId === currentBlockData!.rootClientId
		);
	}

	return candidateBlockParents;
}

/**
 * Given a list of blocks data and a block index, return the next non-dragged
 * block. This is used to determine the block that the user is dropping to,
 * while ignoring the dragged block.
 *
 * @param blocksData Data about the blocks in list view.
 * @param index      The index to begin searching from.
 * @return The next non-dragged block.
 */
function getNextNonDraggedBlock(
	blocksData: ListViewDropZoneBlock[],
	index: number
): ListViewDropZoneBlock | undefined {
	const nextBlockData = blocksData[ index + 1 ];
	if ( nextBlockData && nextBlockData.isDraggedBlock ) {
		return getNextNonDraggedBlock( blocksData, index + 1 );
	}

	return nextBlockData;
}

/**
 * Determines whether the user positioning the dragged block to nest as an
 * inner block.
 *
 * Determined based on nesting level indentation of the current block, plus
 * the indentation of the next level of nesting. The vertical position of the
 * cursor must also be within the block.
 *
 * @param point        The point representing the cursor position when dragging.
 * @param rect         The rectangle.
 * @param nestingLevel The nesting level of the block.
 * @param rtl          Whether the editor is in RTL mode.
 */
function isNestingGesture(
	point: Point,
	rect: Pick< DOMRect, 'top' | 'left' | 'right' | 'bottom' >,
	nestingLevel = 1,
	rtl = false
) {
	const blockIndentPosition = rtl
		? rect.right - nestingLevel * NESTING_LEVEL_INDENTATION
		: rect.left + nestingLevel * NESTING_LEVEL_INDENTATION;

	const isNestingHorizontalGesture = rtl
		? point.x < blockIndentPosition - NESTING_LEVEL_INDENTATION
		: point.x > blockIndentPosition + NESTING_LEVEL_INDENTATION;

	return isNestingHorizontalGesture && point.y < rect.bottom;
}

// Block navigation is always a vertical list, so only allow dropping
// to the above or below a block.
const ALLOWED_DROP_EDGES: [ EdgeName, ...EdgeName[] ] = [ 'top', 'bottom' ];

/**
 * The share of a row's height, at its top and at its bottom, that still drops
 * before or after the row when dropping on a row nests. The band between them
 * nests the dragged blocks inside the row.
 */
export const DROP_ON_ROW_EDGE_RATIO = 1 / 3;

/**
 * Determines whether the cursor is over the middle band of a row, where
 * dropping on the row nests the dragged blocks inside it.
 *
 * @param point The point representing the cursor position when dragging.
 * @param rect  The rectangle of the row.
 * @return Whether the point is over the middle band of the row.
 */
function isOverRowCenter(
	point: Point,
	rect: Pick< DOMRect, 'top' | 'bottom' >
): boolean {
	const edgeHeight = ( rect.bottom - rect.top ) * DROP_ON_ROW_EDGE_RATIO;
	return (
		point.y > rect.top + edgeHeight && point.y < rect.bottom - edgeHeight
	);
}

/**
 * Given blocks data and the cursor position, compute the drop target.
 *
 * @param blocksData              Data about the blocks in list view.
 * @param position                The point representing the cursor position when dragging.
 * @param rtl                     Whether the editor is in RTL mode.
 * @param options                 Optional behaviour.
 * @param options.dropOnRowToNest Whether dropping over the middle of a row
 *                                nests the dragged blocks inside it, even when
 *                                the row has no children yet.
 *
 * @return An object containing data about the drop target.
 */
export function getListViewDropTarget(
	blocksData: ListViewDropZoneBlock[],
	position: Point,
	rtl = false,
	{ dropOnRowToNest = false }: { dropOnRowToNest?: boolean } = {}
): ListViewDropZoneTarget | undefined {
	// The edge, rect and index are set together with `candidateBlockData`.
	let candidateEdge!: 'top' | 'bottom';
	let candidateBlockData: ListViewDropZoneBlock | undefined;
	let candidateDistance: number | undefined;
	let candidateRect!: DOMRect;
	let candidateBlockIndex!: number;

	for ( let i = 0; i < blocksData.length; i++ ) {
		const blockData = blocksData[ i ];
		if ( blockData.isDraggedBlock ) {
			continue;
		}

		const rect = blockData.element.getBoundingClientRect();
		const [ distance, edge ] = getDistanceToNearestEdge(
			position,
			rect,
			ALLOWED_DROP_EDGES
		);

		const isCursorWithinBlock = isPointContainedByRect( position, rect );

		// Dropping over the middle of a row nests inside it, when opted in.
		if (
			dropOnRowToNest &&
			isCursorWithinBlock &&
			blockData.canInsertDraggedBlocksAsChild &&
			isOverRowCenter( position, rect )
		) {
			return {
				rootClientId: blockData.clientId,
				clientId: blockData.clientId,
				// Expanded rows show their children right below them, so
				// insert as the first child. Otherwise, append.
				blockIndex: blockData.isExpanded
					? 0
					: blockData.innerBlockCount || 0,
				dropPosition: 'inside',
			};
		}

		if (
			candidateDistance === undefined ||
			distance < candidateDistance ||
			isCursorWithinBlock
		) {
			candidateDistance = distance;

			const index = blocksData.indexOf( blockData );
			const previousBlockData = blocksData[ index - 1 ];

			// If dragging near the top of a block and the preceding block
			// is at the same level, use the preceding block as the candidate
			// instead, as later it makes determining a nesting drop easier.
			if (
				edge === 'top' &&
				previousBlockData &&
				previousBlockData.rootClientId === blockData.rootClientId &&
				! previousBlockData.isDraggedBlock
			) {
				candidateBlockData = previousBlockData;
				candidateEdge = 'bottom';
				candidateRect =
					previousBlockData.element.getBoundingClientRect();
				candidateBlockIndex = index - 1;
			} else {
				candidateBlockData = blockData;
				// Only the top and bottom edges are allowed.
				candidateEdge = edge as 'top' | 'bottom';
				candidateRect = rect;
				candidateBlockIndex = index;
			}

			// If the mouse position is within the block, break early
			// as the user would intend to drop either before or after
			// this block.
			//
			// This solves an issue where some rows in the list view
			// tree overlap slightly due to sub-pixel rendering.
			if ( isCursorWithinBlock ) {
				break;
			}
		}
	}

	if ( ! candidateBlockData ) {
		return;
	}

	const candidateBlockParents = getCandidateBlockParents(
		candidateBlockData,
		blocksData
	);

	const isDraggingBelow = candidateEdge === 'bottom';

	// While dragging, the drop indicator displaces the rows, so a gap can open
	// below the candidate under the cursor. Count that gap as part of the
	// candidate for the nesting gesture, otherwise the next `dragover` sees the
	// cursor below the candidate and cancels the nesting. Without displacement
	// the rows touch, and this bottom equals the candidate's own.
	const nextBlock = getNextNonDraggedBlock( blocksData, candidateBlockIndex );
	const lastBlock = blocksData[ blocksData.length - 1 ];
	const nestingRect = {
		top: candidateRect.top,
		left: candidateRect.left,
		right: candidateRect.right,
		bottom: Math.max(
			candidateRect.bottom,
			nextBlock
				? nextBlock.element.getBoundingClientRect().top
				: lastBlock.element.getBoundingClientRect().bottom
		),
	};

	// If the user is dragging towards the bottom of the block check whether
	// they might be trying to nest the block as a child.
	// If the block already has inner blocks, and is expanded, this should be treated
	// as nesting since the next block in the tree will be the first child.
	// However, if the block is collapsed, dragging beneath the block should
	// still be allowed, as the next visible block in the tree will be a sibling.
	if (
		isDraggingBelow &&
		candidateBlockData.canInsertDraggedBlocksAsChild &&
		( ( candidateBlockData.innerBlockCount > 0 &&
			candidateBlockData.isExpanded ) ||
			isNestingGesture(
				position,
				nestingRect,
				candidateBlockParents.length,
				rtl
			) )
	) {
		// If the block is expanded, insert the block as the first child.
		// Otherwise, for collapsed blocks, insert the block as the last child.
		const newBlockIndex = candidateBlockData.isExpanded
			? 0
			: candidateBlockData.innerBlockCount || 0;

		return {
			rootClientId: candidateBlockData.clientId,
			clientId: candidateBlockData.clientId,
			blockIndex: newBlockIndex,
			dropPosition: 'inside',
		};
	}

	// If the user is dragging towards the bottom of the block check whether
	// they might be trying to move the block to be at a parent level.
	if (
		isDraggingBelow &&
		candidateBlockData.rootClientId &&
		isUpGesture(
			position,
			candidateRect,
			candidateBlockParents.length,
			rtl
		)
	) {
		const currentLevel = candidateBlockData.nestingLevel;
		const nextLevel = nextBlock ? nextBlock.nestingLevel : 1;

		if ( currentLevel && nextLevel ) {
			// Determine the desired relative level of the block to be dropped.
			const desiredRelativeLevel = getDesiredRelativeParentLevel(
				position,
				candidateRect,
				candidateBlockParents.length,
				rtl
			);

			const targetParentIndex = Math.max(
				Math.min( desiredRelativeLevel, currentLevel - nextLevel ),
				0
			);

			if ( candidateBlockParents[ targetParentIndex ] ) {
				// Default to the block index of the candidate block.
				let newBlockIndex: number | undefined =
					candidateBlockData.blockIndex;

				// If the next block is at the same level, use that as the default
				// block index. This ensures that the block is dropped in the correct
				// position when dragging to the bottom of a block.
				if (
					candidateBlockParents[ targetParentIndex ].nestingLevel ===
					nextBlock?.nestingLevel
				) {
					newBlockIndex = nextBlock?.blockIndex;
				} else {
					// Otherwise, search from the current block index back
					// to find the last block index within the same target parent.
					for ( let i = candidateBlockIndex; i >= 0; i-- ) {
						const blockData = blocksData[ i ];
						if (
							blockData.rootClientId ===
							candidateBlockParents[ targetParentIndex ]
								.rootClientId
						) {
							newBlockIndex = blockData.blockIndex + 1;
							break;
						}
					}
				}

				return {
					rootClientId:
						candidateBlockParents[ targetParentIndex ].rootClientId,
					clientId: candidateBlockData.clientId,
					blockIndex: newBlockIndex,
					dropPosition: candidateEdge,
				};
			}
		}
	}

	// If dropping as a sibling, but block cannot be inserted in
	// this context, return early.
	if ( ! candidateBlockData.canInsertDraggedBlocksAsSibling ) {
		return;
	}

	const offset = isDraggingBelow ? 1 : 0;
	return {
		rootClientId: candidateBlockData.rootClientId,
		clientId: candidateBlockData.clientId,
		blockIndex: candidateBlockData.blockIndex + offset,
		dropPosition: candidateEdge,
	};
}

// Throttle options need to be defined outside of the hook to avoid
// re-creating the object on every render. This is due to a limitation
// of the `useThrottle` hook, where the options object is included
// in the dependency array for memoization.
const EXPAND_THROTTLE_OPTIONS = {
	leading: false, // Don't call the function immediately on the first call.
	trailing: true, // Do call the function on the last call.
};

/**
 * A react hook for implementing a drop zone in list view.
 *
 * @param props                 Named parameters.
 * @param props.dropZoneElement Optional element to be used as the drop zone.
 * @param props.updateExpansion Dispatch to update the expansion state of a list of block clientIds.
 * @param props.dropOnRowToNest Whether dropping over the middle of a row nests the dragged blocks inside it.
 *
 * @return The drop target.
 */
export default function useListViewDropZone( {
	dropZoneElement,
	updateExpansion,
	dropOnRowToNest = false,
}: UseListViewDropZoneOptions ): {
	ref: RefCallback< HTMLElement >;
	target: ListViewDropZoneTarget | null | undefined;
} {
	const {
		getBlockRootClientId,
		getBlockIndex,
		getBlockCount,
		getDraggedBlockClientIds,
		canInsertBlocks,
	} = useSelect( blockEditorStore );
	const [ target, setTarget ] = useState< ListViewDropZoneTarget | null >();
	const { onBlocksDrop } = useAutoGridDrop();
	const { rootClientId: targetRootClientId, blockIndex: targetBlockIndex } =
		target || {};

	// Drops only run with a target.
	const onBlockDrop = useOnBlockDrop(
		targetRootClientId,
		targetBlockIndex as number,
		{ onBlocksDrop }
	);

	const rtl = isRTL();

	const previousRootClientId = usePrevious( targetRootClientId );

	const maybeExpandBlock = useCallback(
		( _target?: ListViewDropZoneTarget | null ) => {
			// If the user is attempting to drop a block inside a collapsed block,
			// that is, using a nesting gesture flagged by 'inside' dropPosition,
			// expand the block within the list view.
			const { rootClientId } = _target || {};
			if ( ! rootClientId ) {
				return;
			}
			if ( _target?.dropPosition === 'inside' ) {
				updateExpansion( {
					type: 'expand',
					clientIds: [ rootClientId ],
				} );
			}
		},
		[ updateExpansion ]
	);

	// Throttle the maybeExpandBlock function to avoid expanding the block
	// too quickly when the user is dragging over the block. This is to
	// avoid expanding the block when the user is just passing over it.
	const throttledMaybeExpandBlock = useThrottle(
		maybeExpandBlock,
		500,
		EXPAND_THROTTLE_OPTIONS
	);

	useEffect( () => {
		if (
			target?.dropPosition !== 'inside' ||
			previousRootClientId !== target?.rootClientId
		) {
			throttledMaybeExpandBlock.cancel();
			return;
		}
		throttledMaybeExpandBlock( target );
	}, [ previousRootClientId, target, throttledMaybeExpandBlock ] );

	const draggedBlockClientIds = getDraggedBlockClientIds();
	const throttled = useThrottle(
		useCallback(
			( event: DragEvent, currentTarget: HTMLElement ) => {
				const position = { x: event.clientX, y: event.clientY };
				const isBlockDrag = !! draggedBlockClientIds?.length;

				const blockElements = Array.from(
					currentTarget.querySelectorAll< HTMLElement >(
						'[data-block]'
					)
				);

				const blocksData = blockElements.map( ( blockElement ) => {
					// The selector only matches rows with the attribute.
					const clientId = blockElement.dataset.block!;
					const isExpanded = blockElement.dataset.expanded === 'true';
					const isDraggedBlock =
						blockElement.classList.contains( 'is-dragging' );

					// Get nesting level from `aria-level` attribute because Firefox does not support `element.ariaLevel`.
					const nestingLevel = parseInt(
						// `parseInt` turns a missing attribute into `NaN`.
						blockElement.getAttribute( 'aria-level' ) as string,
						10
					);
					const rootClientId = getBlockRootClientId( clientId );

					return {
						clientId,
						isExpanded,
						rootClientId,
						blockIndex: getBlockIndex( clientId ),
						element: blockElement,
						nestingLevel: nestingLevel || undefined,
						isDraggedBlock: isBlockDrag ? isDraggedBlock : false,
						innerBlockCount: getBlockCount( clientId ),
						canInsertDraggedBlocksAsSibling: isBlockDrag
							? canInsertBlocks(
									draggedBlockClientIds,
									rootClientId
								)
							: true,
						canInsertDraggedBlocksAsChild: isBlockDrag
							? canInsertBlocks( draggedBlockClientIds, clientId )
							: true,
					};
				} );

				const newTarget = getListViewDropTarget(
					blocksData,
					position,
					rtl,
					{ dropOnRowToNest }
				);

				if ( newTarget ) {
					setTarget( newTarget );
				}
			},
			[
				canInsertBlocks,
				draggedBlockClientIds,
				dropOnRowToNest,
				getBlockCount,
				getBlockIndex,
				getBlockRootClientId,
				rtl,
			]
		),
		50
	);

	const ref = useDropZone( {
		dropZoneElement,
		onDrop( event ) {
			throttled.cancel();
			if ( target ) {
				onBlockDrop( event );
			}
			// A block dropped inside another is shown there, however soon
			// it was dropped after the block would have expanded.
			if ( target?.dropPosition === 'inside' && target.rootClientId ) {
				updateExpansion( {
					type: 'expand',
					clientIds: [ target.rootClientId ],
				} );
			}
			// Use `undefined` value to indicate that the drag has concluded.
			// This allows styling rules that are active only when a user is
			// dragging to be removed.
			setTarget( undefined );
		},
		onDragLeave() {
			throttled.cancel();
			// Use `null` value to indicate that the drop target is not valid,
			// but that the drag is still active. This allows for styling rules
			// that are active only when a user drags outside of the list view.
			setTarget( null );
		},
		onDragOver( event ) {
			// `currentTarget` is only available while the event is being
			// handled, so get it now and pass it to the throttled function.
			// https://developer.mozilla.org/en-US/docs/Web/API/Event/currentTarget
			// The listener is on the drop zone element.
			throttled( event, event.currentTarget as HTMLElement );
		},
		onDragEnd() {
			throttled.cancel();
			// Use `undefined` value to indicate that the drag has concluded.
			// This allows styling rules that are active only when a user is
			// dragging to be removed.
			setTarget( undefined );
		},
	} );

	return { ref, target };
}
