import { mergeProps } from '@base-ui/react';
import clsx from 'clsx';
import { speak } from '@wordpress/a11y';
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
	// the row. A move itself reads the position again, when it runs.
	const [ position, setPosition ] = useState( { index: -1, count: 0 } );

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
		if ( ! sortable || disabled || from === -1 || from === to ) {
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
		// The rows slide once the menu has closed, so that the menu does not
		// follow its handle while it fades.
		const closed = menuClosed();
		Promise.all( [ closed, play( closed ) ] ).then( () => {
			setDown();
			// The menu returns focus to the handle without scrolling, and
			// the row may have landed out of view.
			const focused = item.ownerDocument.activeElement;
			if ( focused && item.contains( focused ) ) {
				focused.scrollIntoView?.( { block: 'nearest' } );
			}
		} );
	}

	// Resolved when the menu has finished closing.
	const onMenuClosedRef = useRef< ( () => void ) | null >( null );

	function menuClosed() {
		return new Promise< void >( ( resolve ) => {
			onMenuClosedRef.current = resolve;
			// In case the menu never reports it, the rows do not wait for
			// longer than its exit animation could take.
			setTimeout( resolve, 500 );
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

	// While the menu is open, rows can arrive or leave, and the moves it
	// offers follow the position of the row.
	const listRef = sortable?.listRef;
	useEffect( () => {
		const list = listRef?.current;
		const view = list?.ownerDocument.defaultView;

		if ( ! open || ! list || ! view?.MutationObserver ) {
			return;
		}

		const observer = new view.MutationObserver( () =>
			setPosition( positionOf() )
		);
		observer.observe( list, { childList: true } );
		return () => observer.disconnect();
		// `positionOf` reads the list and the row through refs. The list ref
		// is stable, while the group's context changes on most renders: an
		// observer created again in the commit that adds a row would drop
		// the record of that change.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ open, listRef ] );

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
		<Menu.Root
			open={ open }
			onOpenChange={ handleOpenChange }
			onOpenChangeComplete={ ( isOpen ) => {
				if ( ! isOpen ) {
					onMenuClosedRef.current?.();
					onMenuClosedRef.current = null;
				}
			} }
		>
			<Menu.Trigger
				ref={ ref }
				disabled={ disabled }
				{ ...mergeProps< 'button' >( props, {
					...drag.props,
					// A press on the handle of an open menu closes the menu,
					// and does not drag the row under it.
					onPointerDown: ( event ) => {
						if ( ! open && ! disabled ) {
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
							disabled ||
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
			<Menu.Popup>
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
