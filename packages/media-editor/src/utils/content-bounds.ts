/**
 * A box in source pixels, measured from the image's top left.
 */
export interface PixelBounds {
	x: number;
	y: number;
	width: number;
	height: number;
}

/**
 * The pixels to scan: the shape of the `ImageData` a canvas returns.
 */
export interface PixelData {
	data: Uint8ClampedArray;
	width: number;
	height: number;
}

/**
 * The most pixels to read an image's content from. Reading needs a canvas
 * and a copy of its pixels, 4 bytes each, so a 24 megapixel photo would
 * take about 96 MB twice over. This is the largest canvas iOS Safari
 * allows, 4096 × 4096.
 */
export const MAX_SCAN_PIXELS = 4096 * 4096;

function isTransparentAt( data: Uint8ClampedArray, index: number ) {
	// Only fully transparent pixels are empty: a faint shadow or an
	// anti-aliased edge is still part of the image, and the crop is tight.
	return data[ index + 3 ] === 0;
}

/**
 * The smallest box that holds every pixel that is not fully transparent.
 *
 * The box is tight, with no margin: a crop rectangle is exact.
 *
 * @param pixels The pixels to scan.
 * @return The content's bounds, or `null` when there is no transparent
 *         space around it, or nothing but transparent pixels.
 */
export function getContentBounds( pixels: PixelData ): PixelBounds | null {
	const { data, width, height } = pixels;
	if ( ! width || ! height ) {
		return null;
	}
	const isRowEmpty = ( y: number, fromX: number, toX: number ) => {
		for ( let x = fromX; x < toX; x++ ) {
			if ( ! isTransparentAt( data, ( y * width + x ) * 4 ) ) {
				return false;
			}
		}
		return true;
	};
	const isColumnEmpty = ( x: number, fromY: number, toY: number ) => {
		for ( let y = fromY; y < toY; y++ ) {
			if ( ! isTransparentAt( data, ( y * width + x ) * 4 ) ) {
				return false;
			}
		}
		return true;
	};

	// Scan inward from each edge and stop at the first content, so the
	// middle of the image is never read, and an image with no transparent
	// edge stops after a pixel or so.
	let top = 0;
	while ( top < height && isRowEmpty( top, 0, width ) ) {
		top++;
	}
	if ( top === height ) {
		return null;
	}
	let bottom = height;
	while ( isRowEmpty( bottom - 1, 0, width ) ) {
		bottom--;
	}
	let left = 0;
	while ( isColumnEmpty( left, top, bottom ) ) {
		left++;
	}
	let right = width;
	while ( isColumnEmpty( right - 1, top, bottom ) ) {
		right--;
	}
	if ( left === 0 && top === 0 && right === width && bottom === height ) {
		return null;
	}
	return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * Load an image's pixels, to find its content in.
 *
 * The image is read at full size, so the bounds land on exact pixels.
 * It is loaded with `crossOrigin` set to `anonymous`, as the editor's
 * export does, so a source on another origin must send CORS headers.
 *
 * @param src The image URL.
 * @return The image's pixels, or `null` when they cannot be read or the
 *         image has more than `MAX_SCAN_PIXELS`.
 */
export async function loadPixels( src: string ): Promise< PixelData | null > {
	const image = new window.Image();
	image.crossOrigin = 'anonymous';
	image.src = src;
	await image.decode();

	const { naturalWidth: width, naturalHeight: height } = image;
	if ( width * height > MAX_SCAN_PIXELS ) {
		return null;
	}
	const canvas = document.createElement( 'canvas' );
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext( '2d', { willReadFrequently: true } );
	if ( ! context ) {
		return null;
	}
	context.drawImage( image, 0, 0 );
	const pixels = context.getImageData( 0, 0, width, height );
	// Let the backing store go; the pixels are a copy.
	canvas.width = 0;
	canvas.height = 0;
	return pixels;
}
