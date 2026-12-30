import type { JSX } from 'react';
import type { BlockConfiguration } from '@wordpress/blocks';
import { postCategories, postTerms } from '@wordpress/icons';

const variationIconMap: Record< string, JSX.Element > = {
	category: postCategories,
	post_tag: postTerms,
};

// We add `icons` to categories and tags. The remaining ones use
// the block's default icon.
export default function enhanceVariations(
	settings: BlockConfiguration,
	name: string
) {
	if ( name !== 'core/post-terms' ) {
		return settings;
	}
	const variations = settings.variations!.map( ( variation ) => ( {
		...variation,
		...{
			icon: variationIconMap[ variation.name ] ?? postCategories,
		},
	} ) );
	return {
		...settings,
		variations,
	};
}
