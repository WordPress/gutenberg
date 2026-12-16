import { useDispatch, useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as editorStore } from '@wordpress/editor';
import { useEffect, useMemo } from '@wordpress/element';
import { store as bootStore } from '../../store';
import type { DocumentHistory } from '../../store/types';
import { unlock } from '../../lock-unlock';
import {
	MAX_DOCUMENTS,
	getDocumentKey,
	listRecentDocuments,
	listRecentlyModified,
} from './recent-documents';
import type { RecentDocument } from './recent-documents';

/**
 * Post types whose endpoint can return the most recently modified first.
 */
const SORTABLE_QUERY = {
	orderby: 'modified',
	order: 'desc',
	per_page: MAX_DOCUMENTS,
	status: [ 'publish', 'future', 'draft', 'pending', 'private' ],
	_fields: 'id,type,title,modified',
};

/**
 * Templates and template parts can't be sorted or limited by their endpoint,
 * so they are read whole, as the rail's own views read them, and sorted
 * afterwards.
 */
const TEMPLATE_QUERY = { per_page: -1 };

const QUERIES: [ string, Record< string, unknown > ][] = [
	[ 'page', SORTABLE_QUERY ],
	[ 'post', SORTABLE_QUERY ],
	[ 'wp_block', SORTABLE_QUERY ],
	[ 'wp_navigation', SORTABLE_QUERY ],
	[ 'wp_template', TEMPLATE_QUERY ],
	[ 'wp_template_part', TEMPLATE_QUERY ],
];

/**
 * The most recently modified pages, posts, patterns, menus, templates and
 * template parts on the site, whoever edited them, and whether all of them
 * have been read.
 */
function useSiteDocuments() {
	// Each value is one the stores hand back unchanged until its data
	// changes, so what is built from them is only rebuilt when it has to be.
	const { page, post, block, menu, template, templatePart, isResolved } =
		useSelect( ( select ) => {
			const { getEntityRecords, hasFinishedResolution } =
				select( coreStore );
			const [ pages, posts, blocks, menus, templates, templateParts ] =
				QUERIES.map(
					( [ type, query ] ) =>
						getEntityRecords( 'postType', type, query ) as unknown
				);
			return {
				page: pages,
				post: posts,
				block: blocks,
				menu: menus,
				template: templates,
				templatePart: templateParts,
				isResolved: QUERIES.every( ( [ type, query ] ) =>
					hasFinishedResolution( 'getEntityRecords', [
						'postType',
						type,
						query,
					] )
				),
			};
		}, [] );

	const records = useMemo(
		(): Record< string, unknown > => ( {
			page,
			post,
			wp_block: block,
			wp_navigation: menu,
			wp_template: template,
			wp_template_part: templatePart,
		} ),
		[ page, post, block, menu, template, templatePart ]
	);
	return { records, isResolved };
}

function useDocumentHistory() {
	return useSelect(
		( select ) =>
			unlock(
				select( bootStore )
			).getDocumentHistory() as DocumentHistory,
		[]
	);
}

/**
 * Keeps the history of edited documents that the rail lists: it starts from
 * the documents the site edited most recently, read once, and the document
 * that is open joins it, first, when it is edited.
 *
 * A document that is only opened isn't listed, and one that is listed never
 * moves, so the list holds still while it is used.
 *
 * Nothing is saved: the history lasts for the visit.
 */
export function DocumentHistoryTracker() {
	const { records, isResolved } = useSiteDocuments();
	const { isSeeded } = useDocumentHistory();
	const { recordEditedDocument, seedDocumentHistory } = unlock(
		useDispatch( bootStore )
	);

	useEffect( () => {
		if ( isResolved && ! isSeeded ) {
			seedDocumentHistory( listRecentlyModified( records ) );
		}
	}, [ isResolved, isSeeded, records, seedDocumentHistory ] );

	const { postType, postId, isEdited } = useSelect( ( select ) => {
		const { getCurrentPostType, getCurrentPostId, isEditedPostDirty } =
			select( editorStore );
		return {
			postType: getCurrentPostType(),
			postId: getCurrentPostId(),
			isEdited: isEditedPostDirty(),
		};
	}, [] );

	useEffect( () => {
		if ( postType && postId && isEdited ) {
			recordEditedDocument( { postType, id: postId } );
		}
	}, [ postType, postId, isEdited, recordEditedDocument ] );

	return null;
}

/**
 * The documents the rail offers to go back to editing: the ones edited on
 * this visit, the latest to join first, then the ones the site edited most
 * recently before it.
 *
 * @return The documents, in the order the history keeps them.
 */
export function useRecentDocuments(): RecentDocument[] {
	const { records } = useSiteDocuments();
	const { documents: history } = useDocumentHistory();

	// The site's documents were read with their titles.
	const siteRecords = useMemo( () => {
		const map = new Map< string, unknown >();
		Object.entries( records ).forEach( ( [ postType, list ] ) => {
			if ( ! Array.isArray( list ) ) {
				return;
			}
			list.forEach( ( record ) => {
				const id = record?.id;
				if ( typeof id === 'string' || typeof id === 'number' ) {
					map.set( getDocumentKey( { postType, id } ), record );
				}
			} );
		} );
		return map;
	}, [ records ] );

	// The rest were opened in the editor, which has their records.
	const editorRecords = useSelect(
		( select ) =>
			history.map( ( document ) =>
				siteRecords.has( getDocumentKey( document ) )
					? undefined
					: ( select( coreStore ).getEditedEntityRecord(
							'postType',
							document.postType,
							document.id
						) as unknown )
			),
		[ history, siteRecords ]
	);

	const currentKey = useSelect( ( select ) => {
		const { getCurrentPostType, getCurrentPostId } = select( editorStore );
		const postType = getCurrentPostType();
		const id = getCurrentPostId();
		return postType && id ? getDocumentKey( { postType, id } ) : undefined;
	}, [] );

	// The selector returns the same list until a record changes.
	const dirtyRecords = useSelect(
		( select ) =>
			select( coreStore ).__experimentalGetDirtyEntityRecords() as {
				kind: string;
				name: string;
				key?: string | number;
			}[],
		[]
	);

	// Links are registered once, before the page renders.
	const { getEntityLink } = useSelect( bootStore );

	return useMemo(
		() =>
			listRecentDocuments( {
				history,
				getRecord: ( document ) =>
					siteRecords.get( getDocumentKey( document ) ) ??
					editorRecords[ history.indexOf( document ) ],
				currentKey,
				getLink: getEntityLink,
				unsaved: dirtyRecords
					.filter( ( { kind, key } ) => kind === 'postType' && key )
					.map( ( { name, key } ) =>
						getDocumentKey( {
							postType: name,
							id: key as string | number,
						} )
					),
			} ),
		[
			history,
			siteRecords,
			editorRecords,
			currentKey,
			dirtyRecords,
			getEntityLink,
		]
	);
}
