import { __, _x } from '@wordpress/i18n';
import type { BlockPattern } from '../../../store/types';
import type { PatternCategory } from '../types';

// The literal types name the pattern types.
export const INSERTER_PATTERN_TYPES = {
	user: 'user',
	theme: 'theme',
	directory: 'directory',
} as const;

// The literal types name the sync types.
export const INSERTER_SYNC_TYPES = {
	full: 'fully',
	unsynced: 'unsynced',
} as const;

export const INSERTER_AUTHOR_TYPES = {
	currentUser: 'currentUser',
};

export const allPatternsCategory: PatternCategory = {
	name: 'allPatterns',
	label: _x( 'All', 'patterns' ),
};

export const sitePatternsCategory: PatternCategory = {
	name: 'sitePatterns',
	label: __( 'Site patterns' ),
};

export const starterPatternsCategory: PatternCategory = {
	name: 'core/starter-content',
	label: __( 'Starter content' ),
};

function hasRegisteredCategory(
	pattern: BlockPattern,
	allCategories: PatternCategory[]
) {
	if ( ! pattern.categories || ! pattern.categories.length ) {
		return false;
	}

	return pattern.categories.some( ( cat ) =>
		allCategories.some( ( category ) => category.name === cat )
	);
}

/**
 * Returns the categories that contain at least one of the given patterns,
 * sorted by label. An "Uncategorized" category is appended when some pattern
 * belongs to no registered category.
 *
 * @param patterns      The patterns to derive the categories from.
 * @param allCategories The registered pattern categories.
 *
 * @return The populated categories.
 */
export function getPopulatedCategories(
	patterns: BlockPattern[],
	allCategories: PatternCategory[]
): PatternCategory[] {
	const categories = allCategories
		.filter( ( category ) =>
			patterns.some( ( pattern ) =>
				pattern.categories?.includes( category.name )
			)
		)
		.sort( ( a, b ) => a.label.localeCompare( b.label ) );

	if (
		patterns.some(
			( pattern ) => ! hasRegisteredCategory( pattern, allCategories )
		) &&
		! categories.find( ( category ) => category.name === 'uncategorized' )
	) {
		categories.push( {
			name: 'uncategorized',
			label: __( 'Uncategorized' ),
		} );
	}

	return categories;
}

export function isPatternFiltered(
	pattern: BlockPattern,
	sourceFilter: string,
	syncFilter?: string,
	authorFilter?: string
): boolean {
	const isUserPattern = pattern.name.startsWith( 'core/block' );
	const isDirectoryPattern =
		pattern.source === 'core' ||
		pattern.source?.startsWith( 'pattern-directory' );

	// If theme source selected, filter out user created patterns and those from
	// the core patterns directory.
	if (
		sourceFilter === INSERTER_PATTERN_TYPES.theme &&
		( isUserPattern || isDirectoryPattern )
	) {
		return true;
	}

	// If the directory source is selected, filter out user created patterns
	// and those bundled with the theme.
	if (
		sourceFilter === INSERTER_PATTERN_TYPES.directory &&
		( isUserPattern || ! isDirectoryPattern )
	) {
		return true;
	}

	// If user source selected, filter out theme patterns.
	if (
		sourceFilter === INSERTER_PATTERN_TYPES.user &&
		pattern.type !== INSERTER_PATTERN_TYPES.user
	) {
		return true;
	}

	// If the current user's patterns are selected, filter out everyone else's.
	if (
		authorFilter === INSERTER_AUTHOR_TYPES.currentUser &&
		! pattern.isCurrentUserPattern
	) {
		return true;
	}

	// Filter by sync status.
	if (
		syncFilter === INSERTER_SYNC_TYPES.full &&
		pattern.syncStatus !== ''
	) {
		return true;
	}

	if (
		syncFilter === INSERTER_SYNC_TYPES.unsynced &&
		pattern.syncStatus !== 'unsynced' &&
		isUserPattern
	) {
		return true;
	}

	return false;
}

/**
 * Whether a pattern belongs to a category, including the ones that aren't
 * registered categories: "All", the site's own patterns, starter content and
 * the patterns left without a category.
 *
 * @param pattern    The pattern to check.
 * @param category   The name of the category, or none for "All".
 * @param categories The categories with patterns.
 * @return Whether the pattern belongs to the category.
 */
export function isPatternInCategory(
	pattern: BlockPattern,
	category: string | undefined,
	categories: PatternCategory[]
) {
	if ( ! category || category === allPatternsCategory.name ) {
		return true;
	}
	if ( category === sitePatternsCategory.name ) {
		return pattern.type === INSERTER_PATTERN_TYPES.user;
	}
	if ( category === starterPatternsCategory.name ) {
		return !! pattern.blockTypes?.includes( 'core/post-content' );
	}
	if ( category === 'uncategorized' ) {
		return ! pattern.categories?.some( ( name ) =>
			categories.some( ( { name: available } ) => available === name )
		);
	}
	return !! pattern.categories?.includes( category );
}

/**
 * The source for the patterns the current user made. Unlike the others it is
 * not a place patterns come from, but a part of the site's own patterns.
 */
export const MY_PATTERNS_SOURCE = 'currentUser';

// The sources in the order they are offered: from the closest to the person
// editing to the farthest.
const PATTERN_SOURCES = [
	MY_PATTERNS_SOURCE,
	INSERTER_PATTERN_TYPES.user,
	INSERTER_PATTERN_TYPES.theme,
	INSERTER_PATTERN_TYPES.directory,
];

/**
 * Where patterns come from, with the name each source is offered under, from
 * the closest to the person editing to the farthest. The first one is not a
 * place of its own: it is the part of the site's patterns that the current
 * user made. The patterns that themes and plugins register are one source,
 * whatever registered them.
 *
 * @return The sources.
 */
export const getPatternSourceOptions = () => [
	{
		value: MY_PATTERNS_SOURCE,
		label: __( 'My patterns' ),
	},
	{
		value: INSERTER_PATTERN_TYPES.user,
		label: __( 'Site patterns' ),
	},
	{
		value: INSERTER_PATTERN_TYPES.theme,
		label: __( 'Theme & Plugins' ),
	},
	{
		value: INSERTER_PATTERN_TYPES.directory,
		label: __( 'Pattern Directory' ),
	},
];

/**
 * Whether a source holds the patterns made on the site, the only ones that
 * can be synced: "Site patterns", and the part of them the current user made.
 * The filter for synced patterns is offered for these sources alone.
 *
 * @param source The source.
 * @return Whether the patterns of the source are made on the site.
 */
export const isSiteSource = ( source: string | undefined ) =>
	source === INSERTER_PATTERN_TYPES.user || source === MY_PATTERNS_SOURCE;

/**
 * Whether a pattern belongs to a source, and to the type selected within it.
 *
 * @param pattern    The pattern to check.
 * @param source     The source, or anything else for all of them.
 * @param syncFilter The type of pattern to keep, synced or not, if any.
 * @return Whether the pattern belongs to the source.
 */
export function isPatternInSource(
	pattern: BlockPattern,
	source: string,
	syncFilter?: string
) {
	return source === MY_PATTERNS_SOURCE
		? ! isPatternFiltered(
				pattern,
				INSERTER_PATTERN_TYPES.user,
				syncFilter,
				INSERTER_AUTHOR_TYPES.currentUser
			)
		: ! isPatternFiltered( pattern, source, syncFilter );
}

/**
 * Returns the categories that some of the given patterns are in. The two
 * that aren't categories of their own are left out: "All", and the one that
 * stands for the site's own patterns, which are a source.
 *
 * @param patterns   The patterns to look for in the categories.
 * @param categories The categories with patterns, of any source.
 * @return The categories with some of the patterns.
 */
export function getCategoriesWithPatterns(
	patterns: BlockPattern[],
	categories: PatternCategory[]
): PatternCategory[] {
	return categories.filter(
		( { name } ) =>
			name !== allPatternsCategory.name &&
			name !== sitePatternsCategory.name &&
			patterns.some( ( pattern ) =>
				isPatternInCategory( pattern, name, categories )
			)
	);
}

/**
 * Returns the sources that have patterns, each with the categories it fills,
 * in the order the sources are offered.
 *
 * A source without patterns is left out, and a category is listed only under
 * the sources that have patterns in it, so that neither choice leads to an
 * empty list. Whatever themes and plugins register lands here by itself: their
 * patterns are the "theme" source, and their categories follow the patterns.
 * The site's own patterns are the "user" source, so the category that stands
 * for them isn't listed again.
 *
 * The current user's patterns are a source only while they are some of the
 * site's patterns and not all of them. Otherwise the two sources would list
 * the same, which is the case on every site with a single author.
 *
 * @param patterns   The patterns that can be inserted.
 * @param categories The categories with patterns, of any source.
 * @return The categories of each source.
 */
export function getCategoriesBySource(
	patterns: BlockPattern[],
	categories: PatternCategory[]
): Map< string, PatternCategory[] > {
	const categoriesBySource = new Map< string, PatternCategory[] >();
	const sitePatternCount = patterns.filter( ( pattern ) =>
		isPatternInSource( pattern, INSERTER_PATTERN_TYPES.user )
	).length;
	PATTERN_SOURCES.forEach( ( source ) => {
		const sourcePatterns = patterns.filter( ( pattern ) =>
			isPatternInSource( pattern, source )
		);
		if ( ! sourcePatterns.length ) {
			return;
		}
		if (
			source === MY_PATTERNS_SOURCE &&
			sourcePatterns.length === sitePatternCount
		) {
			return;
		}
		categoriesBySource.set(
			source,
			getCategoriesWithPatterns( sourcePatterns, categories )
		);
	} );
	return categoriesBySource;
}

/**
 * The category a pattern is listed under where patterns are grouped by
 * category.
 *
 * A group holds each pattern once, so a pattern registered in several
 * categories goes under the first of them that is a known category, and a
 * pattern without one goes under "Uncategorized".
 *
 * @param pattern    The pattern.
 * @param categories The categories with patterns.
 * @return The category.
 */
export function getMainCategory(
	pattern: BlockPattern,
	categories: PatternCategory[]
): PatternCategory {
	for ( const name of pattern.categories ?? [] ) {
		const category = categories.find(
			( candidate ) => candidate.name === name
		);
		if ( category ) {
			return category;
		}
	}
	return (
		categories.find( ( { name } ) => name === 'uncategorized' ) ?? {
			name: 'uncategorized',
			label: __( 'Uncategorized' ),
		}
	);
}

/**
 * Orders patterns by the label of their main category, so that their groups
 * are alphabetical, with "Uncategorized" last. Patterns keep their order
 * within a category.
 *
 * @param patterns   The patterns to order.
 * @param categories The categories with patterns.
 * @return The patterns, category by category.
 */
export function sortByMainCategory(
	patterns: BlockPattern[],
	categories: PatternCategory[]
): BlockPattern[] {
	const rank = ( { name, label }: PatternCategory ) =>
		name === 'uncategorized' ? [ 1, '' ] : [ 0, label ];
	return patterns
		.map( ( pattern, index ) => ( {
			pattern,
			index,
			key: rank( getMainCategory( pattern, categories ) ) as [
				number,
				string,
			],
		} ) )
		.sort(
			( a, b ) =>
				a.key[ 0 ] - b.key[ 0 ] ||
				a.key[ 1 ].localeCompare( b.key[ 1 ] ) ||
				a.index - b.index
		)
		.map( ( { pattern } ) => pattern );
}
