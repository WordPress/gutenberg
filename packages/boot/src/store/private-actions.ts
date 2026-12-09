/**
 * Shows or hides the rail. Hiding it also closes the view it had open.
 *
 * @param isOpen Whether the rail is shown.
 */
export function setIsRailOpen( isOpen: boolean ) {
	return {
		type: 'SET_IS_RAIL_OPEN' as const,
		isOpen,
	};
}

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
