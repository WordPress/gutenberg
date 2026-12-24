/**
 * An image can carry motion that the image itself cannot store: an animated
 * GIF converted for the front end, or a HEIC/HEIF image sequence — an Apple
 * Live Photo or Android burst — whose still frame became the attachment.
 *
 * In both cases the motion is uploaded as a video *companion file* of the
 * image attachment rather than as a second media library item, and recorded by
 * basename in `media_details.animated_video` (plus `animated_video_poster` for
 * a GIF, which needs a still frame generated for it; a sequence's attachment
 * is already its own first frame).
 *
 * These helpers turn a resolved attachment record into the URLs a Video block
 * needs, so the GIF transform and the Live photo conversion agree on how a
 * companion is found and addressed.
 */

import type { ImageAttributes } from '../image/types';

/** Image block attributes the Video block has no equivalent for. */
const IMAGE_ONLY_ATTRIBUTES = [
	'alt',
	'isDecorative',
	'title',
	'width',
	'height',
	'aspectRatio',
	'scale',
	'focalPoint',
	'lightbox',
	'captionPosition',
	'borderColor',
];

type CarriedAttributes = {
	align?: string;
	anchor?: string;
	className?: string;
	style?: { spacing?: { margin?: string | Record< string, string > } };
};

type AttachmentRecord = {
	source_url?: string;
	mime_type?: string;
	media_details?: {
		animated_video?: string;
		animated_video_poster?: string;
		width?: number;
		height?: number;
	};
};

/**
 * Returns the subset of Image block attributes to carry over when converting
 * to the Video block that plays its motion companion.
 *
 * The conversion swaps one block for another via `createBlock`, which would
 * otherwise drop everything the author set on the original block. This carries
 * the attributes both blocks support: block alignment, the HTML anchor, custom
 * class names, and margin spacing.
 *
 * Image-only attributes such as links (`href`/`linkDestination`), sizing
 * (`sizeSlug`/`scale`), and `border`/`shadow` styles are intentionally not
 * carried: the Video block has no equivalent, so copying them would leave
 * attributes the target block cannot represent.
 *
 * @param attributes Source block attributes.
 * @return Attributes to spread into the converted block.
 */
export function getCarriedMotionConversionAttributes(
	attributes: CarriedAttributes & Record< string, unknown >
): CarriedAttributes {
	const { align, anchor, className, style } = attributes;
	const margin = style?.spacing?.margin;

	return {
		...( align && { align } ),
		...( anchor && { anchor } ),
		...( className && { className } ),
		...( margin && { style: { spacing: { margin } } } ),
	};
}

/**
 * Whether an Image block has settings that converting it to a Video block would
 * drop, such as alternative text, a link, a crop or a border.
 *
 * A link the site adds to every image does not count, as the author did not
 * choose it for this one.
 *
 * @param attributes Image block attributes.
 * @return Whether converting the block would lose something.
 */
export function hasImageOnlySettings(
	attributes: Partial< ImageAttributes >
): boolean {
	const { style, metadata, linkDestination } = attributes;
	return (
		IMAGE_ONLY_ATTRIBUTES.some( ( name ) => !! attributes[ name ] ) ||
		linkDestination === 'custom' ||
		!! metadata?.bindings ||
		// Margin, the only spacing an image supports, is carried over.
		Object.entries( style ?? {} ).some(
			( [ name, value ] ) => name !== 'spacing' && value !== undefined
		)
	);
}

/**
 * Reads an attachment record's motion companion.
 *
 * @param record Resolved attachment record.
 * @return Absolute `src`/`poster` URLs and the image's intrinsic
 *         `width`/`height`, or `null` when there is no companion.
 */
export function getMotionCompanion( record?: AttachmentRecord | null ): {
	src: string;
	poster: string;
	width?: number;
	height?: number;
} | null {
	const details = record?.media_details;
	if ( ! details?.animated_video || ! record?.source_url ) {
		return null;
	}

	// Companion files are sideloaded next to the image, so they share its
	// directory; build their URLs from the image's own source URL.
	const dir = record.source_url.slice(
		0,
		record.source_url.lastIndexOf( '/' ) + 1
	);

	return {
		src: dir + details.animated_video,
		/*
		 * A GIF gets a generated first-frame poster; a converted sequence has
		 * none, because the attachment it belongs to is that first frame.
		 */
		poster: details.animated_video_poster
			? dir + details.animated_video_poster
			: record.source_url,
		width: details.width,
		height: details.height,
	};
}

/**
 * Whether an attachment is a converted image sequence rather than a GIF.
 *
 * Both kinds carry the same companion metadata, so the parent's own type is
 * what tells them apart: a GIF stays a GIF, while a sequence was replaced by a
 * still frame in whatever format the editor produced.
 *
 * @param record Resolved attachment record.
 * @return Whether the record describes a converted image sequence.
 */
export function isConvertedImageSequence(
	record?: AttachmentRecord | null
): boolean {
	return (
		!! record?.media_details?.animated_video &&
		record?.mime_type !== 'image/gif'
	);
}
