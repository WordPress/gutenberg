import { __ } from '@wordpress/i18n';
import { decodeEntities } from '@wordpress/html-entities';
import type {
	MediaTrack,
	MediaTrackImage,
	TrackAttributes,
	TrackImageAttributes,
} from './types';

function getMediaUrl( media?: MediaTrack | MediaTrackImage ) {
	return media?.url ?? media?.source_url;
}

function getMediaTitle( media?: MediaTrack ) {
	const title = media?.title;

	if ( title === undefined ) {
		return undefined;
	}

	if ( typeof title === 'string' ) {
		return title;
	}

	return decodeEntities( title?.raw || title?.rendered || '' );
}

/**
 * Transform media library image data into track image attributes.
 *
 * @param image - Image object from the media library.
 * @return Track image attributes for the playlist-track block.
 */
export function getTrackImageAttributes(
	image?: MediaTrackImage
): TrackImageAttributes {
	const imageSrc = image?.src ?? getMediaUrl( image );

	// Prevent using the default media attachment icon as the track image.
	if ( imageSrc?.endsWith( '/images/media/audio.svg' ) ) {
		return {
			image: '',
			imageAlt: '',
		};
	}

	return {
		// Note: Image is not available when a new track is uploaded.
		image: imageSrc,
		imageAlt: imageSrc ? image?.alt || image?.alt_text || '' : undefined,
	};
}

interface TitledTrack {
	attributes: { title?: string };
}

function compareTrackTitles( a: TitledTrack, b: TitledTrack, order: string ) {
	const titleA = a.attributes.title || '';
	const titleB = b.attributes.title || '';

	return order === 'asc'
		? titleA.localeCompare( titleB )
		: titleB.localeCompare( titleA );
}

/**
 * Sort tracks by title.
 *
 * @param tracks - Track blocks to sort.
 * @param order  - `asc` for A to Z, anything else for Z to A.
 * @return A sorted copy of the tracks.
 */
export function sortTracksByTitle< T extends TitledTrack >(
	tracks: T[],
	order: string
): T[] {
	return tracks.toSorted( ( a, b ) => compareTrackTitles( a, b, order ) );
}

/**
 * Check whether tracks are sorted by title.
 *
 * @param tracks - Track blocks to check.
 * @param order  - `asc` for A to Z, anything else for Z to A.
 * @return Whether the tracks are in that order.
 */
export function isSortedByTitle( tracks: TitledTrack[], order: string ) {
	return tracks.every(
		( track, index ) =>
			index === 0 ||
			compareTrackTitles( tracks[ index - 1 ], track, order ) <= 0
	);
}

/**
 * Transform media library data into track block attributes.
 *
 * @param media - Media object from the media library.
 * @return Track attributes for the playlist-track block.
 */
export function getTrackAttributes( media: MediaTrack ): TrackAttributes {
	const mediaUrl = getMediaUrl( media );

	return {
		id: media.id || mediaUrl, // Attachment ID or URL.
		src: mediaUrl,
		title: getMediaTitle( media ),
		artist:
			media.artist ||
			media?.meta?.artist ||
			media?.media_details?.artist ||
			__( 'Unknown artist' ),
		album:
			media.album ||
			media?.meta?.album ||
			media?.media_details?.album ||
			__( 'Unknown album' ),
		length: media?.fileLength || media?.media_details?.length_formatted,
		...getTrackImageAttributes( media?.image ),
	};
}
