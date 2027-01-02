import clsx from 'clsx';
import { getDimensionsClassesAndStyles } from '@wordpress/block-editor';
import type { MediaTextAttributes } from './types';

type MediaTextStyle = MediaTextAttributes[ 'style' ];

function isOriginalAspectRatio( style: MediaTextStyle ) {
	return (
		`${ style?.dimensions?.aspectRatio ?? '' }`.trim().toLowerCase() ===
		'auto'
	);
}

function hasExplicitAspectRatio( style: MediaTextStyle ) {
	return (
		!! style?.dimensions?.aspectRatio && ! isOriginalAspectRatio( style )
	);
}

/**
 * Whether a viewport state, such as `@mobile`, sets an explicit aspect ratio.
 *
 * @param style The block's style attribute.
 * @return Whether any viewport state has a ratio.
 */
function hasViewportAspectRatio( style: MediaTextStyle ) {
	return Object.entries( style ?? {} ).some(
		( [ key, value ] ) =>
			key.startsWith( '@' ) &&
			hasExplicitAspectRatio( value as MediaTextStyle )
	);
}

/**
 * Returns the CSS class and inline style for the media's aspect ratio.
 *
 * Only the aspect ratio applies to the media. The block's other dimensions,
 * such as its minimum height, stay on the block wrapper.
 *
 * @param attributes       The block attributes.
 * @param attributes.style The block's style attribute.
 * @return The class and inline style to add to the media.
 */
export function getMediaAspectRatioProps( {
	style,
}: Pick< MediaTextAttributes, 'style' > ) {
	return getDimensionsClassesAndStyles( {
		style: {
			dimensions: {
				// An inline `aspect-ratio: auto` would discard the ratio the
				// browser takes from the image's `width` and `height`, which
				// lazy loaded images rely on for their size. A number would be
				// saved with a `px` unit, so the ratio is always a string.
				aspectRatio: hasExplicitAspectRatio( style )
					? String( style?.dimensions?.aspectRatio )
					: undefined,
			},
		},
	} );
}

/**
 * Describes how aspect ratios apply to the block's media.
 *
 * Ratios from Global Styles and from viewport states only reach media with the
 * `is-aspect-ratio-aware` class. "Original" opts out by leaving the class off,
 * unless a viewport state sets a ratio. The media then needs the class, so
 * `has-original-aspect-ratio` keeps the Global Styles ratio off it instead.
 *
 * @param attributes       The block attributes.
 * @param attributes.style The block's style attribute.
 * @return The media wrapper's classes, whether they make the media aspect ratio
 *         aware, and whether a ratio from Global Styles can apply to it.
 */
export function getMediaAspectRatioSupport( {
	style,
}: Pick< MediaTextAttributes, 'style' > ) {
	const isOriginal = isOriginalAspectRatio( style );
	const isAware = ! isOriginal || hasViewportAspectRatio( style );

	return {
		className: clsx( {
			'is-aspect-ratio-aware': isAware,
			'has-original-aspect-ratio': isAware && isOriginal,
		} ),
		isAware,
		canInherit: ! isOriginal && ! hasExplicitAspectRatio( style ),
	};
}
