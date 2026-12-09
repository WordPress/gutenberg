import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as editorStore } from '@wordpress/editor';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { store as bootStore } from '../../store';

/**
 * How many documents the rail shows, the open one included.
 */
const MAX_DOCUMENTS = 5;

/**
 * Post types whose endpoint can return the most recently modified first.
 */
const SORTABLE_POST_TYPES = [ 'page', 'post', 'wp_block', 'wp_navigation' ];

const SORTABLE_QUERY = {
	orderby: 'modified',
	order: 'desc',
	per_page: MAX_DOCUMENTS,
	status: [ 'publish', 'future', 'draft', 'pending', 'private' ],
	_fields: 'id,type,title,modified',
};

/**
 * Templates and template parts can't be sorted or limited by their endpoint,
 * so they are read whole, as the rail's own views read them, and sorted here.
 */
const TEMPLATE_POST_TYPES = [ 'wp_template', 'wp_template_part' ];

const TEMPLATE_QUERY = { per_page: -1 };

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

function titleOf( record: DocumentRecord | undefined ) {
	const title = record?.title;
	const text =
		typeof title === 'string' ? title : title?.rendered || title?.raw;
	return (
		decodeEntities( typeof text === 'string' ? text : '' ) ||
		__( '(no title)' )
	);
}

/**
 * The documents the rail offers to jump back into: the one that is open,
 * then the most recently modified pages, posts, patterns, menus, templates
 * and template parts on the site, whoever edited them.
 *
 * Nothing is recorded to build the list. It reads the modified date every
 * document already has.
 *
 * @return The documents, the open one first.
 */
export function useRecentDocuments(): RecentDocument[] {
	return useSelect( ( select ) => {
		const { getEntityRecords, getEditedEntityRecord } = select( coreStore );
		const { getCurrentPostType, getCurrentPostId } = select( editorStore );
		const { getEntityLink } = select( bootStore );

		const currentPostType = getCurrentPostType();
		const currentPostId = getCurrentPostId();
		const currentKey =
			currentPostType && currentPostId
				? `${ currentPostType }:${ currentPostId }`
				: undefined;

		const toDocument = (
			postType: string,
			record: DocumentRecord | undefined,
			id: string | number
		): RecentDocument | undefined => {
			const to = getEntityLink( postType, id );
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
		const collect = ( postType: string, records: unknown ) => {
			if ( ! Array.isArray( records ) ) {
				return;
			}
			records.forEach( ( record: DocumentRecord | undefined ) => {
				const id = record?.id;
				const modified = record?.modified;
				if (
					( typeof id !== 'string' && typeof id !== 'number' ) ||
					typeof modified !== 'string' ||
					! modified
				) {
					return;
				}
				const document = toDocument( postType, record, id );
				if ( document && ! document.isCurrent ) {
					recent.push( { modified, document } );
				}
			} );
		};

		SORTABLE_POST_TYPES.forEach( ( postType ) =>
			collect(
				postType,
				getEntityRecords( 'postType', postType, SORTABLE_QUERY )
			)
		);
		TEMPLATE_POST_TYPES.forEach( ( postType ) => {
			const records = getEntityRecords(
				'postType',
				postType,
				TEMPLATE_QUERY
			) as DocumentRecord[] | null;
			// A template that only exists as a theme file has never been
			// edited on this site.
			collect(
				postType,
				records?.filter( ( record ) => !! record?.wp_id )
			);
		} );

		const current =
			currentPostType && currentPostId
				? toDocument(
						currentPostType,
						getEditedEntityRecord(
							'postType',
							currentPostType,
							currentPostId
						) as DocumentRecord | undefined,
						currentPostId
					)
				: undefined;

		return [
			...( current ? [ current ] : [] ),
			...recent
				// Dates are ISO 8601 in the site's time zone, so they sort
				// as text.
				.sort( ( a, b ) => b.modified.localeCompare( a.modified ) )
				.slice( 0, MAX_DOCUMENTS - ( current ? 1 : 0 ) )
				.map( ( { document } ) => document ),
		];
	}, [] );
}
