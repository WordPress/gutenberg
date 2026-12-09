export interface AdminMenuLink {
	label: string;
	url: string;
}

export interface AdminMenuItem extends AdminMenuLink {
	type: 'item';
	/**
	 * The item's icon as wp-admin registers it: a `dashicons-*` class, an
	 * image URL, or an empty string when it has none.
	 */
	icon: string;
	children: AdminMenuLink[];
}

export type AdminMenuEntry = { type: 'separator' } | AdminMenuItem;

const isLink = ( value: any ): value is AdminMenuLink =>
	!! value &&
	typeof value.label === 'string' &&
	value.label !== '' &&
	typeof value.url === 'string';

/**
 * Reads wp-admin's menu, which the page prints as JSON when it has one.
 *
 * The data comes from the server, so anything that isn't the expected shape
 * is left out rather than trusted.
 *
 * @return The menu entries, or an empty list when the page has none.
 */
export function readAdminMenu(): AdminMenuEntry[] {
	const element = document.getElementById( 'wp-admin-menu-data' );
	if ( ! element?.textContent ) {
		return [];
	}
	let data: unknown;
	try {
		data = JSON.parse( element.textContent );
	} catch {
		return [];
	}
	if ( ! Array.isArray( data ) ) {
		return [];
	}
	return data.flatMap( ( entry ): AdminMenuEntry[] => {
		if ( entry?.type === 'separator' ) {
			return [ { type: 'separator' } ];
		}
		const children: unknown = entry?.children;
		const icon: unknown = entry?.icon;
		if ( entry?.type !== 'item' || ! isLink( entry ) ) {
			return [];
		}
		return [
			{
				type: 'item',
				label: entry.label,
				url: entry.url,
				icon: typeof icon === 'string' ? icon : '',
				children: Array.isArray( children )
					? children.filter( isLink )
					: [],
			},
		];
	} );
}
