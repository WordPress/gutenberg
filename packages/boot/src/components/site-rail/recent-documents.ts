import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import type { DocumentReference } from '../../store/types';

/**
 * How many documents the rail shows.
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
	/**
	 * Whether it has changes that aren't saved.
	 */
	isUnsaved: boolean;
}

/**
 * A record as the REST API returns it. It comes from the server, and for
 * templates from the theme's files, so no field is taken for granted.
 */
export interface DocumentRecord {
	id?: string | number;
	title?: { rendered?: string; raw?: string } | string;
	modified?: string;
	wp_id?: number;
}

/**
 * Returns what a document is listed under.
 *
 * @param document          The document.
 * @param document.postType Its post type.
 * @param document.id       Its id.
 * @return The key.
 */
export function getDocumentKey( { postType, id }: DocumentReference ) {
	return `${ postType }:${ id }`;
}

/**
 * Returns a document's title, as text.
 *
 * @param record The document's record.
 * @return The title, or a stand-in when it has none.
 */
export function titleOf( record: DocumentRecord ) {
	const title = record.title;
	const text =
		typeof title === 'string' ? title : title?.rendered || title?.raw;
	return (
		decodeEntities( typeof text === 'string' ? text : '' ) ||
		__( '(no title)' )
	);
}

/**
 * Picks the documents the site edited most recently, to start the rail's
 * list from.
 *
 * @param records The records read for each post type, or anything else while
 *                they load.
 * @return The documents, the most recently modified first.
 */
export function listRecentlyModified(
	records: Record< string, unknown >
): DocumentReference[] {
	const recent: { modified: string; document: DocumentReference }[] = [];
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
			recent.push( { modified, document: { postType, id } } );
		} );
	} );

	return (
		recent
			// Dates are ISO 8601 in the site's time zone, so they sort as
			// text.
			.sort( ( a, b ) => b.modified.localeCompare( a.modified ) )
			.slice( 0, MAX_DOCUMENTS )
			.map( ( { document } ) => document )
	);
}

/**
 * Turns the history of edited documents into what the rail lists, in the
 * history's order. A document whose record or link is missing, one that was
 * deleted for example, is left out.
 *
 * @param args            Arguments.
 * @param args.history    The edited documents, in the order they are kept.
 * @param args.getRecord  Returns a document's record, if it is known.
 * @param args.currentKey The key of the open document, if there is one.
 * @param args.getLink    Returns the path a document is edited at, if it has
 *                        one.
 * @param args.unsaved    The keys of the documents with changes that aren't
 *                        saved.
 * @return The documents to list.
 */
export function listRecentDocuments( {
	history,
	getRecord,
	currentKey,
	getLink,
	unsaved = [],
}: {
	history: DocumentReference[];
	getRecord: ( document: DocumentReference ) => unknown;
	currentKey?: string;
	getLink: ( postType: string, id: string | number ) => string | undefined;
	unsaved?: string[];
} ): RecentDocument[] {
	const documents: RecentDocument[] = [];
	for ( const document of history ) {
		if ( documents.length === MAX_DOCUMENTS ) {
			break;
		}
		const record = getRecord( document );
		const to = getLink( document.postType, document.id );
		if ( ! record || typeof record !== 'object' || ! to ) {
			continue;
		}
		const key = getDocumentKey( document );
		documents.push( {
			key,
			postType: document.postType,
			title: titleOf( record as DocumentRecord ),
			to,
			isCurrent: key === currentKey,
			isUnsaved: unsaved.includes( key ),
		} );
	}
	return documents;
}
