import clsx from 'clsx';
import { speak } from '@wordpress/a11y';
import {
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { sprintf, __ } from '@wordpress/i18n';
import DataViewsContext from '../dataviews-context';
import {
	getMovePosition,
	getSortedManualField,
	isCompleteListVisible,
	isViewReorderable,
	type MovePosition,
} from '../../utils/reordering';
import type { NormalizedField } from '../../types';

type DropIndicator = {
	index: number;
	position: MovePosition;
} | null;

type DragState = {
	sourceIndex: number;
	itemId: string;
} | null;

export type HandleProps = {
	'aria-pressed': boolean;
	className: string;
	draggable: boolean;
	'aria-keyshortcuts': string;
	onDragEnd: ( event: React.DragEvent< HTMLElement > ) => void;
	onDragStart: ( event: React.DragEvent< HTMLElement > ) => void;
	onKeyDown: ( event: React.KeyboardEvent< HTMLElement > ) => void;
};

export type RowProps = {
	className: string;
	onDragOver: ( event: React.DragEvent< HTMLElement > ) => void;
	onDrop: ( event: React.DragEvent< HTMLElement > ) => void;
};

interface UseReorderingOptions< Item > {
	/**
	 * The rendered items in their sorted order.
	 */
	items: Item[];
	/**
	 * Callback to get an item's id.
	 */
	getItemId: ( item: Item ) => string;
}

export interface Reordering {
	/**
	 * Whether reordering is available.
	 */
	enabled: boolean;
	/**
	 * The id of the item being dragged, or null.
	 */
	draggingId: string | null;
	/**
	 * The current drop target: an item index and the position relative to
	 * it, or null.
	 */
	dropIndicator: DropIndicator;
	/**
	 * The id of the item grabbed with the keyboard, or null.
	 */
	grabbedId: string | null;
	/**
	 * Props to merge into the row element for the item at the given index.
	 */
	rowProps: ( index: number ) => RowProps;
	/**
	 * Props for the drag handle button of the item at the given index.
	 * Includes the keyboard based reordering handlers.
	 */
	handleProps: ( index: number ) => HandleProps;
	/**
	 * Moves the item with the given id to the 1-based position in the
	 * rendered sequence by signaling `onMoveItem` with the same source,
	 * target, and position contract as drag and keyboard reordering.
	 */
	moveItemToPosition: ( itemId: string, position: number ) => void;
}

const REORDER_DATA_TYPE = 'application/x-wordpress-dataviews-reorder';

/**
 * Hook providing the drag and drop and keyboard reordering state for a
 * layout rendering the items as an ordered list of rows.
 *
 * Reordering is enabled when the view is sorted by a field with
 * `enableSorting: 'manual'`, the consumer provides the `onMoveItem`
 * callback, the list has more than one item, and the complete dataset is
 * rendered. Every move is signaled to the consumer through that callback;
 * updating the data is the consumer's responsibility.
 *
 * @param options           Hook options.
 * @param options.items
 * @param options.getItemId
 * @return The reordering state and handlers.
 */
export default function useReordering< Item >( {
	items,
	getItemId,
}: UseReorderingOptions< Item > ): Reordering {
	const { view, fields, onMoveItem, paginationInfo } =
		useContext( DataViewsContext );
	const manualSortField = getSortedManualField(
		fields as NormalizedField< Item >[],
		view
	);
	const enabled =
		items.length > 1 &&
		!! onMoveItem &&
		!! manualSortField &&
		isViewReorderable( view ) &&
		isCompleteListVisible( items, paginationInfo );

	const [ dragState, setDragState ] = useState< DragState >( null );
	const dragStateRef = useRef< DragState >( null );
	const [ dropIndicator, setDropIndicator ] =
		useState< DropIndicator >( null );
	const dropIndicatorRef = useRef< DropIndicator >( null );
	const [ grabbedId, setGrabbedId ] = useState< string | null >( null );
	const [ grabTargetIndex, setGrabTargetIndex ] = useState< number | null >(
		null
	);
	const itemsRef = useRef( items );
	useEffect( () => {
		itemsRef.current = items;
	}, [ items ] );

	const draggingId = dragState?.itemId ?? null;

	const setDropIndicatorSync = useCallback( ( next: DropIndicator ) => {
		const current = dropIndicatorRef.current;
		if (
			current === next ||
			( current !== null &&
				next !== null &&
				current.index === next.index &&
				current.position === next.position )
		) {
			return;
		}
		dropIndicatorRef.current = next;
		setDropIndicator( next );
	}, [] );

	const signalMove = useCallback(
		(
			sourceIndex: number,
			targetIndex: number,
			explicitPosition?: MovePosition
		) => {
			if ( ! onMoveItem ) {
				return;
			}
			const currentItems = itemsRef.current;
			if (
				! Number.isInteger( sourceIndex ) ||
				! Number.isInteger( targetIndex ) ||
				sourceIndex < 0 ||
				targetIndex < 0 ||
				sourceIndex >= currentItems.length ||
				targetIndex >= currentItems.length
			) {
				return;
			}
			const sourceItem = currentItems[ sourceIndex ];
			const targetItem = currentItems[ targetIndex ];
			if ( sourceItem === undefined || targetItem === undefined ) {
				return;
			}
			const position =
				explicitPosition ?? getMovePosition( sourceIndex, targetIndex );
			// Dropping on the source, or before the row below or after the
			// row above, keeps the item at its current position.
			if (
				targetIndex === sourceIndex ||
				( position === 'before' && targetIndex === sourceIndex + 1 ) ||
				( position === 'after' && targetIndex === sourceIndex - 1 )
			) {
				return;
			}
			onMoveItem( {
				source: sourceItem,
				target: targetItem,
				position,
			} );
		},
		[ onMoveItem ]
	);

	const resetDrag = useCallback( () => {
		dragStateRef.current = null;
		dropIndicatorRef.current = null;
		setDragState( null );
		setDropIndicator( null );
	}, [] );

	const clearGrab = useCallback( () => {
		setGrabbedId( null );
		setGrabTargetIndex( null );
		setDropIndicatorSync( null );
	}, [ setDropIndicatorSync ] );

	// Reset any transient reordering state when the item disappears or
	// reordering becomes unavailable.
	useEffect( () => {
		if ( ! enabled ) {
			if ( dragStateRef.current !== null ) {
				dragStateRef.current = null;
				setDragState( null );
			}
			if ( dropIndicatorRef.current !== null ) {
				dropIndicatorRef.current = null;
				setDropIndicator( null );
			}
			setGrabbedId( null );
			setGrabTargetIndex( null );
			return;
		}
		if (
			grabbedId !== null &&
			! items.some( ( item ) => getItemId( item ) === grabbedId )
		) {
			setGrabbedId( null );
			setGrabTargetIndex( null );
			resetDrag();
			return;
		}
		if (
			dragState !== null &&
			! items.some( ( item ) => getItemId( item ) === dragState.itemId )
		) {
			resetDrag();
		}
	}, [ enabled, items, getItemId, grabbedId, dragState, resetDrag ] );

	const commitDrop = useCallback(
		( event: React.DragEvent< HTMLElement > ) => {
			event.preventDefault();
			const drag = dragStateRef.current;
			const indicator = dropIndicatorRef.current;
			if ( ! drag || ! indicator ) {
				resetDrag();
				return;
			}
			const currentItems = itemsRef.current;
			const sourceIndex = currentItems.findIndex(
				( item ) => getItemId( item ) === drag.itemId
			);
			const targetIndex = indicator.index;
			if (
				sourceIndex < 0 ||
				targetIndex < 0 ||
				targetIndex >= currentItems.length
			) {
				resetDrag();
				return;
			}
			signalMove( sourceIndex, targetIndex, indicator.position );
			resetDrag();
		},
		[ getItemId, signalMove, resetDrag ]
	);

	const updateDropTarget = useCallback(
		( event: React.DragEvent< HTMLElement >, index: number ) => {
			const drag = dragStateRef.current;
			if ( ! drag ) {
				return;
			}
			event.preventDefault();
			event.dataTransfer.dropEffect = 'move';
			const rowRect = event.currentTarget.getBoundingClientRect();
			const position: MovePosition =
				event.clientY < rowRect.top + rowRect.height / 2
					? 'before'
					: 'after';
			const currentItems = itemsRef.current;
			const sourceIndex = currentItems.findIndex(
				( item ) => getItemId( item ) === drag.itemId
			);
			if (
				sourceIndex < 0 ||
				index < 0 ||
				index >= currentItems.length
			) {
				setDropIndicatorSync( null );
				return;
			}
			// Dropping before the row above or below the source keeps the
			// current position: there is nothing to indicate.
			const isSamePosition =
				( position === 'before' && index - 1 === sourceIndex ) ||
				( position === 'after' && index + 1 === sourceIndex );
			setDropIndicatorSync(
				index === sourceIndex || isSamePosition
					? null
					: { index, position }
			);
		},
		[ getItemId, setDropIndicatorSync ]
	);

	const handleKeyDown = useCallback(
		( event: React.KeyboardEvent< HTMLElement >, index: number ) => {
			const item = items[ index ];
			if ( item === undefined ) {
				return;
			}
			const itemId = getItemId( item );
			const findIndexById = ( id: string ) =>
				items.findIndex(
					( currentItem ) => getItemId( currentItem ) === id
				);
			switch ( event.key ) {
				case ' ':
				case 'Enter': {
					event.preventDefault();
					if ( grabbedId === null ) {
						setGrabbedId( itemId );
						setGrabTargetIndex( index );
						speak(
							__(
								'Picked up. Use the up and down arrow keys to move the item between the visible items, and space or enter to drop it in its new position.'
							),
							'assertive'
						);
						return;
					}
					if ( itemId !== grabbedId ) {
						return;
					}
					const sourceIndex = findIndexById( grabbedId );
					if ( sourceIndex < 0 ) {
						clearGrab();
						speak( __( 'Reordering canceled.' ), 'assertive' );
						return;
					}
					const targetIndex =
						grabTargetIndex !== null &&
						grabTargetIndex >= 0 &&
						grabTargetIndex < items.length
							? grabTargetIndex
							: sourceIndex;
					if ( targetIndex !== sourceIndex ) {
						signalMove(
							sourceIndex,
							targetIndex,
							getMovePosition( sourceIndex, targetIndex )
						);
					}
					clearGrab();
					speak(
						sprintf(
							/* translators: %d: The position of the item in the list. */
							__( 'Dropped at position %d.' ),
							targetIndex + 1
						),
						'assertive'
					);
					return;
				}
				case 'Escape':
					if ( grabbedId !== null ) {
						event.preventDefault();
						clearGrab();
						speak( __( 'Reordering canceled.' ), 'assertive' );
					}
					return;
				case 'ArrowUp':
				case 'ArrowDown': {
					if ( grabbedId === null || itemId !== grabbedId ) {
						return;
					}
					event.preventDefault();
					const sourceIndex = findIndexById( grabbedId );
					if ( sourceIndex < 0 ) {
						clearGrab();
						return;
					}
					const offset = event.key === 'ArrowUp' ? -1 : 1;
					const currentTarget = Math.min(
						Math.max( grabTargetIndex ?? sourceIndex, 0 ),
						items.length - 1
					);
					const targetIndex = Math.min(
						Math.max( currentTarget + offset, 0 ),
						items.length - 1
					);
					if ( targetIndex === currentTarget ) {
						speak(
							sprintf(
								/* translators: %d: The position of the item in the list. */
								__( 'The item is already at position %d.' ),
								targetIndex + 1
							),
							'assertive'
						);
						return;
					}
					setGrabTargetIndex( targetIndex );
					setDropIndicatorSync(
						targetIndex === sourceIndex
							? null
							: {
									index: targetIndex,
									position: getMovePosition(
										sourceIndex,
										targetIndex
									),
								}
					);
					speak(
						sprintf(
							/* translators: 1: The position of the item in the list. 2: The total number of items. */
							__(
								'Moved to position %1$d of %2$d. Use the up and down arrow keys to keep moving the item, and space or enter to drop it in its new position.'
							),
							targetIndex + 1,
							items.length
						),
						'assertive'
					);
				}
			}
		},
		[
			items,
			getItemId,
			grabbedId,
			grabTargetIndex,
			clearGrab,
			setDropIndicatorSync,
			signalMove,
		]
	);

	const rowProps = useCallback(
		( index: number ): RowProps => {
			if ( ! enabled ) {
				return {
					className: '',
					onDragOver: () => {},
					onDrop: () => {},
				};
			}
			return {
				className: clsx( {
					'is-dragging':
						draggingId !== null &&
						draggingId === getItemId( items[ index ] ),
					'is-drop-target-before':
						dropIndicator?.index === index &&
						dropIndicator.position === 'before',
					'is-drop-target-after':
						dropIndicator?.index === index &&
						dropIndicator.position === 'after',
				} ),
				onDragOver: ( event: React.DragEvent< HTMLElement > ) =>
					updateDropTarget( event, index ),
				onDrop: ( event: React.DragEvent< HTMLElement > ) =>
					commitDrop( event ),
			};
		},
		[
			enabled,
			draggingId,
			dropIndicator,
			items,
			getItemId,
			updateDropTarget,
			commitDrop,
		]
	);

	const handleProps = useCallback(
		( index: number ): HandleProps => {
			const item = items[ index ];
			const itemId = item === undefined ? '' : getItemId( item );
			const isGrabbed = grabbedId !== null && grabbedId === itemId;
			return {
				'aria-pressed': isGrabbed,
				'aria-keyshortcuts': isGrabbed
					? 'ArrowUp ArrowDown Enter Space Escape'
					: 'Enter Space',
				className: clsx( 'dataviews-view__reorder-handle', {
					'is-dragging': draggingId === itemId,
					'is-grabbed': isGrabbed,
				} ),
				draggable: true,
				onDragEnd: () => {
					resetDrag();
				},
				onDragStart: ( event: React.DragEvent< HTMLElement > ) => {
					// Ignore drags started by an element this handle does
					// not belong to.
					if (
						event.dataTransfer.types.includes( REORDER_DATA_TYPE )
					) {
						return;
					}
					event.dataTransfer.effectAllowed = 'move';
					event.dataTransfer.setData( REORDER_DATA_TYPE, itemId );
					// Use the whole row as the drag preview rather than the
					// small handle, keeping the pointer at the same relative
					// position within the row.
					const row = event.currentTarget.closest(
						'tr.dataviews-view-table__row, .dataviews-view-list__row, tr, [role="row"], [role="article"]'
					);
					if (
						row &&
						typeof event.dataTransfer.setDragImage === 'function'
					) {
						const rowRect = row.getBoundingClientRect();
						const offsetX =
							rowRect.width || rowRect.height
								? event.clientX - rowRect.left
								: 0;
						const offsetY =
							rowRect.width || rowRect.height
								? event.clientY - rowRect.top
								: 0;
						event.dataTransfer.setDragImage(
							row,
							offsetX,
							offsetY
						);
					}
					const nextDragState = { sourceIndex: index, itemId };
					dragStateRef.current = nextDragState;
					setDragState( nextDragState );
					setDropIndicatorSync( null );
				},
				onKeyDown: ( event: React.KeyboardEvent< HTMLElement > ) =>
					handleKeyDown( event, index ),
			};
		},
		[
			items,
			getItemId,
			grabbedId,
			draggingId,
			resetDrag,
			setDropIndicatorSync,
			handleKeyDown,
		]
	);

	const moveItemToPosition = useCallback(
		( itemId: string, position: number ) => {
			if ( ! Number.isInteger( position ) ) {
				return;
			}
			const currentItems = itemsRef.current;
			const sourceIndex = currentItems.findIndex(
				( item ) => getItemId( item ) === itemId
			);
			const targetIndex = position - 1;
			if (
				sourceIndex < 0 ||
				targetIndex < 0 ||
				targetIndex >= currentItems.length
			) {
				return;
			}
			signalMove(
				sourceIndex,
				targetIndex,
				getMovePosition( sourceIndex, targetIndex )
			);
			clearGrab();
		},
		[ getItemId, signalMove, clearGrab ]
	);

	return {
		enabled,
		draggingId,
		dropIndicator,
		grabbedId,
		rowProps,
		handleProps,
		moveItemToPosition,
	};
}
