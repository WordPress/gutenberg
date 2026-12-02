import {
	category,
	page,
	postList,
	tag,
	customPostType,
} from '@wordpress/icons';
import type { BlockConfiguration, BlockVariation } from '@wordpress/blocks';
import type { NavigationLinkAttributes } from './types';

function getIcon( variationName: string ) {
	switch ( variationName ) {
		case 'post':
			return postList;
		case 'page':
			return page;
		case 'tag':
			return tag;
		case 'category':
			return category;
		default:
			return customPostType;
	}
}

export function enhanceNavigationLinkVariations<
	T extends Partial< BlockConfiguration< NavigationLinkAttributes > > &
		Record< string, unknown >,
>( settings: T, name: string ): T {
	if ( name !== 'core/navigation-link' ) {
		return settings;
	}

	// Otherwise decorate server passed variations with an icon and isActive function.
	if ( settings.variations ) {
		const isActive = (
			blockAttributes: Partial< NavigationLinkAttributes >,
			variationAttributes: Partial< NavigationLinkAttributes >
		) => {
			return blockAttributes.type === variationAttributes.type;
		};
		const variations = settings.variations.map(
			( variation: BlockVariation< NavigationLinkAttributes > ) => {
				return {
					...variation,
					...( ! variation.icon && {
						icon: getIcon( variation.name ),
					} ),
					...( ! variation.isActive && {
						isActive,
					} ),
				};
			}
		);
		return {
			...settings,
			variations,
		};
	}
	return settings;
}
