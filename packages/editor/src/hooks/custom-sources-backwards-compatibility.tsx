import { useSelect } from '@wordpress/data';
import { useEntityProp } from '@wordpress/core-data';
import { useMemo } from '@wordpress/element';
import { createHigherOrderComponent } from '@wordpress/compose';
import { addFilter } from '@wordpress/hooks';
import type { BlockConfiguration, BlockEditProps } from '@wordpress/blocks';
import type { ComponentType } from 'react';
import { store as editorStore } from '../store';

type MetaBlockEdit = ComponentType<
	BlockEditProps< Record< string, unknown > >
>;

/**
 * Object whose keys are the names of block attributes, where each value
 * represents the meta key to which the block attribute is intended to save.
 *
 * @see https://developer.wordpress.org/reference/functions/register_meta/
 */
type MetaAttributeMapping = Record< string, string >;

/**
 * Given a mapping of attribute names (meta source attributes) to their
 * associated meta key, returns a higher order component that overrides its
 * `attributes` and `setAttributes` props to sync any changes with the edited
 * post's meta keys.
 *
 * @param metaAttributes Meta attribute mapping.
 *
 * @return Higher-order component.
 */
const createWithMetaAttributeSource = (
	metaAttributes: MetaAttributeMapping
) =>
	createHigherOrderComponent(
		( BlockEdit: MetaBlockEdit ) =>
			( {
				attributes,
				setAttributes,
				...props
			}: BlockEditProps< Record< string, unknown > > ) => {
				const postType = useSelect(
					( select ) => select( editorStore ).getCurrentPostType(),
					[]
				);
				const [ meta, setMeta ] = useEntityProp(
					'postType',
					postType!,
					'meta'
				);

				const mergedAttributes = useMemo(
					() => ( {
						...attributes,
						...Object.fromEntries(
							Object.entries( metaAttributes ).map(
								( [ attributeKey, metaKey ] ) => [
									attributeKey,
									( meta as Record< string, unknown > )[
										metaKey
									],
								]
							)
						),
					} ),
					[ attributes, meta ]
				);

				return (
					<BlockEdit
						attributes={ mergedAttributes }
						setAttributes={ ( nextAttributes ) => {
							const nextMeta = Object.fromEntries(
								Object.entries( nextAttributes ?? {} )
									.filter(
										// Filter to intersection of keys between the updated
										// attributes and those with an associated meta key.
										( [ key ] ) => key in metaAttributes
									)
									.map( ( [ attributeKey, value ] ) => [
										// Rename the keys to the expected meta key name.
										metaAttributes[ attributeKey ],
										value,
									] )
							);

							if ( Object.entries( nextMeta ).length ) {
								setMeta( nextMeta );
							}

							setAttributes( nextAttributes );
						} }
						{ ...props }
					/>
				);
			},
		'withMetaAttributeSource'
	);

/**
 * Filters a registered block's settings to enhance a block's `edit` component
 * to upgrade meta-sourced attributes to use the post's meta entity property.
 *
 * @param settings Registered block settings.
 *
 * @return Filtered block settings.
 */
function shimAttributeSource( settings: BlockConfiguration ) {
	const metaAttributes: MetaAttributeMapping = Object.fromEntries(
		Object.entries( settings.attributes ?? {} )
			.filter(
				( [ , attr ] ) =>
					( attr as { source?: string } ).source === 'meta'
			)
			.map( ( [ attributeKey, attr ] ) => [
				attributeKey,
				( attr as { meta: string } ).meta,
			] )
	);
	if ( Object.entries( metaAttributes ).length ) {
		settings.edit = createWithMetaAttributeSource( metaAttributes )(
			settings.edit!
		);
	}

	return settings;
}

addFilter(
	'blocks.registerBlockType',
	'core/editor/custom-sources-backwards-compatibility/shim-attribute-source',
	shimAttributeSource
);
