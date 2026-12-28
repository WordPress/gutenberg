/**
 * Adds an item to one of the lists of a map. Copying the list each time is slow
 * when it is long.
 * @param map
 * @param key
 * @param item
 */
export function addTo< K, T >( map: Map< K, T[] >, key: K, item: T ) {
	const list = map.get( key );
	if ( list ) {
		list.push( item );
	} else {
		map.set( key, [ item ] );
	}
}
