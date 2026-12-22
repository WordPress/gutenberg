import {
	getBlockType,
	privateApis as blocksPrivateApis,
} from '@wordpress/blocks';
import { unlock } from '../lock-unlock';

const { toAttributeValueType } = unlock( blocksPrivateApis );

/**
 * Convert the given attributes to the types the block's schema stores, as
 * `createBlock` does: an HTML string becomes `RichTextData` for a `rich-text`
 * attribute, and `RichTextData` becomes an HTML string for a `string`
 * attribute. Other values, and attributes the block doesn't define, are kept
 * as they are.
 *
 * Returns the same object when nothing needs converting, so the common case,
 * such as typing, doesn't allocate.
 *
 * @param blockName  The block name.
 * @param attributes The attributes to convert.
 * @return The attributes, with values of the types the schema stores.
 */
export function normalizeAttributeTypes< T extends Record< string, unknown > >(
	blockName: string | null | undefined,
	attributes: T
): T {
	const schema = blockName ? getBlockType( blockName )?.attributes : null;
	if ( ! schema || ! attributes ) {
		return attributes;
	}

	let normalized: Record< string, unknown > | undefined;
	for ( const key in attributes ) {
		const value = attributes[ key ];
		const converted = toAttributeValueType( schema[ key ], value );
		if ( converted !== value ) {
			normalized ??= { ...attributes };
			normalized[ key ] = converted;
		}
	}
	return ( normalized as T ) ?? attributes;
}
