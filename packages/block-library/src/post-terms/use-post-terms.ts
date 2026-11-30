import { store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import type { PostTerm, TaxonomySummary } from './types';

const EMPTY_ARRAY: PostTerm[] = [];

export default function usePostTerms( {
	postId,
	term,
}: {
	postId?: number;
	term?: TaxonomySummary;
} ) {
	const { slug } = term ?? {};

	return useSelect(
		( select ) => {
			const visible = term?.visibility?.publicly_queryable;
			if ( ! visible || ! postId || ! slug ) {
				return {
					postTerms: EMPTY_ARRAY,
					isLoading: false,
					hasPostTerms: false,
				};
			}

			const { getEntityRecords, isResolving } = select( coreStore );
			const taxonomyArgs: [ string, string, Record< string, unknown > ] =
				[
					'taxonomy',
					slug,
					{
						post: postId,
						per_page: -1,
						context: 'view',
					},
				];
			const terms = getEntityRecords( ...taxonomyArgs ) as
				PostTerm[] | null;

			return {
				postTerms: terms ?? EMPTY_ARRAY,
				isLoading: isResolving( 'getEntityRecords', taxonomyArgs ),
				hasPostTerms: !! terms?.length,
			};
		},
		[ postId, term?.visibility?.publicly_queryable, slug ]
	);
}
