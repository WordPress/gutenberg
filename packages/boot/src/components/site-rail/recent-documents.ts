import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';

/**
 * How many documents the rail shows, the open one included.
 */
export const MAX_DOCUMENTS = 5;

/**
 * Templates and template parts are only listed once they have been edited on
 * the site, which is when they are saved as a post.
 */
const TEMPLATE_POST_TYPES = [ 'wp_template', 'wp_template_part' ];

export interface RecentDocument {
	key: string;
	postType: string;
	title: string;
	/**
	 * The path the document is edited at.
	 */
	to: string;
	isCurrent: boolean;
}

/**
 * A record as the REST API returns it. It comes from the server, and for
 * templates from the theme's files, so no field is taken for granted.
 */
interface DocumentRecord {
	id?: string | number;
	title?: { rendered?: string; raw?: string } | string;
	modified?: string;
	wp_id?: number;
}

interface CurrentDocument {
	postType: string;
	id: string | number;
	record: unknown;
}

function titleOf( record: DocumentRecord ) {
	const title = record.title;
	const text =
		typeof title === 'string' ? title : title?.rendered || title?.raw;
	return (
		decodeEntities( typeof text === 'string' ? text : '' ) ||
		__( '(no title)' )
	);
}

/**
 * Orders the documents the rail lists: the open one, then the most recently
 * modified of the rest.
 *
 * @param args         Arguments.
 * @param args.records The records read for each post type, or anything else
 *                     while they load.
 * @param args.current The open document, if there is one.
 * @param args.getLink Returns the path a document is edited at, if it has one.
 * @return The documents, the open one first.
 */
export function listRecentDocuments( {
	records,
	current,
	getLink,
}: {
	records: Record< string, unknown >;
	current?: CurrentDocument;
	getLink: ( postType: string, id: string | number ) => string | undefined;
} ): RecentDocument[] {
	const currentKey = current
		? `${ current.postType }:${ current.id }`
		: undefined;

	const toDocument = (
		postType: string,
		record: DocumentRecord,
		id: string | number
	): RecentDocument | undefined => {
		const to = getLink( postType, id );
		if ( ! to ) {
			return undefined;
		}
		const key = `${ postType }:${ id }`;
		return {
			key,
			postType,
			title: titleOf( record ),
			to,
			isCurrent: key === currentKey,
		};
	};

	const recent: { modified: string; document: RecentDocument }[] = [];
	Object.entries( records ).forEach( ( [ postType, list ] ) => {
		if ( ! Array.isArray( list ) ) {
			return;
		}
		list.forEach( ( record: DocumentRecord | undefined ) => {
			const id = record?.id;
			const modified = record?.modified;
			if (
				! record ||
				( typeof id !== 'string' && typeof id !== 'number' ) ||
				typeof modified !== 'string' ||
				! modified ||
				// A template that only exists as a theme file has never
				// been edited on this site.
				( TEMPLATE_POST_TYPES.includes( postType ) && ! record.wp_id )
			) {
				return;
			}
			const document = toDocument( postType, record, id );
			if ( document && ! document.isCurrent ) {
				recent.push( { modified, document } );
			}
		} );
	} );

	// The open document is listed once its record has loaded, so it never
	// shows without its title.
	const currentDocument =
		current && current.record && typeof current.record === 'object'
			? toDocument(
					current.postType,
					current.record as DocumentRecord,
					current.id
				)
			: undefined;

	return [
		...( currentDocument ? [ currentDocument ] : [] ),
		...recent
			// Dates are ISO 8601 in the site's time zone, so they sort as
			// text.
			.sort( ( a, b ) => b.modified.localeCompare( a.modified ) )
			.slice( 0, MAX_DOCUMENTS - ( currentDocument ? 1 : 0 ) )
			.map( ( { document } ) => document ),
	];
}
