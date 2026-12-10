import { getUpdatedLinkTargetSettings } from '../image/utils';
import { LINK_DESTINATION_NONE as IMAGE_LINK_DESTINATION_NONE } from '../image/constants';
import { LINK_DESTINATION_LIGHTBOX } from './constants';
import { getHrefAndDestination } from './utils';
import type {
	GalleryAttributes,
	GalleryImageBlockAttributes,
	GalleryMedia,
} from './types';

export function defaultColumnsNumber( imageCount?: number ): number {
	return imageCount ? Math.min( 3, imageCount ) : 3;
}

/**
 * Whether a value is a plain object (and not an array).
 *
 * @param value The value to check.
 * @return Whether the value is a plain object.
 */
export function isObject( value: unknown ): value is Record< string, unknown > {
	return !! value && typeof value === 'object' && ! Array.isArray( value );
}

/**
 * Whether the Gallery should use its default Flex layout behavior.
 *
 * Gallery blocks created before layout variations existed do not have an
 * explicit layout attribute. Treat missing and malformed layout data as Flex
 * so existing galleries keep their current appearance.
 *
 * @param layout The Gallery layout attribute.
 * @return Whether the Gallery uses its Flex layout.
 */
export function isGalleryFlexLayout( layout?: unknown ): boolean {
	const layoutType = isObject( layout ) ? layout.type : undefined;

	return (
		typeof layoutType !== 'string' ||
		layoutType === '' ||
		layoutType === 'flex'
	);
}

export const pickRelevantMediaFiles = (
	image: GalleryMedia | undefined,
	sizeSlug = 'large'
) => {
	const imageProps: Record< string, unknown > = Object.fromEntries(
		Object.entries( image ?? {} ).filter( ( [ key ] ) =>
			[ 'alt', 'id', 'link' ].includes( key )
		)
	);

	imageProps.url =
		image?.sizes?.[ sizeSlug ]?.url ||
		image?.media_details?.sizes?.[ sizeSlug ]?.source_url ||
		image?.url ||
		image?.source_url;
	const fullUrl =
		image?.sizes?.full?.url ||
		image?.media_details?.sizes?.full?.source_url;
	if ( fullUrl ) {
		imageProps.fullUrl = fullUrl;
	}
	return imageProps;
};

/**
 * Returns the image attributes for a gallery aspect ratio.
 *
 * @param aspectRatio The gallery aspect ratio.
 * @return The `aspectRatio` and `scale` attributes.
 */
export function getAspectRatioAttributes( aspectRatio?: string ) {
	const hasAspectRatio = !! aspectRatio && aspectRatio !== 'auto';
	return {
		aspectRatio: hasAspectRatio ? aspectRatio : undefined,
		scale: hasAspectRatio ? 'cover' : undefined,
	};
}

/**
 * Returns the attributes that apply the gallery settings to an added image.
 *
 * @param gallery    The gallery attributes, with the resolved `linkTo`.
 * @param attributes The image block attributes.
 * @param media      The image attachment.
 * @return The attributes to set on the image block.
 */
export function getImageAttributes(
	gallery: GalleryAttributes,
	attributes: GalleryImageBlockAttributes,
	media?: GalleryMedia
) {
	// An image transformed from an image block keeps its own link target.
	const linkTargetAttributes =
		attributes.linkTarget || attributes.rel
			? { linkTarget: attributes.linkTarget, rel: attributes.rel }
			: getUpdatedLinkTargetSettings(
					gallery.linkTarget,
					gallery as { rel?: string }
				);

	// A gallery that links to the lightbox sets the `none` destination on its
	// images, so it can't tell an image's own choice from the gallery's own
	// setting. Leaving it out keeps the lightbox when an image gets its
	// attachment, for example once an external image is uploaded.
	const imageDestination =
		gallery.linkTo === LINK_DESTINATION_LIGHTBOX &&
		attributes.linkDestination === IMAGE_LINK_DESTINATION_NONE
			? undefined
			: attributes.linkDestination;

	return {
		...pickRelevantMediaFiles( media, gallery.sizeSlug ),
		...getHrefAndDestination( media, gallery.linkTo, imageDestination ),
		...linkTargetAttributes,
		className: attributes.className || undefined,
		sizeSlug: gallery.sizeSlug,
		caption:
			attributes.caption!.length > 0
				? attributes.caption
				: media!.caption?.raw,
		alt: attributes.alt || media!.alt_text,
		...getAspectRatioAttributes( gallery.aspectRatio ),
	};
}
