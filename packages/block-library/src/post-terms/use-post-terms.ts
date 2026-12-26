import { store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import type { PostTerm, PostTermsContext, TaxonomySummary } from './types';

const EMPTY_ARRAY: PostTerm[] = [];

export default function usePostTerms( {
	postId,
	postType,
	term,
}: PostTermsContext & { term: TaxonomySummary } ) {
	const { slug, rest_base: restBase } = term;

	const postTerms = useSelect(
		( select ) => {
			if ( ! term.visibility?.publicly_queryable || ! postId || ! slug ) {
				return EMPTY_ARRAY;
			}

			const {
				getEntityRecords,
				getEntityRecord,
				hasEntityRecord,
				getEditedEntityRecord,
				isResolving,
			} = select( coreStore );
			const taxonomyArgs = [
				'taxonomy',
				slug,
				{ post: postId, per_page: -1, context: 'view' },
			] as const;
			const terms = getEntityRecords( ...taxonomyArgs ) as
				PostTerm[] | null;
			if ( isResolving( 'getEntityRecords', [ ...taxonomyArgs ] ) ) {
				return null;
			}

			// Don't request an edit-context post for each item in a Query Loop.
			if (
				! terms ||
				! postType ||
				! restBase ||
				! hasEntityRecord( 'postType', postType, postId )
			) {
				return terms ?? EMPTY_ARRAY;
			}

			const post = getEditedEntityRecord(
				'postType',
				postType,
				postId
			) as Record< string, unknown > | false;
			const ids = post && post[ restBase ];
			if ( ! Array.isArray( ids ) ) {
				return terms;
			}

			// Keep the post query for saved terms. Fetch only new assignments
			// by ID so large taxonomies don't produce unbounded include URLs.
			const remaining = new Set( ids );
			const selected = terms.filter( ( { id } ) =>
				remaining.delete( id )
			);
			if ( ! remaining.size ) {
				return selected;
			}

			let loading = false;
			for ( const id of remaining ) {
				const args = [
					'taxonomy',
					slug,
					id,
					{ context: 'view' },
				] as const;
				const added = getEntityRecord( ...args ) as
					PostTerm | undefined;
				if ( added ) {
					selected.push( added );
				} else if ( isResolving( 'getEntityRecord', [ ...args ] ) ) {
					loading = true;
				}
			}
			return loading
				? null
				: selected.sort( ( a, b ) => a.name.localeCompare( b.name ) );
		},
		[
			postId,
			postType,
			term.visibility?.publicly_queryable,
			slug,
			restBase,
		]
	);

	return {
		postTerms: postTerms ?? EMPTY_ARRAY,
		isLoading: postTerms === null,
		hasPostTerms: !! postTerms?.length,
	};
}
