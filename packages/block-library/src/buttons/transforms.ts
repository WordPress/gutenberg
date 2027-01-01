import { createBlock } from '@wordpress/blocks';
import { isRTL } from '@wordpress/i18n';
import { __unstableCreateElement as createElement } from '@wordpress/rich-text';
import { getTransformedAttributes } from '../utils/get-transformed-attributes';
import type { BlockModule } from '../utils/types';
import type {
	ButtonsAttributes,
	ButtonTransformAttributes,
	ParagraphTransformAttributes,
} from './types';

// Buttons that had their own alignment keep it as a class name. See
// `migrateAlign` in the deprecations of the Button block.
const ALIGN_CLASS_REGEX = /(^|\s)align(left|center|right)(?!\S)/;

/**
 * Returns the justification that keeps an old button in its place. The class
 * name is a physical side, while the justification follows the text direction.
 *
 * @param className The class names of the button.
 * @return The justification, or undefined if the button has no alignment.
 */
function getJustification( className?: string ) {
	const alignment = className?.match( ALIGN_CLASS_REGEX )?.[ 2 ];
	if ( ! alignment || alignment === 'center' || ! isRTL() ) {
		return alignment;
	}
	return alignment === 'left' ? 'right' : 'left';
}

const transforms = {
	from: [
		{
			type: 'block',
			isMultiBlock: true,
			blocks: [ 'core/button' ],
			transform: ( buttons: ButtonTransformAttributes[] ) => {
				const [ justification, ...otherJustifications ] = buttons.map(
					( { className } ) => getJustification( className )
				);
				// The buttons share a row, so they can only keep an alignment
				// that all of them have.
				const justifyContent = otherJustifications.every(
					( otherJustification ) =>
						otherJustification === justification
				)
					? justification
					: undefined;

				// Creates the buttons block.
				return createBlock(
					'core/buttons',
					justifyContent
						? { layout: { type: 'flex', justifyContent } }
						: {},
					// Loop the selected buttons.
					buttons.map( ( attributes ) =>
						// Create singular button in the buttons block.
						createBlock( 'core/button', {
							...attributes,
							className:
								attributes.className
									?.replace( ALIGN_CLASS_REGEX, '' )
									.trim() || undefined,
						} )
					)
				);
			},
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
						// Get the link settings.
						const link = element.querySelector( 'a' );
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
							url: link?.getAttribute( 'href' ),
							linkTarget:
								link?.getAttribute( 'target' ) ?? undefined,
							rel: link?.getAttribute( 'rel' ) ?? undefined,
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

export default transforms as NonNullable<
	BlockModule< ButtonsAttributes >[ 'settings' ]
>[ 'transforms' ];
