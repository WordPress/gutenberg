import { createBlock } from '@wordpress/blocks';
import { __unstableCreateElement as createElement } from '@wordpress/rich-text';
import { getTransformedAttributes } from '../utils/get-transformed-attributes';
import type { BlockModule } from '../utils/types';
import type { ButtonsAttributes, ParagraphTransformAttributes } from './types';

const transforms = {
	from: [
		{
			type: 'block',
			isMultiBlock: true,
			blocks: [ 'core/button' ],
			transform: ( buttons: Record< string, unknown >[] ) =>
				// Creates the buttons block.
				createBlock(
					'core/buttons',
					{},
					// Loop the selected buttons.
					buttons.map( ( attributes ) =>
						// Create singular button in the buttons block.
						createBlock( 'core/button', attributes )
					)
				),
		},
		{
			type: 'block',
			isMultiBlock: true,
			blocks: [ 'core/paragraph' ],
			transform: ( buttons: ParagraphTransformAttributes[] ) =>
				// Creates the buttons block.
				createBlock(
					'core/buttons',
					{},
					// Loop the selected buttons.
					buttons.map( ( attributes ) => {
						const { content } = attributes;
						const element = createElement( document, content! );
						// Remove any HTML tags.
						const text = element.innerText || '';
						// Get first url.
						const link = element.querySelector( 'a' );
						const url = link?.getAttribute( 'href' );
						// Create singular button in the buttons block.
						return createBlock( 'core/button', {
							...attributes,
							...getTransformedAttributes(
								attributes,
								'core/button',
								( { content: contentBinding } ) => ( {
									text: contentBinding,
								} )
							),
							text,
							url,
						} );
					} )
				),
			isMatch: ( paragraphs: ParagraphTransformAttributes[] ) => {
				return paragraphs.every( ( attributes ) => {
					const element = createElement(
						document,
						attributes.content!
					);
					// Converting to plain text would discard the footnote.
					if ( element.querySelector( 'sup[data-fn]' ) ) {
						return false;
					}
					const text = element.innerText || '';
					const links = element.querySelectorAll( 'a' );
					return text.length <= 30 && links.length <= 1;
				} );
			},
		},
	],
};

export default transforms as unknown as NonNullable<
	BlockModule< ButtonsAttributes >[ 'settings' ]
>[ 'transforms' ];
