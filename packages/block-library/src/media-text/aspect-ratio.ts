import { getDimensionsClassesAndStyles } from '@wordpress/block-editor';
import type { MediaTextAttributes } from './types';

/**
 * Returns the CSS class and inline style for the media's aspect ratio.
 *
 * Only the aspect ratio applies to the media. The block's other dimensions,
 * such as its minimum height, stay on the block wrapper.
 *
 * @param attributes The block attributes.
 * @return The class and inline style to add to the media.
 */
export function getMediaAspectRatioProps( attributes: MediaTextAttributes ) {
	return getDimensionsClassesAndStyles( {
		style: {
			dimensions: {
				aspectRatio: attributes.style?.dimensions?.aspectRatio,
			},
		},
	} );
}
