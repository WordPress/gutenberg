import { isReusableBlock, isTemplatePart } from '@wordpress/blocks';
import { isTextField } from '@wordpress/dom';
import { ENTER, BACKSPACE, DELETE } from '@wordpress/keycodes';
import { useSelect, useDispatch } from '@wordpress/data';
import { useRefEffect } from '@wordpress/compose';
import { store as blockEditorStore } from '../../../store';
import { unlock } from '../../../lock-unlock';
import { getLayoutType } from '../../../layouts';
import {
	blockDragOffsets,
	getBlockDragGeometry,
} from '../../block-draggable/drag-offset';
import { getLayoutFrame } from '../../../utils/dom';

// The distance of the dragged blocks from the pointer.
const PILE_OFFSET = 8;

function isColorTransparent( color: string ) {
	return ! color || color === 'transparent' || color === 'rgba(0, 0, 0, 0)';
}

/**
 * Adds block behaviour:
 *   - Removes the block on BACKSPACE.
 *   - Inserts a default block on ENTER.
 *   - Disables dragging of block contents.
 *
 * For a block that is part of a multi selection, only the drag handling is
 * added, so that dragging any of the selected blocks moves them all.
 *
 * @param options                 Options.
 * @param options.clientId        Block client ID.
 * @param options.isSelected      Whether the block is selected.
 * @param options.isMultiSelected Whether the block is part of a multi selection.
 */
export function useEventHandlers( {
	clientId,
	isSelected,
	isMultiSelected,
}: {
	clientId: string;
	isSelected?: boolean;
	isMultiSelected?: boolean;
} ) {
	const {
		getBlockRootClientId,
		getSelectedBlockClientIds,
		canMoveBlocks,
		isZoomOut,
		hasMultiSelection,
		__unstableIsFullySelected,
		isSectionBlock,
		editedContentOnlySection,
		getBlock,
		getBlockAttributes,
	} = unlock( useSelect( blockEditorStore ) );
	const {
		removeBlock,
		resetZoomLevel,
		startDraggingBlocks,
		stopDraggingBlocks,
		stopDragging,
		hideInsertionPoint,
		editContentOnlySection,
	} = unlock( useDispatch( blockEditorStore ) );

	return useRefEffect< HTMLElement >(
		( node ) => {
			if ( ! isSelected && ! isMultiSelected ) {
				return;
			}

			// Ends the block drag in progress, if any. The drag styles the
			// node for its length, marks the document and the store as
			// dragging, and listens on the document for the drag to end.
			// `dragend` is dispatched at the dragged node, so it does not
			// reach the document once the node has been removed from it, as
			// when the drop moved the block to another parent: the hook ends
			// the drag when it is cleaned up so that none of that outlives it.
			let endDrag: ( () => void ) | undefined;

			/**
			 * Interprets keydown event intent to remove or insert after block if
			 * key event occurs on wrapper node. This can occur when the block has
			 * no text fields of its own, particularly after initial insertion, to
			 * allow for easy deletion and continuous writing flow to add additional
			 * content.
			 *
			 * @param event Keydown event.
			 */
			function onKeyDown( event: KeyboardEvent ) {
				const { keyCode, target } = event;

				if (
					keyCode !== ENTER &&
					keyCode !== BACKSPACE &&
					keyCode !== DELETE
				) {
					return;
				}

				// Key events target elements.
				if ( target !== node || isTextField( target as Element ) ) {
					return;
				}

				if ( keyCode === ENTER ) {
					if ( isZoomOut() ) {
						event.preventDefault();
						resetZoomLevel();
					}
				} else {
					event.preventDefault();
					removeBlock( clientId );
				}
			}

			/**
			 * Lets the browser start a drag of the block from any press
			 * inside a fully selected multi-selection. The canvas is an
			 * editing host while blocks are multi-selected, and inside an
			 * editing host the browser places a caret on press instead of
			 * dragging the draggable block, so the host and the pressed
			 * field are taken out of editing for the length of the press.
			 *
			 * @param event Mouse down event.
			 */
			function onMouseDown( event: MouseEvent ) {
				if (
					event.button !== 0 ||
					event.shiftKey ||
					event.metaKey ||
					event.ctrlKey ||
					event.altKey ||
					! isMultiSelected ||
					! hasMultiSelection() ||
					! __unstableIsFullySelected() ||
					! canMoveBlocks( getSelectedBlockClientIds() )
				) {
					return;
				}

				const { ownerDocument } = node;
				// Multi-selected blocks are not draggable by themselves;
				// the pressed one is, for the length of the press.
				const hadDraggable = node.getAttribute( 'draggable' );
				node.setAttribute( 'draggable', 'true' );
				const editables = [
					// A rendered block has a parent.
					node.parentElement!.closest< HTMLElement >(
						'[contenteditable="true"]'
					),
					// Mouse events target elements.
					( event.target as Element ).closest< HTMLElement >(
						'[contenteditable="true"]'
					),
					// `Boolean` drops the missing editing hosts.
				].filter( Boolean ) as HTMLElement[];

				for ( const element of editables ) {
					element.contentEditable = 'false';
				}

				function restore() {
					if ( hadDraggable === null ) {
						node.removeAttribute( 'draggable' );
					} else {
						node.setAttribute( 'draggable', hadDraggable );
					}
					for ( const element of editables ) {
						element.contentEditable = 'true';
					}
					ownerDocument.removeEventListener( 'mouseup', restore );
					ownerDocument.removeEventListener( 'dragend', restore );
				}

				ownerDocument.addEventListener( 'mouseup', restore );
				ownerDocument.addEventListener( 'dragend', restore );
			}

			// Adds the multi-selection drag visuals to the pressed block that
			// the block drag lifts: its top left corner hangs just below and
			// right of the pointer, so the pointer stays over the drop
			// targets, the next selected block peeks out from underneath it,
			// and a count of the dragged blocks sits on its top right corner.
			function startPile(
				event: DragEvent,
				clientIds: string[],
				rect: DOMRect,
				invertedScale: number,
				inverseParentFrame: DOMMatrix | undefined
			) {
				const { ownerDocument } = node;
				const index = clientIds.indexOf( clientId );
				const backNode = ownerDocument.querySelector< HTMLElement >(
					`[data-block="${
						clientIds[ index + 1 ] ?? clientIds[ index - 1 ]
					}"]`
				);
				// Scales a block down to a fixed diagonal.
				const cardScale = ( { width, height }: DOMRect ) =>
					Math.min( 1, 420 / Math.hypot( width, height ) );
				// Moves a block's top left corner to x, y, compensating for
				// scaling around the center.
				const toTransform = (
					from: DOMRect,
					x: number,
					y: number,
					scale: number,
					turn = 0
				) => {
					const offsetX =
						x - from.left - ( from.width * ( 1 - scale ) ) / 2;
					const offsetY =
						y - from.top - ( from.height * ( 1 - scale ) ) / 2;
					const offset = inverseParentFrame?.transformPoint( {
						x: offsetX,
						y: offsetY,
						w: 0,
					} );
					return `translate(${ offset?.x ?? offsetX * invertedScale }px, ${
						offset?.y ?? offsetY * invertedScale
					}px) scale(${ scale }) rotate(${ turn }deg)`;
				};
				const left = event.clientX + PILE_OFFSET;
				const top = event.clientY + PILE_OFFSET;
				const scale = cardScale( rect );
				const width = rect.width * scale;
				const height = rect.height * scale;

				// Hides the rest of the selection and keeps the slot styling
				// off the cards.
				ownerDocument.documentElement.dataset.dragPile = 'true';
				node.dataset.dragPile = 'true';
				node.style.transformOrigin = '50% 50%';
				node.style.transform = toTransform( rect, left, top, scale );
				node.style.opacity = '';

				let restoreBackNode: ( () => void ) | undefined;
				if ( backNode ) {
					const backRect = backNode.getBoundingClientRect();
					const backScale = cardScale( backRect );
					const backStyle = backNode.getAttribute( 'style' );
					const backId = backNode.id;
					// A shallow clone of an element is an element.
					const backClone = backNode.cloneNode() as HTMLElement;
					backClone.style.display = 'none';
					backNode.removeAttribute( 'id' );
					backNode.after( backClone );
					backNode.dataset.dragPile = 'true';
					restoreBackNode = () => {
						backNode.setAttribute( 'style', backStyle ?? '' );
						delete backNode.dataset.dragPile;
						backNode.id = backId;
						backClone.remove();
					};

					const { style } = backNode;
					if (
						isColorTransparent(
							// A rendered block's document has a window.
							ownerDocument.defaultView!.getComputedStyle(
								backNode
							).backgroundColor
						)
					) {
						style.backgroundColor = node.style.backgroundColor;
					}
					// Slides out to the left with its bottom edge peeking out
					// below the pressed block.
					style.transition = 'transform 0.2s ease-out';
					style.transform = toTransform(
						backRect,
						left - 12,
						top + height + 24 - backRect.height * backScale,
						backScale,
						1.5
					);
				}

				const countBadge = ownerDocument.createElement( 'div' );
				countBadge.className = 'block-editor-block-list__drag-count';
				countBadge.textContent = String( clientIds.length );
				ownerDocument.body.appendChild( countBadge );
				const badgeFrame = inverseParentFrame
					? getLayoutFrame( ownerDocument.body )?.inverse()
					: undefined;

				function positionCountBadge(
					clientX: number,
					clientY: number
				) {
					const x = clientX + PILE_OFFSET + width;
					const y = clientY + PILE_OFFSET;
					const point = badgeFrame?.transformPoint( { x, y } );
					countBadge.style.left = `${
						( point?.x ?? x * invertedScale ) - 12
					}px`;
					countBadge.style.top = `${
						( point?.y ?? y * invertedScale ) - 12
					}px`;
				}
				positionCountBadge( event.clientX, event.clientY );

				return {
					move( clientX: number, clientY: number ) {
						if ( backNode ) {
							backNode.style.pointerEvents = 'none';
							backNode.style.top = node.style.top;
							backNode.style.left = node.style.left;
						}
						positionCountBadge( clientX, clientY );
					},
					end() {
						delete ownerDocument.documentElement.dataset.dragPile;
						delete node.dataset.dragPile;
						restoreBackNode?.();
						countBadge.remove();
					},
				};
			}

			/**
			 * Prevents default dragging behavior within a block, except when
			 * the block is part of a multi selection (then the drag moves
			 * all selected blocks).
			 * To do: we must handle partial selections in the future and
			 * clean up the drag target.
			 *
			 * @param event Drag event.
			 */
			function onDragStart( event: DragEvent ) {
				// Checked to be an element below, before it is used as one.
				const target = event.target as Element;
				const { activeElement } = node.ownerDocument;
				// The drag may start on an image, which is draggable by
				// default: it is the block's drag as long as no nested
				// draggable, such as an inner block, is closer to the source.
				// The data and the drag image set below replace the image's.
				// A selection drag, whose source Firefox reports as the text
				// node, is not the block's.
				const isDirectBlockDrag =
					! node.isContentEditable &&
					activeElement === node &&
					! hasMultiSelection() &&
					target.nodeType === target.ELEMENT_NODE &&
					target.closest( '[draggable="true"]' ) === node;
				// When multiple blocks are selected, dragging any of them
				// moves the whole selection, the same way dragging the drag
				// handle in the block toolbar does.
				const isMultiSelectionDrag =
					isMultiSelected &&
					hasMultiSelection() &&
					__unstableIsFullySelected() &&
					canMoveBlocks( getSelectedBlockClientIds() );

				if ( ! isDirectBlockDrag && ! isMultiSelectionDrag ) {
					// Rich text carries a drag of the text selected in a field.
					// Drag events from the browser carry a data transfer.
					if ( ! event.dataTransfer!.types.includes( 'rich-text' ) ) {
						event.preventDefault();
					}
					return;
				}

				// A layout can take over the drag of its blocks, such as a
				// manual placement grid, which shows the cells the block will
				// land in. A multi-selection drag follows the pointer in every
				// layout.
				const rootClientId = getBlockRootClientId( clientId );
				const rootLayout = getBlockAttributes( rootClientId )?.layout;
				if (
					! isMultiSelectionDrag &&
					getLayoutType( rootLayout?.type )?.startChildDrag?.(
						event,
						{
							layout: rootLayout,
							clientId,
							// A block that can be dragged is in a block list.
							rootClientId: rootClientId!,
							blockElement: node,
							startDraggingBlocks,
							stopDraggingBlocks,
						}
					)
				) {
					return;
				}

				const clientIds = isMultiSelectionDrag
					? getSelectedBlockClientIds()
					: [ clientId ];
				const data = JSON.stringify( {
					type: 'block',
					srcClientIds: clientIds,
					srcRootClientId: getBlockRootClientId( clientIds[ 0 ] ),
				} );
				// Drag events from the browser carry a data transfer.
				const dataTransfer = event.dataTransfer!;
				dataTransfer.effectAllowed = 'move'; // remove "+" cursor
				dataTransfer.clearData();
				dataTransfer.setData( 'wp-blocks', data );
				const { ownerDocument } = node;
				// A rendered block's document has a window with a selection.
				const defaultView = ownerDocument.defaultView!;
				const frame =
					defaultView.frameElement as HTMLIFrameElement | null;
				const outerDocument = frame?.ownerDocument;
				const dragDocuments = new Set( [
					ownerDocument,
					outerDocument,
				] );
				const selection = defaultView.getSelection()!;
				selection.removeAllRanges();

				// Setting the drag chip as the drag image actually works, but
				// the behaviour is slightly different in every browser. In
				// Safari, it animates, in Firefox it's slightly transparent...
				// So we set a fake drag image and have to reposition it
				// ourselves.
				const dragElement = ownerDocument.createElement( 'div' );
				// Chrome will show a globe icon if the drag element does not
				// have dimensions.
				dragElement.style.width = '1px';
				dragElement.style.height = '1px';
				dragElement.style.position = 'fixed';
				dragElement.style.visibility = 'hidden';
				ownerDocument.body.appendChild( dragElement );
				dataTransfer.setDragImage( dragElement, 0, 0 );

				const rect = node.getBoundingClientRect();
				// Ensure relative positioning for rotated grid calculations.
				const useGridGeometry = !! node.closest( '.is-layout-grid' );
				const inverseParentFrame = useGridGeometry
					? getLayoutFrame( node.parentElement )?.inverse()
					: undefined;
				const dragGeometry =
					useGridGeometry && isDirectBlockDrag
						? getBlockDragGeometry( node, rect, event )
						: undefined;

				// Remove the id and leave it on a shallow clone so that drop
				// target calculations are correct.
				const id = node.id;
				// A clone of an element is an element.
				const clone = node.cloneNode() as HTMLElement;
				clone.style.display = 'none';
				node.removeAttribute( 'id' );
				node.after( clone );

				let _scale = 1;

				if ( ! useGridGeometry ) {
					let parentElement: HTMLElement | null = node;
					while ( ( parentElement = parentElement.parentElement ) ) {
						const { scale } =
							defaultView.getComputedStyle( parentElement );
						if ( scale && scale !== 'none' ) {
							_scale = parseFloat( scale );
							break;
						}
					}
				}

				const invertedScale = 1 / _scale;

				const originalNodeProperties: Record< string, string > = {};
				for ( const property of [
					'transform',
					'transformOrigin',
					'transition',
					'zIndex',
					'position',
					'top',
					'left',
					'pointerEvents',
					'opacity',
					'backgroundColor',
					// The names are style properties.
				] as const ) {
					originalNodeProperties[ property ] = node.style[ property ];
				}

				// Get scroll position.
				const originScrollTop = defaultView.scrollY;
				const originScrollLeft = defaultView.scrollX;
				const originClientX = event.clientX;
				const originClientY = event.clientY;

				// We can't use position fixed because it will behave different
				// if the html element is scaled or transformed (position will
				// no longer be relative to the viewport). The downside of
				// relative is that we have to listen to scroll events. On the
				// upside we don't have to clone to keep a space. Absolute
				// positioning might be weird because it will be based on the
				// positioned parent, but it might be worth a try.
				node.style.position = 'relative';
				node.style.top = `${ 0 }px`;
				node.style.left = `${ 0 }px`;

				node.style.zIndex = '1000';
				node.style.transition = 'transform 0.2s ease-out';
				if ( isDirectBlockDrag ) {
					node.style.opacity = '0.9';
					if ( dragGeometry ) {
						blockDragOffsets.set( node, dragGeometry.offsets );
						node.style.transform = dragGeometry.transform;
					} else {
						const originX = originClientX - rect.left;
						const originY = originClientY - rect.top;
						const dragScale =
							rect.height > 200 ? 200 / rect.height : 1;
						const y = originY * dragScale;
						blockDragOffsets.set( node, {
							topLeft: { x: originX * dragScale, y },
							topRight: {
								x: ( originX - rect.width ) * dragScale,
								y,
							},
						} );
						node.style.transformOrigin = `${ originX * invertedScale }px ${
							originY * invertedScale
						}px`;
						node.style.transform = `scale(${ dragScale })`;
					}
				}

				// If the block has no background color, use the parent's
				// background color.
				if (
					isColorTransparent(
						defaultView.getComputedStyle( node ).backgroundColor
					)
				) {
					let bgColor = 'transparent';
					let parentElement: HTMLElement | null = node;
					while ( ( parentElement = parentElement.parentElement ) ) {
						const { backgroundColor } =
							defaultView.getComputedStyle( parentElement );
						if ( ! isColorTransparent( backgroundColor ) ) {
							bgColor = backgroundColor;
							break;
						}
					}

					node.style.backgroundColor = bgColor;
				}

				const pile = isMultiSelectionDrag
					? startPile(
							event,
							clientIds,
							rect,
							invertedScale,
							inverseParentFrame
						)
					: undefined;

				let hasStarted = false;
				let lastClientX = originClientX;
				let lastClientY = originClientY;

				function dragOver( e: DragEvent ) {
					let { clientX, clientY } = e;
					if ( frame && e.currentTarget === outerDocument ) {
						// Canvas dragover events are already handled in the canvas,
						// then forwarded to the iframe element in the outer document.
						if ( e.target === frame ) {
							return;
						}
						// Grid overlays live outside the canvas. Convert their pointer
						// coordinates back to the canvas before moving the drag visual.
						const frameRect = frame.getBoundingClientRect();
						const scaleX = frameRect.width / frame.offsetWidth;
						const scaleY = frameRect.height / frame.offsetHeight;
						clientX =
							( clientX - frameRect.left ) / scaleX -
							frame.clientLeft;
						clientY =
							( clientY - frameRect.top ) / scaleY -
							frame.clientTop;
					}
					// Only trigger `over` if the mouse has moved.
					if ( clientX === lastClientX && clientY === lastClientY ) {
						return;
					}
					lastClientX = clientX;
					lastClientY = clientY;
					over();
				}

				function over() {
					if ( ! hasStarted ) {
						hasStarted = true;
						node.style.pointerEvents = 'none';
					}
					const pointerYDelta = lastClientY - originClientY;
					const pointerXDelta = lastClientX - originClientX;
					const scrollTop = defaultView.scrollY;
					const scrollLeft = defaultView.scrollX;
					const scrollTopDelta = scrollTop - originScrollTop;
					const scrollLeftDelta = scrollLeft - originScrollLeft;
					const x = pointerXDelta + scrollLeftDelta;
					const y = pointerYDelta + scrollTopDelta;
					if ( inverseParentFrame ) {
						const { a, b, c, d } = inverseParentFrame;
						node.style.top = `${ b * x + d * y }px`;
						node.style.left = `${ a * x + c * y }px`;
					} else {
						node.style.top = `${ y * invertedScale }px`;
						node.style.left = `${ x * invertedScale }px`;
					}
					pile?.move( lastClientX, lastClientY );
				}

				// Mouse events are suppressed for the length of a drag, so
				// one means the drag is over: it ends the drag when neither
				// `drop` nor `dragend` reached the document, the same way
				// `useDropZone` covers a missed `dragend`. Unlike there,
				// ending is not reversible (the node is restored and the
				// store told), so a move with a button still held, which
				// only a drag still in progress could produce, is left alone.
				function endOnMouseMove( e: MouseEvent ) {
					if ( ! e.buttons ) {
						end();
					}
				}

				function end() {
					if ( ! endDrag ) {
						return;
					}
					endDrag = undefined;
					blockDragOffsets.delete( node );
					for ( const dragDocument of dragDocuments ) {
						dragDocument?.removeEventListener(
							'dragover',
							dragOver
						);
						dragDocument?.removeEventListener( 'dragend', end );
						dragDocument?.removeEventListener( 'drop', end );
					}
					ownerDocument.removeEventListener(
						'mousemove',
						endOnMouseMove
					);
					ownerDocument.removeEventListener( 'scroll', over );
					for ( const [ property, value ] of Object.entries(
						originalNodeProperties
					) ) {
						// These are the style properties saved above.
						( node.style as unknown as Record< string, string > )[
							property
						] = value;
					}
					clone.remove();
					node.id = id;
					pile?.end();
					dragElement.remove();
					stopDraggingBlocks();
					stopDragging();
					hideInsertionPoint();
					document.body.classList.remove(
						'is-dragging-components-draggable'
					);
					ownerDocument.documentElement.classList.remove(
						'is-dragging'
					);
				}

				endDrag = end;
				for ( const dragDocument of dragDocuments ) {
					dragDocument?.addEventListener( 'dragover', dragOver );
					dragDocument?.addEventListener( 'dragend', end );
					dragDocument?.addEventListener( 'drop', end );
				}
				// The mouse moves that start a drag are dispatched before
				// `dragstart`, so none reaches this listener mid-drag.
				ownerDocument.addEventListener( 'mousemove', endOnMouseMove );
				ownerDocument.addEventListener( 'scroll', over );

				startDraggingBlocks( clientIds );
				// Important because it hides the block toolbar.
				document.body.classList.add(
					'is-dragging-components-draggable'
				);
				ownerDocument.documentElement.classList.add( 'is-dragging' );
			}

			node.addEventListener( 'dragstart', onDragStart );
			node.addEventListener( 'mousedown', onMouseDown );

			// Blocks in a multi selection only get the drag handling; the
			// key and double click handling is for the selected block.
			if ( ! isSelected ) {
				return () => {
					endDrag?.();
					node.removeEventListener( 'dragstart', onDragStart );
					node.removeEventListener( 'mousedown', onMouseDown );
				};
			}

			node.addEventListener( 'keydown', onKeyDown );

			/**
			 * Handles double-click events on section blocks to edit content only section.
			 *
			 * @param event Double-click event.
			 */
			function onDoubleClick( event: MouseEvent ) {
				const isSection = isSectionBlock( clientId );
				const block = getBlock( clientId );
				const isSyncedPattern = isReusableBlock( block );
				const isTemplatePartBlock = isTemplatePart( block );
				const isAlreadyEditing = editedContentOnlySection === clientId;

				if (
					! isSection ||
					isAlreadyEditing ||
					isSyncedPattern ||
					isTemplatePartBlock
				) {
					return;
				}

				event.preventDefault();
				editContentOnlySection( clientId );
			}

			node.addEventListener( 'dblclick', onDoubleClick );

			return () => {
				endDrag?.();
				node.removeEventListener( 'keydown', onKeyDown );
				node.removeEventListener( 'dragstart', onDragStart );
				node.removeEventListener( 'mousedown', onMouseDown );
				node.removeEventListener( 'dblclick', onDoubleClick );
			};
		},
		[
			clientId,
			isSelected,
			isMultiSelected,
			getBlockRootClientId,
			getSelectedBlockClientIds,
			getBlock,
			isReusableBlock,
			isTemplatePart,
			removeBlock,
			isZoomOut,
			resetZoomLevel,
			hasMultiSelection,
			canMoveBlocks,
			startDraggingBlocks,
			stopDraggingBlocks,
			stopDragging,
			hideInsertionPoint,
			isSectionBlock,
			editedContentOnlySection,
			editContentOnlySection,
		]
	);
}
