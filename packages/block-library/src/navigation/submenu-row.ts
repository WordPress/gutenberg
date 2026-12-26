/**
 * Fits the row of a submenu item of the Row submenu display into the list the
 * item sits in, and keeps it fitted while the list or the row resizes.
 *
 * A row starts under its parent item and is at most as wide as the list. When
 * it doesn't fit between the item's start and the list's end, e.g. under the
 * last item of a menu that is only as wide as its items, it starts further
 * back, so that it ends at the list's end instead of stacking its items.
 *
 * The room is measured while the row is closed too, so that the row has it
 * from the first frame it shows. Without it, the row would widen its item and
 * move the items after it for a frame. A resize observer calls back before the
 * browser paints, so the row moves back before it shows too.
 *
 * @param item The submenu item, a `.has-child` element.
 *
 * @return A function that stops keeping the row fitted.
 */
export function observeSubmenuRow( item: HTMLElement ): () => void {
	// A Page List in a menu list is on the same level as the menu list's own
	// items, so its rows have the room of the menu list.
	const parentList = item.parentElement;
	const list = parentList?.matches(
		':is(.wp-block-navigation__container, .wp-block-navigation__submenu-container) > .wp-block-page-list'
	)
		? parentList.parentElement
		: parentList;
	const row = Array.from( item.children ).find( ( child ) =>
		child.classList.contains( 'wp-block-navigation__submenu-container' )
	);
	if ( ! list || ! row ) {
		return () => {};
	}
	const view = item.ownerDocument.defaultView!;
	let space = '';
	let shift = '';
	const setProperty = ( name: string, value: string, last: string ) => {
		if ( value !== last ) {
			item.style.setProperty( name, value );
		}
		return value;
	};
	const fit = () => {
		const isRtl = view.getComputedStyle( list ).direction === 'rtl';
		const itemBox = item.getBoundingClientRect();
		const listBox = list.getBoundingClientRect();
		const spaceToEnd = isRtl
			? itemBox.right - listBox.left
			: listBox.right - itemBox.left;
		space = setProperty(
			'--navigation-submenu-row-space',
			`${ Math.floor( listBox.width ) }px`,
			space
		);
		// Only an open row is laid out as a row, so only its width counts.
		const rowWidth =
			view.getComputedStyle( row ).flexDirection === 'row'
				? row.getBoundingClientRect().width
				: 0;
		shift = setProperty(
			'--navigation-submenu-row-shift',
			`${ Math.max( 0, Math.ceil( rowWidth - spaceToEnd ) ) }px`,
			shift
		);
	};
	fit();
	// The item moves when the list or the items before it resize, e.g. once a
	// web font loads, and the row resizes when it opens.
	const observer = new view.ResizeObserver( fit );
	observer.observe( list );
	observer.observe( row );
	for ( const child of list.children ) {
		observer.observe( child );
	}
	return () => observer.disconnect();
}
