import { createBlock, getBlockContent } from '@wordpress/blocks';
import type { Block, BlockType } from '@wordpress/blocks';
import { create, toHTMLString } from '@wordpress/rich-text';
import { getTransformedAttributes } from '../utils/get-transformed-attributes';
import { normalizeSourceNewlines } from '../utils/normalize-source-newlines';
import type { CodeAttributes } from './types';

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
				const { content } = attributes as { content?: string };
				return createBlock( 'core/code', {
					...attributes,
					...getTransformedAttributes( attributes, 'core/code' ),
					content: normalizeSourceNewlines( content ),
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
