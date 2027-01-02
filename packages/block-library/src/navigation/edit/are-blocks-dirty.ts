import type { Block } from '@wordpress/blocks';

/**
 * Reads a block's metadata.
 *
 * @param block Block to read.
 * @return The metadata, empty when the block has none.
 */
function getMetadata( block: Block ): Record< string, unknown > {
	return ( block.attributes?.metadata ?? {} ) as Record< string, unknown >;
}

/**
 * Drops the note link and the pending suggestion from a block's metadata, and
 * from its inner blocks. Neither is a change to the menu itself.
 *
 * @param block Block to clean.
 * @return The block without note metadata.
 */
function withoutNoteMetadata( block: Block ): Block {
	const result = { ...block };
	if ( block.innerBlocks ) {
		result.innerBlocks = block.innerBlocks.map( withoutNoteMetadata );
	}
	if ( block.attributes ) {
		const { metadata, ...attributes } = block.attributes;
		const { noteId, suggestion, ...otherMetadata } = getMetadata( block );
		result.attributes = Object.keys( otherMetadata ).length
			? { ...attributes, metadata: otherMetadata }
			: attributes;
	}
	return result;
}

/**
 * Whether a note or a pending suggestion is attached to any of the blocks.
 *
 * @param blocks Blocks to check, along with their inner blocks.
 * @return True when at least one block has a note or a suggestion.
 */
export function haveNotes( blocks: Block[] ): boolean {
	return blocks.some( ( block ) => {
		const { noteId, suggestion } = getMetadata( block );
		return (
			!! noteId || !! suggestion || haveNotes( block.innerBlocks ?? [] )
		);
	} );
}

export function areBlocksDirty(
	originalBlocks: Block[] | undefined,
	blocks: Block[]
) {
	const original = originalBlocks?.map( withoutNoteMetadata );
	return ! isDeepEqual(
		original,
		blocks.map( withoutNoteMetadata ),
		( prop, x ) => {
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
		}
	);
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
			if ( yObj.hasOwnProperty( prop ) ) {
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
