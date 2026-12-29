import { createBlock, getBlockContent } from '@wordpress/blocks';
import type { Block, BlockType } from '@wordpress/blocks';
import {
	__unstableCreateElement as createElement,
	create,
	toHTMLString,
} from '@wordpress/rich-text';
import type { RichTextData } from '@wordpress/rich-text';
import { getTransformedAttributes } from '../utils/get-transformed-attributes';
import type { CodeAttributes } from './types';

/**
 * Strips a wrapping `<code>` element when it is the only non-whitespace
 * content of a paragraph, to avoid double `<code>` tags in a code block.
 *
 * @param content The paragraph content attribute.
 * @return The content without a redundant outer `<code>` element.
 */
function stripOuterCodeTag(
	content?: string | RichTextData
): string | RichTextData | undefined {
	if ( ! content || typeof document === 'undefined' ) {
		return content;
	}

	const element = createElement( document, String( content ) );
	const meaningfulNodes = Array.from( element.childNodes ).filter(
		( node ) =>
			node.nodeType !== node.TEXT_NODE || node.textContent?.trim() !== ''
	);

	if (
		meaningfulNodes.length === 1 &&
		meaningfulNodes[ 0 ].nodeName === 'CODE'
	) {
		return ( meaningfulNodes[ 0 ] as Element ).innerHTML;
	}

	return content;
}

const transforms = {
	from: [
		{
			type: 'input',
			regExp: /^```$/,
			transform: () => createBlock( 'core/code' ),
		},
		{
			type: 'block',
			blocks: [ 'core/paragraph' ],
			transform: ( attributes: Record< string, unknown > ) => {
				const { content } = attributes as {
					content?: string | RichTextData;
				};
				return createBlock( 'core/code', {
					...attributes,
					...getTransformedAttributes( attributes, 'core/code' ),
					content: stripOuterCodeTag( content ),
				} );
			},
		},
		{
			type: 'block',
			blocks: [ 'core/html' ],
			__experimentalConvert( block: Block ) {
				const { attributes } = block;
				return createBlock( 'core/code', {
					...attributes,
					...getTransformedAttributes( attributes, 'core/code' ),
					// The HTML is plain text (with plain line breaks), so
					// convert it to rich text.
					content: toHTMLString( {
						value: create( { text: getBlockContent( block ) } ),
					} ),
				} );
			},
		},
		{
			type: 'raw',
			isMatch: ( node: Node ) =>
				node.nodeName === 'PRE' &&
				( node as Element ).children.length === 1 &&
				node.firstChild!.nodeName === 'CODE',
			schema: {
				pre: {
					children: {
						code: {
							children: {
								'#text': {},
							},
						},
					},
				},
			},
		},
	],
	to: [
		{
			type: 'block',
			blocks: [ 'core/paragraph' ],
			transform: ( attributes: Record< string, unknown > ) => {
				const { content } = attributes as { content?: string };
				return createBlock( 'core/paragraph', {
					...getTransformedAttributes( attributes, 'core/paragraph' ),
					content,
				} );
			},
		},
	],
};

export default transforms as BlockType< CodeAttributes >[ 'transforms' ];
