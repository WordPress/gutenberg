import { colord, extend } from 'colord';
import type { RgbaColor } from 'colord';
import namesPlugin from 'colord/plugins/names';
import { FastAverageColor } from 'fast-average-color';
import memoize from 'memize';
import { applyFilters } from '@wordpress/hooks';

extend( [ namesPlugin ] );

/**
 * Fallback color when the average color can't be computed. The image may be
 * rendering as transparent, and most sites have a light color background.
 */
export const DEFAULT_BACKGROUND_COLOR = '#FFF';

/**
 * Default dim color specified in style.css.
 */
export const DEFAULT_OVERLAY_COLOR = '#000';

/**
 * Performs a Porter Duff composite source over operation on two rgba colors.
 *
 * @see {@link https://www.w3.org/TR/compositing-1/#porterduffcompositingoperators_srcover}
 *
 * @param source Source color.
 * @param dest   Destination color.
 *
 * @return Composite color.
 */
export function compositeSourceOver(
	source: RgbaColor,
	dest: RgbaColor
): RgbaColor {
	return {
		r: source.r * source.a + dest.r * dest.a * ( 1 - source.a ),
		g: source.g * source.a + dest.g * dest.a * ( 1 - source.a ),
		b: source.b * source.a + dest.b * dest.a * ( 1 - source.a ),
		a: source.a + dest.a * ( 1 - source.a ),
	};
}

let fastAverageColor: FastAverageColor | undefined;

/**
 * Retrieves the FastAverageColor singleton.
 *
 * @return The FastAverageColor singleton.
 */
export function retrieveFastAverageColor(): FastAverageColor {
	if ( ! fastAverageColor ) {
		fastAverageColor = new FastAverageColor();
	}
	return fastAverageColor;
}

/**
 * Computes the average color of an image.
 *
 * @param url The url of the image.
 *
 * @return Promise of an average color as a hex string.
 */
export const getMediaColor = memoize(
	async ( url?: string ): Promise< string > => {
		if ( ! url ) {
			return DEFAULT_BACKGROUND_COLOR;
		}

		// making the default color rgb for compat with FAC
		const { r, g, b, a } = colord( DEFAULT_BACKGROUND_COLOR ).toRgb();

		try {
			const imgCrossOrigin = applyFilters(
				'media.crossOrigin',
				undefined,
				url
			) as 'anonymous' | 'use-credentials' | undefined;
			const color = await retrieveFastAverageColor().getColorAsync( url, {
				// The default color is white, which is the color
				// that is returned if there's an error.
				// colord returns alpga 0-1, FAC needs 0-255
				defaultColor: [ r, g, b, a * 255 ],
				// Errors that come up don't reject the promise,
				// so error logging has to be silenced
				// with this option.
				silent: process.env.NODE_ENV === 'production',
				crossOrigin: imgCrossOrigin,
			} );
			return color.hex;
		} catch {
			// If there's an error return the fallback color.
			return DEFAULT_BACKGROUND_COLOR;
		}
	}
);

/**
 * Samples a decoded video frame, including videos rendered in the editor iframe.
 * The sample can be unavailable for cross-origin videos.
 *
 * @param video The video background.
 */
export function getVideoFrameColor(
	video: HTMLVideoElement
): string | undefined {
	const canvas = document.createElement( 'canvas' );
	canvas.width = 32;
	canvas.height = 32;
	const context = canvas.getContext( '2d' );
	if ( ! context ) {
		return undefined;
	}

	try {
		context.drawImage( video, 0, 0, canvas.width, canvas.height );
		const { data } = context.getImageData(
			0,
			0,
			canvas.width,
			canvas.height
		);
		const [ r, g, b, a ] =
			retrieveFastAverageColor().getColorFromArray4( data );
		// A frame that isn't drawable yet leaves the canvas transparent.
		return a ? colord( { r, g, b } ).toHex() : undefined;
	} catch {
		// The video may not allow its pixels to be read.
		return undefined;
	}
}

/**
 * Computes if the color combination of the overlay and background color is dark.
 *
 * @param dimRatio        Opacity of the overlay between 0 and 100.
 * @param overlayColor    CSS color string for the overlay.
 * @param backgroundColor CSS color string for the background.
 *
 * @return true if the color combination composite result is dark.
 */
export function compositeIsDark(
	dimRatio: number | undefined,
	overlayColor: string | undefined,
	backgroundColor: string
): boolean {
	// Opacity doesn't matter if you're overlaying the same color on top of itself.
	// And background doesn't matter when overlay is fully opaque.
	if ( overlayColor === backgroundColor || dimRatio === 100 ) {
		return colord( overlayColor! ).isDark();
	}
	const overlay = colord( overlayColor! )
		.alpha( ( dimRatio as number ) / 100 )
		.toRgb();
	const background = colord( backgroundColor ).toRgb();
	const composite = compositeSourceOver( overlay, background );
	return colord( composite ).isDark();
}
