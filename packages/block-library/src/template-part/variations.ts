import { store as coreDataStore } from '@wordpress/core-data';
import type { WpTemplatePart } from '@wordpress/core-data';
import type { BlockConfiguration } from '@wordpress/blocks';
import { select } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { getTemplatePartIcon } from './edit/utils/get-template-part-icon';
import type { TemplatePartAttributes } from './types';

/**
 * Says how far changes to a template part in an area reach, for the block's
 * description in the inspector, where it shows while the part is selected on
 * a page and while it is open.
 *
 * @param area The template part's area.
 * @return The description.
 */
function getScopeDescription( area?: string ) {
	if ( area === 'header' ) {
		return __( 'Changes appear on every page that uses this header.' );
	}
	if ( area === 'footer' ) {
		return __( 'Changes appear on every page that uses this footer.' );
	}
	return __( 'Changes appear everywhere this template part is used.' );
}

export function enhanceTemplatePartVariations(
	settings: BlockConfiguration< TemplatePartAttributes >,
	name: string
) {
	if ( name !== 'core/template-part' ) {
		return settings;
	}

	if ( settings.variations ) {
		const isActive = (
			blockAttributes: TemplatePartAttributes,
			variationAttributes: TemplatePartAttributes
		) => {
			const { area, theme, slug } = blockAttributes;
			// We first check the `area` block attribute which is set during insertion.
			// This property is removed on the creation of a template part.
			if ( area ) {
				return area === variationAttributes.area;
			}
			// Find a matching variation from the created template part
			// by checking the entity's `area` property.
			if ( ! slug ) {
				return false;
			}
			const { getCurrentTheme, getEntityRecord } =
				select( coreDataStore );
			const entity = getEntityRecord< WpTemplatePart >(
				'postType',
				'wp_template_part',
				`${ theme || getCurrentTheme()?.stylesheet }//${ slug }`
			);

			if ( entity?.slug ) {
				return entity.slug === variationAttributes.slug;
			}
			return entity?.area === variationAttributes.area;
		};

		const variations = settings.variations.map( ( variation ) => {
			// A template part with no description of its own, which the
			// server sends as blank, is described by how far changes to it
			// reach. One for an area, with no slug, keeps the area's.
			const isBlankInstance =
				!! variation.attributes?.slug &&
				! variation.description?.trim();
			return {
				...variation,
				...( isBlankInstance && {
					description: getScopeDescription(
						variation.attributes?.area
					),
				} ),
				...( ! variation.isActive && { isActive } ),
				...( typeof variation.icon === 'string' && {
					icon: getTemplatePartIcon( variation.icon ),
				} ),
			};
		} );

		return {
			...settings,
			variations,
		};
	}
	return settings;
}
