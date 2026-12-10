export interface AdminMenuLink {
	label: string;
	url: string;
}

export interface AdminMenuItem extends AdminMenuLink {
	type: 'item';
}

export type AdminMenuEntry = { type: 'separator' } | AdminMenuItem;

const isLink = ( value: any ): value is AdminMenuLink =>
	!! value &&
	typeof value.label === 'string' &&
	value.label !== '' &&
	typeof value.url === 'string' &&
	value.url !== '';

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
		if ( entry?.type !== 'item' || ! isLink( entry ) ) {
			return [];
		}
		return [ { type: 'item', label: entry.label, url: entry.url } ];
	} );
}

/**
 * The admin bar's lists of links about WordPress, under its logo: the ones
 * inside wp-admin, then the ones on WordPress.org.
 */
const WORDPRESS_LINK_LISTS = [
	'wp-admin-bar-wp-logo-default',
	'wp-admin-bar-wp-logo-external',
];

/**
 * Reads the links about WordPress that the admin bar prints under its logo,
 * so the menu offers the same ones, already translated.
 *
 * @return The links, one list per group, without the empty ones.
 */
export function readWordPressLinks(): AdminMenuLink[][] {
	return WORDPRESS_LINK_LISTS.map( ( id ) =>
		Array.from(
			document.querySelectorAll< HTMLAnchorElement >( `#${ id } a[href]` )
		)
			.map( ( link ) => ( {
				label: link.textContent?.trim() ?? '',
				url: link.href,
			} ) )
			.filter( isLink )
	).filter( ( links ) => links.length > 0 );
}
