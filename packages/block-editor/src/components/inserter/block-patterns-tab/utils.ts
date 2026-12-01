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
 * Every source at once. It is a choice of its own in the list of sources.
 */
export const ALL_SOURCES = 'all';

/**
 * The source for the patterns the current user made. Unlike the others it is
 * not a place patterns come from, but a part of the site's own patterns.
 */
export const MY_PATTERNS_SOURCE = 'currentUser';

// The places patterns come from, from the closest to the person editing to
// the farthest.
const PATTERN_PLACES = [
	INSERTER_PATTERN_TYPES.user,
	INSERTER_PATTERN_TYPES.theme,
	INSERTER_PATTERN_TYPES.directory,
];

/**
 * Whether a pattern belongs to a source, and to the type selected within it.
 *
 * @param pattern    The pattern to check.
 * @param source     The source, or `ALL_SOURCES` for all of them.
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
 * Returns the sources to offer, in the order they are offered: all of them
 * together first, then from the closest to the person editing to the
 * farthest.
 *
 * A source without patterns is left out, so that choosing a source never
 * leads to an empty list. Whatever themes and plugins register lands here by
 * itself: their patterns are the "theme" source.
 *
 * The current user's patterns are a source only while they are some of the
 * site's patterns and not all of them. Otherwise the two sources would list
 * the same, which is the case on every site with a single author.
 *
 * "All sources" is offered while patterns come from more than one place.
 * With a single place it would list the same as that place.
 *
 * @param patterns The patterns that can be inserted.
 * @return The names of the sources to offer.
 */
export function getPatternSources( patterns: BlockPattern[] ): string[] {
	const countIn = ( source: string ) =>
		patterns.filter( ( pattern ) => isPatternInSource( pattern, source ) )
			.length;
	const places = PATTERN_PLACES.filter( ( place ) => countIn( place ) > 0 );
	const myPatternCount = countIn( MY_PATTERNS_SOURCE );
	const hasMyPatterns =
		myPatternCount > 0 &&
		myPatternCount < countIn( INSERTER_PATTERN_TYPES.user );
	return [
		...( places.length > 1 ? [ ALL_SOURCES ] : [] ),
		...( hasMyPatterns ? [ MY_PATTERNS_SOURCE ] : [] ),
		...places,
	];
}
