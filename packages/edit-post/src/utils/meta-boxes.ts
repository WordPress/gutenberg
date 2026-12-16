/**
 * Function returning the current Meta Boxes DOM Node in the editor
 * whether the meta box area is opened or not.
 * If the MetaBox Area is visible returns it, and returns the original container instead.
 *
 * @param location Meta Box location.
 *
 * @return The meta box container element, or null.
 */
export const getMetaBoxContainer = ( location: string ) => {
	const area = document.querySelector(
		`.edit-post-meta-boxes-area.is-${ location } .metabox-location-${ location }`
	);
	if ( area ) {
		return area;
	}

	return document.querySelector( '#metaboxes .metabox-location-' + location );
};
