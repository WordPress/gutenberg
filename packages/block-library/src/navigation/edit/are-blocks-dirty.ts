import type { Block } from '@wordpress/blocks';

export function areBlocksDirty( originalBlocks: Block[], blocks: Block[] ) {
	return ! isDeepEqual( originalBlocks, blocks, ( prop, x ) => {
		// Skip inner blocks of page list during comparison as they
		// are **always** controlled and may be updated async due to
		// syncing with entity records. Left unchecked this would
		// inadvertently trigger the dirty state.
		if (
			( x as Record< string, unknown > )?.name === 'core/page-list' &&
			prop === 'innerBlocks'
		) {
			return true;
		}
		return undefined;
	} );
}

/**
 * Conditionally compares two candidates for deep equality.
 * Provides an option to skip a given property of an object during comparison.
 *
 * @param x          1st candidate for comparison
 * @param y          2nd candidate for comparison
 * @param shouldSkip a function which can be used to skip a given property of an object.
 * @return whether the two candidates are deeply equal.
 */
const isDeepEqual = (
	x: unknown,
	y: unknown,
	shouldSkip?: ( prop: string, x: unknown ) => boolean | undefined
): boolean => {
	if ( x === y ) {
		return true;
	} else if (
		typeof x === 'object' &&
		x !== null &&
		x !== undefined &&
		typeof y === 'object' &&
		y !== null &&
		y !== undefined
	) {
		const xObj = x as Record< string, unknown >;
		const yObj = y as Record< string, unknown >;
		if ( Object.keys( xObj ).length !== Object.keys( yObj ).length ) {
			return false;
		}

		for ( const prop in xObj ) {
			if ( Object.prototype.hasOwnProperty.call( yObj, prop ) ) {
				// Afford skipping a given property of an object.
				if ( shouldSkip && shouldSkip( prop, xObj ) ) {
					return true;
				}

				if ( ! isDeepEqual( xObj[ prop ], yObj[ prop ], shouldSkip ) ) {
					return false;
				}
			} else {
				return false;
			}
		}

		return true;
	}

	return false;
};
