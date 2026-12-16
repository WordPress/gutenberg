/**
 * How tall a row of the grid is. A document spans as many as it is tall, so
 * each column packs its own, whatever the one beside it holds.
 *
 * Kept well above a pixel: browsers only keep so many rows in a grid.
 */
const ROW_HEIGHT = 4;

/**
 * Places a document's card in its column, and has it take the rows it is
 * tall, however tall its preview turns out to be once it is drawn.
 *
 * DataViews lays its grid out in rows. Here the rows are taken out of the
 * layout, and the cards are placed in the grid itself, which is as tall as a
 * row of its own per few pixels.
 *
 * @param preview The element the document is previewed in, inside its card.
 * @param column  The column the card goes in, counted from one.
 * @return A function that leaves the card as it was.
 */
export function placeInColumn( preview: HTMLElement, column: number ) {
	const card = preview.closest< HTMLElement >( '.dataviews-view-grid__card' );
	const grid = card?.closest< HTMLElement >( '.dataviews-view-grid' );
	const view = preview.ownerDocument.defaultView;
	if ( ! card || ! grid || ! view ) {
		return () => {};
	}
	card.style.gridColumnStart = String( column );
	// The rows have no gap between them, so that a span is a height. Cards
	// keep the distance below them that the columns keep between them.
	const gap = parseFloat( view.getComputedStyle( grid ).columnGap ) || 0;
	const span = () => {
		card.style.gridRowEnd = `span ${ Math.ceil(
			( card.offsetHeight + gap ) / ROW_HEIGHT
		) }`;
	};
	span();
	const observer = new view.ResizeObserver( span );
	observer.observe( card );
	return () => {
		observer.disconnect();
		card.style.removeProperty( 'grid-column-start' );
		card.style.removeProperty( 'grid-row-end' );
	};
}

/**
 * Tells when an element has taken some height, which is when a preview has
 * been drawn in it.
 *
 * @param element  The element.
 * @param callback Called once, when it has.
 * @return A function that stops waiting.
 */
export function whenItHasHeight( element: HTMLElement, callback: () => void ) {
	const view = element.ownerDocument.defaultView;
	if ( ! view ) {
		return () => {};
	}
	const observer = new view.ResizeObserver( () => {
		if ( element.offsetHeight > 0 ) {
			observer.disconnect();
			callback();
		}
	} );
	observer.observe( element );
	return () => observer.disconnect();
}
