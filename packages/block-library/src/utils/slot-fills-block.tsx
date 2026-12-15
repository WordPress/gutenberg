import { serialize } from '@wordpress/blocks';
import type { Block, BlockDeprecation } from '@wordpress/blocks';
import { RawHTML } from '@wordpress/element';
import {
	createOverrideBlocks,
	getFillsFromOverrideBlocks,
	hasOverrideBlocks,
} from './slot-fills';
import type { SlotFills } from './slot-fills';

type SlotFillsAttributes = Record< string, unknown > & { slots?: SlotFills };

/**
 * Saves the fills of a Pattern or Template Part block as Override blocks
 * inside it. The block's own inner blocks in the editor are the synced
 * pattern's or template part's, so they aren't saved; the fills are held in
 * the `slots` attribute, which isn't saved itself.
 *
 * @param props            The block's props.
 * @param props.attributes The block's attributes.
 * @return The Override blocks, serialized, or nothing.
 */
export function saveSlotFills( {
	attributes,
}: {
	attributes: SlotFillsAttributes;
} ) {
	const overrideBlocks = createOverrideBlocks( attributes.slots );
	if ( ! overrideBlocks.length ) {
		return null;
	}
	return <RawHTML>{ serialize( overrideBlocks ) }</RawHTML>;
}

/**
 * Returns a deprecation that reads the Override blocks saved inside a Pattern
 * or Template Part block into its `slots` attribute when the content is
 * parsed. It's eligible for every block that holds Override blocks, as the
 * Pattern block's v2 deprecation is for its old `content` format, so the
 * content doesn't change when it's loaded.
 *
 * @param metadata            The block's metadata.
 * @param metadata.attributes The block's attributes.
 * @param metadata.supports   The block's supports.
 * @return The deprecation.
 */
export function createReadOverrideBlocksDeprecation<
	Attributes extends SlotFillsAttributes,
>( {
	attributes,
	supports,
}: {
	attributes: unknown;
	supports: unknown;
} ): BlockDeprecation< Attributes, Attributes > {
	return {
		attributes: attributes as unknown as BlockDeprecation<
			Attributes,
			Attributes
		>[ 'attributes' ],
		supports: supports as BlockDeprecation<
			Attributes,
			Attributes
		>[ 'supports' ],
		isEligible: ( _attributes, innerBlocks: Block[] ) =>
			hasOverrideBlocks( innerBlocks ),
		migrate: ( blockAttributes, innerBlocks: Block[] ) => [
			{
				...blockAttributes,
				slots: getFillsFromOverrideBlocks( innerBlocks ),
			},
			[],
		],
		save: () => null,
	};
}
