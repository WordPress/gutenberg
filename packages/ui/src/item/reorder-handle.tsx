import { mergeProps } from '@base-ui/react';
import clsx from 'clsx';
import { speak } from '@wordpress/a11y';
import { useMergeRefs } from '@wordpress/compose';
import { forwardRef, useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { dragHandle } from '@wordpress/icons';
import { IconButton } from '../icon-button';
import * as Menu from '../menu';
import { liftItem, prepareReorderAnimation } from './animate-reorder';
import styles from './style.module.css';
import { useRowContext } from './context';
import type { ReorderHandleProps } from './types';
import { useReorderDrag } from './use-reorder-drag';

type Move = 'up' | 'down' | 'top' | 'bottom';

/**
 * The position a move takes a row to.
 *
 * @param move  The move.
 * @param index The position of the row.
 * @param count The number of rows.
 */
function targetOf( move: Move, index: number, count: number ) {
	switch ( move ) {
		case 'up':
			return index - 1;
		case 'down':
			return index + 1;
		case 'top':
			return 0;
		case 'bottom':
			return count - 1;
	}
}

/**
 * Whether a row at `from` can move to `to`, among `count` rows.
 *
 * @param from  The position of the row, or -1 when it is not in the list.
 * @param to    The position to move it to.
 * @param count The number of rows.
 */
function isMove( from: number, to: number, count: number ) {
	return from !== -1 && from !== to && to >= 0 && to < count;
}

/**
 * The handle that sorts a row in an `Item.Group` with `onReorder`. Drag it
 * to move the row, or press it to open a menu with Move up, Move down,
 * Move to top and Move to bottom, which works without a pointer.
 *
 * The handle sits at the start of the row, above its link or button, as
 * `Item.Actions` does. Give it a `label` that includes its row, such as
 * "Reorder Title".
 */
export const ReorderHandle = forwardRef<
	HTMLButtonElement,
	ReorderHandleProps
>( function ItemReorderHandle(
	{ className, disabled, label, onMouseDown, ...props },
	ref
) {
	const context = useRowContext( 'ReorderHandle' );
	const sortable = context?.sortable ?? null;

	if ( ! sortable && process.env.NODE_ENV !== 'production' ) {
		throw new Error(
			'Item: <Item.ReorderHandle> must be rendered in a row of an <Item.Group> with `onReorder`.'
		);
	}

	const [ open, setOpen ] = useState( false );
	// Read when the menu opens, to disable the moves that would not move
	// the row. While the menu is open, its backdrop stops drags, so only
	// the app can change the rows, as new data does. A move reads the
	// position again when it runs, so it never moves the wrong row, but
	// the menu keeps offering the moves of when it opened.
	const [ position, setPosition ] = useState( { index: -1, count: 0 } );
	const triggerRef = useRef< HTMLButtonElement >( null );
	const mergedRef = useMergeRefs( [ ref, triggerRef ] );

	/**
	 * Whether the handle is disabled now: by its prop, or by a disabled
	 * `<fieldset>` around it, as a form does while it saves. Read when a
	 * press starts and when a move commits.
	 */
	function isDisabled() {
		return !! ( disabled || triggerRef.current?.matches( ':disabled' ) );
	}

	/**
	 * The position of the row in its list, and the number of rows, as they
	 * are rendered now.
	 */
	function positionOf() {
		const list = sortable?.listRef.current;
		const item = context?.itemRef.current;
		const items = list ? Array.from( list.children ) : [];

		return {
			index: item ? items.indexOf( item ) : -1,
			count: items.length,
		};
	}

	function reorder( from: number, to: number, count: number ) {
		// Read when the move commits: a handle can become disabled while
		// it is dragged or while its menu is open.
		if ( ! sortable || isDisabled() || from === -1 || from === to ) {
			return;
		}

		sortable.onReorder( { fromIndex: from, toIndex: to } );
		speak(
			sprintf(
				/* translators: 1: The new position of a row in a list. 2: The number of rows in the list. */
				__( 'Moved to position %1$d of %2$d.' ),
				to + 1,
				count
			)
		);
	}

	// A move from the menu slides the rows into their new places, as a
	// drop does. The moved row floats above the rows it passes, so that
	// their text does not overlap.
	function moveRow( move: Move ) {
		const list = sortable?.listRef.current;
		const item = context?.itemRef.current;
		// The rows may have changed since the menu opened.
		const { index: from, count } = positionOf();
		const to = targetOf( move, from, count );

		if ( ! list || ! item || ! isMove( from, to, count ) ) {
			return;
		}

		const play = prepareReorderAnimation( list );
		reorder( from, to, count );
		const setDown = liftItem( item );
		play().then( () => {
			setDown();
			// The menu returns focus to the handle without scrolling, and
			// the row may have landed out of view.
			const focused = item.ownerDocument.activeElement;
			if ( focused && item.contains( focused ) ) {
				focused.scrollIntoView?.( { block: 'nearest' } );
			}
		} );
	}

	const drag = useReorderDrag( {
		listRef: sortable?.listRef,
		itemRef: context?.itemRef ?? { current: null },
		onDrop: reorder,
	} );

	// A handle that becomes disabled ends its drag, and closes its menu.
	useEffect( () => {
		if ( disabled ) {
			drag.cancel();
			setOpen( false );
		}
	}, [ disabled, drag ] );

	function handleOpenChange( nextOpen: boolean ) {
		if ( nextOpen ) {
			setPosition( positionOf() );
		}

		setOpen( nextOpen );
	}

	const moves: { move: Move; label: string }[] = [
		{ move: 'up', label: __( 'Move up' ) },
		{ move: 'down', label: __( 'Move down' ) },
		{ move: 'top', label: __( 'Move to top' ) },
		{ move: 'bottom', label: __( 'Move to bottom' ) },
	];

	return (
		<Menu.Root open={ open } onOpenChange={ handleOpenChange }>
			<Menu.Trigger
				ref={ mergedRef }
				disabled={ disabled }
				{ ...mergeProps< 'button' >( props, {
					...drag.props,
					// A press on the handle of an open menu closes the menu,
					// and does not drag the row under it.
					onPointerDown: ( event ) => {
						if ( ! open && ! isDisabled() ) {
							drag.props.onPointerDown( event );
						}
					},
					// The menu opens on the click instead, once it is clear
					// that the press is not a drag. Preventing the menu's
					// own handler would also skip the consumer's, so the
					// consumer's runs first.
					onMouseDown: ( event ) => {
						onMouseDown?.( event );
						event.preventBaseUIHandler();
					},
					onClick: ( event ) => {
						if (
							isDisabled() ||
							drag.shouldIgnoreClick( event.detail )
						) {
							event.preventBaseUIHandler();
							return;
						}

						handleOpenChange( ! open );
					},
				} ) }
				className={ clsx( styles.handle, className ) }
				render={
					<IconButton
						label={ label }
						icon={ dragHandle }
						variant="minimal"
						tone="neutral"
						size={
							sortable?.density === 'compact'
								? 'small'
								: 'compact'
						}
					/>
				}
			/>
			<Menu.Popup
				// The rows slide as soon as a move commits, while the menu
				// closes. A menu that followed its sliding handle would
				// resize in a loop. While the menu is open, its backdrop
				// stops drags and the scrolling of panels, so only a change
				// to the rows by the app moves the handle away from it.
				positioner={ <Menu.Positioner disableAnchorTracking /> }
			>
				{ moves.map( ( { move, label: moveLabel } ) => (
					<Menu.Item
						key={ move }
						disabled={
							! isMove(
								position.index,
								targetOf(
									move,
									position.index,
									position.count
								),
								position.count
							)
						}
						onClick={ () => moveRow( move ) }
					>
						<Menu.ItemLabel>{ moveLabel }</Menu.ItemLabel>
					</Menu.Item>
				) ) }
			</Menu.Popup>
		</Menu.Root>
	);
} );

ReorderHandle.displayName = 'Item.ReorderHandle';
