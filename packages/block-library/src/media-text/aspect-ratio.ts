import { getDimensionsClassesAndStyles } from '@wordpress/block-editor';
import type { MediaTextAttributes } from './types';

type MediaTextStyle = MediaTextAttributes[ 'style' ];

function isOriginalAspectRatio( aspectRatio: unknown ) {
	return `${ aspectRatio ?? '' }`.trim().toLowerCase() === 'auto';
}

function hasExplicitAspectRatio( style: MediaTextStyle ) {
	const aspectRatio = style?.dimensions?.aspectRatio;
	return !! aspectRatio && ! isOriginalAspectRatio( aspectRatio );
}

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
	const aspectRatio = attributes.style?.dimensions?.aspectRatio;

	return getDimensionsClassesAndStyles( {
		style: {
			dimensions: {
				// An inline `aspect-ratio: auto` would discard the ratio the
				// browser takes from the image's `width` and `height`, which
				// lazy loaded images rely on for their size.
				aspectRatio: isOriginalAspectRatio( aspectRatio )
					? undefined
					: aspectRatio,
			},
		},
	} );
}

/**
 * Whether the media gets the `is-aspect-ratio-aware` class, which ratios from
 * Global Styles and from viewport states are scoped to.
 *
 * @param attributes The block attributes.
 * @return Whether the media is aspect ratio aware.
 */
export function isMediaAspectRatioAware( attributes: MediaTextAttributes ) {
	const { isAspectRatioAware, style } = attributes;

	// A ratio set for one viewport only, such as `@mobile`, needs the class too.
	const hasViewportAspectRatio = Object.entries( style ?? {} ).some(
		( [ key, value ] ) =>
			key.startsWith( '@' ) &&
			hasExplicitAspectRatio( value as MediaTextStyle )
	);
	if ( hasExplicitAspectRatio( style ) || hasViewportAspectRatio ) {
		return true;
	}

	// "Original" opts out of a ratio from Global Styles.
	if ( isOriginalAspectRatio( style?.dimensions?.aspectRatio ) ) {
		return false;
	}

	return !! isAspectRatioAware;
}
