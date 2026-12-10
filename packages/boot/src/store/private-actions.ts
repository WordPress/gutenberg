/**
 * Opens one of the rail's views in the panel beside it.
 *
 * @param id The view to open, or `null` to close the open one.
 */
export function setOpenView( id: string | null ) {
	return {
		type: 'SET_OPEN_VIEW' as const,
		id,
	};
}
