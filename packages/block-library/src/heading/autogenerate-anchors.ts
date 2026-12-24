import { cleanForSlug } from '@wordpress/url';

/**
 * Object map tracking anchors.
 */
const anchors: Record< string, string | null | undefined > = {};

/**
 * Returns the text without markup.
 *
 * @param text The text.
 *
 * @return The text without markup.
 */
const getTextWithoutMarkup = ( text: string ): string => {
	const dummyElement = document.createElement( 'div' );
	dummyElement.innerHTML = text;
	// Inline math keeps its LaTeX source in a MathML annotation, which
	// browsers don't display, so leave it out of the anchor. Leave out
	// footnote numbers too, which aren't part of the heading text.
	dummyElement
		.querySelectorAll( 'annotation, sup[data-fn]' )
		.forEach( ( element ) => element.remove() );
	return dummyElement.innerText;
};

/**
 * Get the slug from the content.
 *
 * @param content The block content.
 *
 * @return Returns the slug.
 */
const getSlug = ( content: string ): string =>
	cleanForSlug( getTextWithoutMarkup( content ) );

/**
 * Generate the anchor for a heading.
 *
 * @param clientId The block ID.
 * @param content  The block content.
 *
 * @return Return the heading anchor.
 */
export const generateAnchor = (
	clientId: string,
	content: string
): string | null => {
	const slug = getSlug( content );
	// If slug is empty, then return null.
	// Returning null instead of an empty string allows us to check again when the content changes.
	if ( '' === slug ) {
		return null;
	}

	delete anchors[ clientId ];

	let anchor = slug;
	let i = 0;

	// If the anchor already exists in another heading, append -i.
	while ( Object.values( anchors ).includes( anchor ) ) {
		i += 1;
		anchor = slug + '-' + i;
	}

	return anchor;
};

/**
 * Set the anchor for a heading.
 *
 * @param clientId The block ID.
 * @param anchor   The block anchor.
 */
export const setAnchor = ( clientId: string, anchor?: string | null ): void => {
	anchors[ clientId ] = anchor;
};
