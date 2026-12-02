import { prependHTTPS } from '@wordpress/url';
import { NEW_TAB_REL, NEW_TAB_TARGET, NOFOLLOW_REL } from './constants';
import type { UpdatedLinkAttributesOptions } from './types';

/**
 * Updates the link attributes.
 *
 * @param attributes               The current block attributes.
 * @param attributes.rel           The current link rel attribute.
 * @param attributes.url           The current link url.
 * @param attributes.opensInNewTab Whether the link should open in a new window.
 * @param attributes.nofollow      Whether the link should be marked as nofollow.
 */
export function getUpdatedLinkAttributes( {
	rel = '',
	url = '',
	opensInNewTab,
	nofollow,
}: UpdatedLinkAttributesOptions ) {
	let newLinkTarget: string | undefined;
	// Since `rel` is editable attribute, we need to check for existing values and proceed accordingly.
	let updatedRel = rel;

	if ( opensInNewTab ) {
		newLinkTarget = NEW_TAB_TARGET;
	} else {
		const relRegex = new RegExp( `\\b${ NEW_TAB_REL }\\s*`, 'g' );
		updatedRel = updatedRel?.replace( relRegex, '' ).trim();
	}

	if ( nofollow ) {
		updatedRel = updatedRel?.includes( NOFOLLOW_REL )
			? updatedRel
			: ( updatedRel + ` ${ NOFOLLOW_REL }` ).trim();
	} else {
		const relRegex = new RegExp( `\\b${ NOFOLLOW_REL }\\s*`, 'g' );
		updatedRel = updatedRel?.replace( relRegex, '' ).trim();
	}

	return {
		url: prependHTTPS( url! ),
		linkTarget: newLinkTarget,
		rel: updatedRel || undefined,
	};
}
