import { mergeProps } from '@base-ui/react';
import clsx from 'clsx';
import { speak } from '@wordpress/a11y';
import { forwardRef, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { dragHandle } from '@wordpress/icons';
import { IconButton } from '../icon-button';
import * as Menu from '../menu';
import { prepareReorderAnimation } from './animate-reorder';
import styles from './style.module.css';
import { useRowContext } from './context';
import type { ReorderHandleProps } from './types';
import { useReorderDrag } from './use-reorder-drag';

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
>( function ItemReorderHandle( { className, label, ...props }, ref ) {
	const context = useRowContext( 'ReorderHandle' );
	const sortable = context?.sortable ?? null;

	if ( ! sortable && process.env.NODE_ENV !== 'production' ) {
		throw new Error(
			'Item: <Item.ReorderHandle> must be rendered in a row of an <Item.Group> with `onReorder`.'
		);
	}

	const [ open, setOpen ] = useState( false );
	// Read when the menu opens, from the list as it is rendered.
	const [ position, setPosition ] = useState( { index: -1, count: 0 } );

	function reorder( from: number, to: number, count: number ) {
		if ( ! sortable || from === -1 || from === to ) {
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
	function moveRow( from: number, to: number, count: number ) {
		const list = sortable?.listRef.current;
		const item = context?.itemRef.current;

		if ( ! list || ! item || from === to ) {
			reorder( from, to, count );
			return;
		}

		const play = prepareReorderAnimation( list );
		reorder( from, to, count );
		item.setAttribute( 'data-lifted', '' );
		// The rows slide once the menu has closed, so that the menu does not
		// follow its handle while it fades.
		play( menuClosed() ).then( () =>
			item.removeAttribute( 'data-lifted' )
		);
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

	function handleOpenChange( nextOpen: boolean ) {
		if ( nextOpen ) {
			const list = sortable?.listRef.current;
			const item = context?.itemRef.current;
			const items = list ? Array.from( list.children ) : [];
			setPosition( {
				index: item ? items.indexOf( item ) : -1,
				count: items.length,
			} );
		}

		setOpen( nextOpen );
	}

	const { index, count } = position;
	const moves = [
		{ label: __( 'Move up' ), to: index - 1 },
		{ label: __( 'Move down' ), to: index + 1 },
		{ label: __( 'Move to top' ), to: 0 },
		{ label: __( 'Move to bottom' ), to: count - 1 },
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
				{ ...mergeProps< 'button' >( props, {
					...drag.props,
					// The menu opens on the click instead, once it is clear
					// that the press is not a drag.
					onMouseDown: ( event ) => event.preventBaseUIHandler(),
					onClick: ( event ) => {
						if ( drag.consumeDrag() ) {
							event.preventBaseUIHandler();
							return;
						}

						handleOpenChange( true );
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
				{ moves.map( ( move ) => (
					<Menu.Item
						key={ move.label }
						disabled={
							index === -1 ||
							move.to === index ||
							move.to < 0 ||
							move.to >= count
						}
						onClick={ () => moveRow( index, move.to, count ) }
					>
						<Menu.ItemLabel>{ move.label }</Menu.ItemLabel>
					</Menu.Item>
				) ) }
			</Menu.Popup>
		</Menu.Root>
	);
} );

ReorderHandle.displayName = 'Item.ReorderHandle';
