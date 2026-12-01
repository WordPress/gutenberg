import { useMemo } from '@wordpress/element';
import { _n, sprintf } from '@wordpress/i18n';
import { speak } from '@wordpress/a11y';
import usePatternsState from '../hooks/use-patterns-state';
import {
	isPatternFiltered,
	allPatternsCategory,
	sitePatternsCategory,
	starterPatternsCategory,
	getPopulatedCategories,
	INSERTER_PATTERN_TYPES,
} from './utils';
import type { PatternCategory } from '../types';

/**
 * The pattern categories that have patterns, "All" and the site's own
 * included.
 *
 * @param rootClientId The client id of the insertion point.
 * @param sourceFilter The source to keep the patterns of, or all of them.
 * @param announce     Whether to tell screen readers how many category
 *                     buttons there are. The patterns explorer lists the
 *                     categories as buttons. The inserter's Patterns tab
 *                     doesn't list them, so it has nothing to announce.
 * @return The categories.
 */
export function usePatternCategories(
	rootClientId: string | null | undefined,
	sourceFilter = 'all',
	announce = true
): PatternCategory[] {
	const [ patterns, allCategories ] = usePatternsState(
		undefined,
		rootClientId
	);

	const filteredPatterns = useMemo(
		() =>
			sourceFilter === 'all'
				? patterns
				: patterns.filter(
						( pattern ) =>
							! isPatternFiltered( pattern, sourceFilter )
					),
		[ sourceFilter, patterns ]
	);

	// Remove any empty categories.
	const populatedCategories = useMemo( () => {
		const categories = getPopulatedCategories(
			filteredPatterns,
			allCategories
		);
		if (
			filteredPatterns.some( ( pattern ) =>
				pattern.blockTypes?.includes( 'core/post-content' )
			)
		) {
			categories.unshift( starterPatternsCategory );
		}
		if (
			filteredPatterns.some(
				( pattern ) => pattern.type === INSERTER_PATTERN_TYPES.user
			)
		) {
			categories.unshift( sitePatternsCategory );
		}
		if ( filteredPatterns.length > 0 ) {
			categories.unshift( {
				name: allPatternsCategory.name,
				label: allPatternsCategory.label,
			} );
		}
		if ( announce ) {
			speak(
				sprintf(
					/* translators: %d: number of categories . */
					_n(
						'%d category button displayed.',
						'%d category buttons displayed.',
						categories.length
					),
					categories.length
				)
			);
		}
		return categories;
	}, [ allCategories, filteredPatterns, announce ] );

	return populatedCategories;
}
