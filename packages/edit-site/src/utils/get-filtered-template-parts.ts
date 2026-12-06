import { isTemplatePart } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import type { WpTemplatePart } from '@wordpress/core-data';

const EMPTY_ARRAY: Block[] = [];

/**
 * Get a flattened and filtered list of template parts and the matching block for that template part.
 *
 * Takes a list of blocks defined within a template, and a list of template parts, and returns a
 * flattened list of template parts and the matching block for that template part.
 *
 * @param blocks        Blocks to flatten.
 * @param templateParts Available template parts.
 * @return An array of template parts and their blocks.
 */
export default function getFilteredTemplatePartBlocks(
	blocks = EMPTY_ARRAY,
	templateParts: WpTemplatePart[] | null
) {
	const templatePartsById: Record< string, WpTemplatePart > = templateParts
		? // Key template parts by their ID.
			templateParts.reduce(
				( newTemplateParts, part ) => ( {
					...newTemplateParts,
					[ part.id ]: part,
				} ),
				{}
			)
		: {};

	const result = [];

	// Iterate over all blocks, recursing into inner blocks.
	// Output will be based on a depth-first traversal.
	const stack = [ ...blocks ];
	while ( stack.length ) {
		const { innerBlocks, ...block } = stack.shift()!;
		// Place inner blocks at the beginning of the stack to preserve order.
		stack.unshift( ...innerBlocks );

		if ( isTemplatePart( block ) ) {
			const {
				attributes: { theme, slug },
			} = block;
			const templatePartId = `${ theme }//${ slug }`;
			const templatePart = templatePartsById[ templatePartId ];

			// Only add to output if the found template part block is in the list of available template parts.
			if ( templatePart ) {
				result.push( {
					templatePart,
					block,
				} );
			}
		}
	}

	return result;
}
