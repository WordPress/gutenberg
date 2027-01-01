import type { BlockType, BlockVariation } from '@wordpress/blocks';
import { normalizeString } from '../../utils/search-ranking';

/**
 * Returns the ID of a variation, which is also the ID of its inserter item.
 *
 * @param blockType Block type.
 * @param variation Variation of the block type.
 *
 * @return The ID.
 */
export function getVariationId(
	blockType: BlockType,
	variation: BlockVariation
): string {
	return `${ blockType.name }/${ variation.name }`;
}

/**
 * Checks whether the title or a keyword of a variation contains a search term.
 *
 * @param variation          Block variation.
 * @param variation.title
 * @param variation.keywords
 * @param search             Search term.
 *
 * @return Whether the variation matches.
 */
export function isMatchingVariation(
	{ title, keywords = [] }: BlockVariation,
	search: string
): boolean {
	const term = normalizeString( search ).trim();
	return [ title, ...keywords ].some( ( value ) =>
		normalizeString( value ).includes( term )
	);
}
