/*
 * Adds items to the end of a list. `list.push( ...items )` passes each item as
 * an argument and fails on long documents, when they no longer fit on the
 * stack.
 */
export function appendAll< T >( list: T[], items: Iterable< T > ) {
	for ( const item of items ) {
		list.push( item );
	}
}
