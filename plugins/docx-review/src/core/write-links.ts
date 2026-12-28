/** Which addresses a link in the Word file may have. */
import { escapeAttribute, parseAttributes } from './html.ts';

const LINK = /<a\b(?:"[^"]*"|'[^']*'|[^"'>])*>/gi;
const WEB = /^(?:https?|ftp):/i;

const hrefOf = ( tag: string ) =>
	parseAttributes( tag.slice( 2, -1 ) ).find(
		( [ name ] ) => name === 'href'
	)?.[ 1 ];

/**
 * A link as Word may open it, or undefined if it should not.
 *
 * @param href
 * @param postUrl Address of the post, for links within the site.
 */
export function linkAddress(
	href: string,
	postUrl?: string
): string | undefined {
	const address = href
		// Browsers skip these, so they can hide what a link opens.

		.replace( /[\u0000-\u001f]/g, '' )
		.trim();
	if ( /^(?:#|(?:mailto|tel):)./i.test( address ) ) {
		return address;
	}
	try {
		if ( WEB.test( address ) ) {
			const { href: full } = new URL( address );
			return /^[a-z]+:\/\/[^/\\]/i.test( address ) ? address : full;
		}
		// Network paths are not addresses on the site.
		if ( /^[a-z][a-z\d+.-]*:|^\/?\\/i.test( address ) || ! postUrl ) {
			return undefined;
		}
		const { href: full } = new URL( address, postUrl );
		return WEB.test( full ) ? full : undefined;
	} catch {
		return undefined;
	}
}

export class LinkRules {
	/** Links the file has already. */
	private known = new Set< string >();
	private postUrl?: string;
	/** Links that were taken away, and how often. */
	refused = new Map< string, number >();

	constructor( imported: string[], postUrl?: string ) {
		this.postUrl = postUrl;
		for ( const html of imported ) {
			for ( const [ tag ] of html.matchAll( LINK ) ) {
				const href = hrefOf( tag );
				if ( href ) {
					this.known.add( href );
				}
			}
		}
	}

	address( href: string ): string | undefined {
		return this.known.has( href )
			? href
			: linkAddress( href, this.postUrl );
	}

	refuse( href: string ) {
		this.refused.set( href, ( this.refused.get( href ) ?? 0 ) + 1 );
	}

	/**
	 * The content with only links Word may open.
	 * @param html
	 */
	apply( html: string ): string {
		return html.replace( LINK, ( tag ) => {
			const href = hrefOf( tag );
			const address = href && this.address( href );
			if ( ! href || address === href ) {
				return tag;
			}
			if ( ! address ) {
				this.refuse( href );
			}
			const attrs = parseAttributes( tag.slice( 2, -1 ) ).filter(
				( [ name ] ) => name !== 'href'
			);
			if ( address ) {
				attrs.unshift( [ 'href', address ] );
			}
			return `<a${ attrs
				.map(
					( [ name, value ] ) =>
						` ${ name }="${ escapeAttribute( value ) }"`
				)
				.join( '' ) }>`;
		} );
	}
}
