export interface AdminMenuLink {
	label: string;
	url: string;
}

export interface AdminMenuSection extends AdminMenuLink {
	/**
	 * The icon, as it was registered: the name of a Dashicon, an SVG as a
	 * data URL, or the URL of an image.
	 */
	icon?: string;
	/**
	 * The section's screens. The first one is where the section's own link
	 * leads.
	 */
	children: AdminMenuLink[];
}

const isLink = ( value: any ): value is AdminMenuLink =>
	!! value &&
	typeof value.label === 'string' &&
	value.label !== '' &&
	typeof value.url === 'string' &&
	value.url !== '';

/**
 * Reads the sections of wp-admin's menu, which the page prints as JSON when
 * it has one. The menu's separators are left out.
 *
 * The data comes from the server, so anything that isn't the expected shape
 * is left out rather than trusted.
 *
 * @return The sections, or an empty list when the page has none.
 */
export function readAdminMenu(): AdminMenuSection[] {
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
	return data
		.filter( ( entry ) => entry?.type === 'item' && isLink( entry ) )
		.map( ( { label, url, icon, children } ) => ( {
			label,
			url,
			icon: typeof icon === 'string' ? icon : undefined,
			children: Array.isArray( children )
				? children.filter( isLink ).map( ( child ) => ( {
						label: child.label,
						url: child.url,
					} ) )
				: [],
		} ) );
}

/**
 * Whether a URL leads to a screen of wp-admin, where the site editor is too.
 *
 * @param url The URL, which may be relative to the current screen.
 * @return Whether it does.
 */
export function isAdminUrl( url: string ) {
	try {
		// Every screen is a file in wp-admin, or in a folder of it.
		const [ adminUrl ] =
			/^.*?\/wp-admin\//.exec( window.location.href.split( '?' )[ 0 ] ) ??
			[];
		return (
			!! adminUrl &&
			new URL( url, window.location.href ).href.startsWith( adminUrl )
		);
	} catch {
		return false;
	}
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
