import type { Block, BlockDeprecation } from '@wordpress/blocks';
import blockJson from './block.json';
import {
	getOverridesFromOverrideBlocks,
	hasOverrideBlocks,
} from '../utils/inner-blocks-overrides';
import type { TemplatePartAttributes } from './types';

/**
 * Reads the Override blocks saved inside a Template Part block into its
 * `content` attribute when a template is loaded.
 *
 * In the editor, a Template Part block's inner blocks are the template part's
 * own blocks, so the Override blocks can't stay there. This isn't a
 * deprecation of old markup: it applies to every Template Part block that
 * holds Override blocks, through `isEligible`.
 */
const readOverrideBlocks: BlockDeprecation<
	TemplatePartAttributes,
	TemplatePartAttributes
> = {
	attributes:
		blockJson.attributes as BlockDeprecation< TemplatePartAttributes >[ 'attributes' ],
	supports: blockJson.supports,
	isEligible: ( _attributes, innerBlocks: Block[] ) =>
		hasOverrideBlocks( innerBlocks ),
	migrate: ( attributes, innerBlocks: Block[] ) => [
		{
			...attributes,
			content: getOverridesFromOverrideBlocks( innerBlocks ) as
				TemplatePartAttributes[ 'content' ] | undefined,
		},
		[],
	],
	save: () => null,
};

export default [ readOverrideBlocks ];
