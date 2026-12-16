/**
 * A place in the browser's history that was visited since the page loaded.
 */
export interface HistoryEntry {
	/**
	 * The path of the document that was open.
	 */
	path: string;
	/**
	 * Whether the document was previewed there, and not only edited.
	 */
	isPreviewed: boolean;
}

/**
 * The places that were visited, by their index in the browser's history.
 */
export type HistoryEntries = Record< number, HistoryEntry >;

/**
 * Records the document that is open at a place in the history. A document
 * that was previewed there stays so once it is edited.
 *
 * @param entries     The places visited so far.
 * @param index       The place's index.
 * @param path        The path of the document that is open.
 * @param isPreviewed Whether the document is being previewed.
 * @return The places, the same when nothing changed.
 */
export function recordEntry(
	entries: HistoryEntries,
	index: number,
	path: string,
	isPreviewed: boolean
): HistoryEntries {
	const entry = entries[ index ];
	const isSamePath = entry?.path === path;
	if ( isSamePath && ( entry.isPreviewed || ! isPreviewed ) ) {
		return entries;
	}
	return { ...entries, [ index ]: { path, isPreviewed } };
}

/**
 * Forgets the places that going somewhere new leaves behind, as the browser
 * does: the ones that were ahead.
 *
 * @param entries The places visited so far.
 * @param index   The index of the new place.
 * @return The places before it.
 */
export function dropEntriesFrom(
	entries: HistoryEntries,
	index: number
): HistoryEntries {
	return Object.fromEntries(
		Object.entries( entries ).filter( ( [ key ] ) => Number( key ) < index )
	);
}

/**
 * Finds the nearest place, back or ahead, where another document was
 * previewed.
 *
 * @param entries   The places visited so far.
 * @param index     The index of the current place.
 * @param direction Which way to look: -1 for back, 1 for ahead.
 * @param getKey    Returns what identifies the document at a path, for paths
 *                  that open the same one.
 * @return How many places away it is, negative for back, or `undefined` when
 *         there is none.
 */
export function findPreview(
	entries: HistoryEntries,
	index: number,
	direction: -1 | 1,
	getKey: ( path: string ) => string = ( path ) => path
): number | undefined {
	const current = entries[ index ];
	if ( ! current ) {
		return undefined;
	}
	const currentKey = getKey( current.path );
	const offsets = Object.entries( entries )
		.filter(
			( [ key, { path, isPreviewed } ] ) =>
				( Number( key ) - index ) * direction > 0 &&
				isPreviewed &&
				getKey( path ) !== currentKey
		)
		.map( ( [ key ] ) => Number( key ) - index )
		.sort( ( a, b ) => Math.abs( a ) - Math.abs( b ) );
	return offsets[ 0 ];
}
