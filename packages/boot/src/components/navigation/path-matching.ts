import type { MenuItem } from '../../store/types';

/**
 * Splits a menu item path into its pathname and its query args. A menu item
 * path may end in a query string, such as `/styles?preview=stylebook`, to land
 * on a particular state of the page.
 *
 * @param to - Menu item path
 * @return The pathname, and the query args, if there are any
 */
export const splitMenuPath = (
	to: string
): { pathname: string; search?: Record< string, string > } => {
	const queryStart = to.indexOf( '?' );
	if ( queryStart === -1 ) {
		return { pathname: to };
	}

	return {
		pathname: to.slice( 0, queryStart ),
		search: Object.fromEntries(
			new URLSearchParams( to.slice( queryStart + 1 ) )
		),
	};
};

/**
 * Checks if a menu path is a valid parent path of the current path.
 * A valid parent path must be a complete path prefix, not just share segments.
 *
 * @param currentPath - Current page path
 * @param menuPath    - Menu item path to check as potential parent
 * @return True if menuPath is a parent of currentPath
 */
const isValidParentPath = (
	currentPath: string,
	menuPath: string
): boolean => {
	if ( ! menuPath || menuPath === currentPath ) {
		return false;
	}

	// Normalize paths by removing trailing slashes and ensuring leading slash
	const normalizePath = ( path: string ) => {
		const normalized = path.startsWith( '/' ) ? path : '/' + path;
		return normalized.endsWith( '/' ) && normalized.length > 1
			? normalized.slice( 0, -1 )
			: normalized;
	};

	const normalizedCurrent = normalizePath( currentPath );
	const normalizedMenu = normalizePath( menuPath );

	// Menu path must be shorter and current path must start with menu path + '/'
	return (
		normalizedCurrent.startsWith( normalizedMenu ) &&
		( normalizedCurrent[ normalizedMenu.length ] === '/' ||
			normalizedMenu === '/' )
	);
};

/**
 * Finds the menu item that is the closest parent of the current path.
 * Only considers menu items that have a 'to' path defined and are valid parents.
 *
 * @param currentPath - Current page path
 * @param menuItems   - Array of all menu items
 * @return Menu item that is the closest parent, or null if no valid parent found
 */
export const findClosestMenuItem = (
	currentPath: string,
	menuItems: MenuItem[]
): MenuItem | null => {
	// A menu item's query args only set where it lands, so match on the
	// pathname alone.
	const getPathname = ( item: MenuItem ) =>
		item.to ? splitMenuPath( item.to ).pathname : item.to;

	const exactMatch = menuItems.find(
		( item ) => getPathname( item ) === currentPath
	);
	if ( exactMatch ) {
		return exactMatch;
	}

	let bestMatch: MenuItem | null = null;
	let bestPathLength = 0;

	for ( const item of menuItems ) {
		const pathname = getPathname( item );
		if ( ! pathname ) {
			continue;
		}

		// Only consider items that are valid parents of the current path
		if ( isValidParentPath( currentPath, pathname ) ) {
			// Prefer the longest parent path (most specific)
			if ( pathname.length > bestPathLength ) {
				bestMatch = item;
				bestPathLength = pathname.length;
			}
		}
	}

	return bestMatch;
};

/**
 * Finds the drilldown parent of a menu item by traversing up the menu tree.
 *
 * @param id        - The ID of the menu item to find the drilldown parent for
 * @param menuItems - Array of all menu items
 * @return The ID of the drilldown parent, or undefined if none found
 */
export const findDrilldownParent = (
	id: string | undefined,
	menuItems: MenuItem[]
): string | undefined => {
	if ( ! id ) {
		return undefined;
	}

	const currentItem = menuItems.find( ( item ) => item.id === id );
	if ( ! currentItem ) {
		return undefined;
	}

	// If the item has a parent, check if that parent is a drilldown
	if ( currentItem.parent ) {
		const parentItem = menuItems.find(
			( item ) => item.id === currentItem.parent
		);

		if ( parentItem?.parent_type === 'drilldown' ) {
			return parentItem.id;
		}

		if ( parentItem ) {
			return findDrilldownParent( parentItem.id, menuItems );
		}
	}

	return undefined;
};

/**
 * Finds the dropdown parent of a menu item.
 *
 * @param id        - The ID of the menu item to find the dropdown parent for
 * @param menuItems - Array of all menu items
 * @return The ID of the dropdown parent, or undefined if none found
 */
export const findDropdownParent = (
	id: string | undefined,
	menuItems: MenuItem[]
): string | undefined => {
	if ( ! id ) {
		return undefined;
	}

	const currentItem = menuItems.find( ( item ) => item.id === id );
	if ( ! currentItem ) {
		return undefined;
	}

	// If the item has a parent, check if that parent is a dropdown
	if ( currentItem.parent ) {
		const parentItem = menuItems.find(
			( item ) => item.id === currentItem.parent
		);

		if ( parentItem?.parent_type === 'dropdown' ) {
			return parentItem.id;
		}
	}

	return undefined;
};
