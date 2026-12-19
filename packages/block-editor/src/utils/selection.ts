import { getBlockType } from '@wordpress/blocks';
import { RichTextData, toHTMLString } from '@wordpress/rich-text';
import type { RichTextValue } from '@wordpress/rich-text';

/**
 * A robust way to retain selection position through various
 * transforms is to insert a special character at the position and
 * then recover it.
 */
export const START_OF_SELECTED_AREA = '\u0086';

/**
 * Retrieve the block attribute that contains the selection position.
 *
 * @param blockAttributes Block attributes.
 * @return The name of the block attribute that was previously selected.
 */
export function retrieveSelectedAttribute(
	blockAttributes: Record< string, unknown > | null | undefined
) {
	if ( ! blockAttributes ) {
		return;
	}

	return Object.keys( blockAttributes ).find( ( name ) => {
		const value = blockAttributes[ name ];
		return (
			( typeof value === 'string' || value instanceof RichTextData ) &&
			// To do: refactor this to use rich text's selection instead, so we
			// no longer have to use on this hack inserting a special character.
			value.toString().indexOf( START_OF_SELECTED_AREA ) !== -1
		);
	} );
}

/**
 * Convert a rich text value to the type its block attribute stores: a
 * `RichTextData` instance for a `rich-text` attribute, and an HTML string
 * otherwise. This matches what `createBlock` stores, so a block's rich text
 * attribute keeps one type whichever way the block was made or edited.
 *
 * @param blockName    The block name.
 * @param attributeKey The attribute key.
 * @param value        The rich text value.
 * @return The attribute value.
 */
export function toRichTextAttributeValue(
	blockName: string,
	attributeKey: string,
	value: RichTextValue
): RichTextData | string {
	const definition = getBlockType( blockName )?.attributes?.[ attributeKey ];
	return definition?.type === 'rich-text'
		? new RichTextData( value )
		: toHTMLString( { value } );
}

type BlockTypeWithAttributes = {
	attributes: Record< string, { source?: string } >;
};

export function findRichTextAttributeKey( blockType: BlockTypeWithAttributes ) {
	for ( const [ key, value ] of Object.entries( blockType.attributes ) ) {
		if ( value.source === 'rich-text' || value.source === 'html' ) {
			return key;
		}
	}
	return undefined;
}
