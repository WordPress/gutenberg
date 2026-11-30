import { createBlock } from '@wordpress/blocks';
import type { Block, BlockConfiguration } from '@wordpress/blocks';
import { create, join, toHTMLString } from '@wordpress/rich-text';
import type { PullQuoteAttributes } from './types';

const transforms: BlockConfiguration[ 'transforms' ] = {
	from: [
		{
			type: 'block',
			isMultiBlock: true,
			blocks: [ 'core/paragraph' ],
			transform: ( attributes ) => {
				const typedAttributes = attributes as Array< {
					content?: string;
				} > & {
					anchor?: string;
				};
				return createBlock( 'core/pullquote', {
					value: toHTMLString( {
						value: join(
							typedAttributes.map( ( { content } ) =>
								create( { html: content } )
							),
							'\n'
						),
					} ),
					anchor: typedAttributes.anchor,
				} );
			},
		},
		{
			type: 'block',
			blocks: [ 'core/heading' ],
			transform: ( attributes ) => {
				const { content, anchor } = attributes as {
					content?: string;
					anchor?: string;
				};
				return createBlock( 'core/pullquote', {
					value: content,
					anchor,
				} );
			},
		},
	],
	to: [
		{
			type: 'block',
			blocks: [ 'core/paragraph' ],
			transform: ( attributes ) => {
				const { value, citation } = attributes as PullQuoteAttributes;
				const paragraphs: Block[] = [];
				if ( value ) {
					paragraphs.push(
						createBlock( 'core/paragraph', {
							content: value,
						} )
					);
				}
				if ( citation ) {
					paragraphs.push(
						createBlock( 'core/paragraph', {
							content: citation,
						} )
					);
				}
				if ( paragraphs.length === 0 ) {
					return createBlock( 'core/paragraph', {
						content: '',
					} );
				}
				return paragraphs;
			},
		},
		{
			type: 'block',
			blocks: [ 'core/heading' ],
			transform: ( attributes ) => {
				const { value, citation } = attributes as PullQuoteAttributes;
				// If there is no pullquote content, use the citation as the
				// content of the resulting heading. A nonexistent citation
				// will result in an empty heading.
				if ( ! value ) {
					return createBlock( 'core/heading', {
						content: citation,
					} );
				}
				const headingBlock = createBlock( 'core/heading', {
					content: value,
				} );
				if ( ! citation ) {
					return headingBlock;
				}
				return [
					headingBlock,
					createBlock( 'core/heading', {
						content: citation,
					} ),
				];
			},
		},
	],
};

export default transforms;
