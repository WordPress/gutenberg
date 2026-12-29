/**
 * A box of whole source pixels, measured from the image's top left.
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
 * The lowest value every RGB channel must reach for a pixel to count as
 * white background. JPEG compression rings around hard edges, leaving
 * off-white pixels in a white background next to the content: measured
 * down to 241 at quality 90, lower at lower quality. Very light content
 * at the edge, such as a #f0f0f0 border, is read as background too.
 */
const WHITE_THRESHOLD = 235;

type Background = 'transparent' | 'white';

function isTransparentAt( data: Uint8ClampedArray, index: number ) {
	// Only fully transparent pixels are background: a faint shadow or an
	// anti-aliased edge is still part of the image, and the crop is tight.
	return data[ index + 3 ] === 0;
}

function isWhiteAt( data: Uint8ClampedArray, index: number ) {
	return (
		data[ index ] >= WHITE_THRESHOLD &&
		data[ index + 1 ] >= WHITE_THRESHOLD &&
		data[ index + 2 ] >= WHITE_THRESHOLD
	);
}

/**
 * The background the image sits on, read from its four corners: a corner
 * is the one place a padded logo or icon is sure to show its background.
 * All four must agree, so a photo with a bright sky in one corner is not
 * mistaken for an image on white.
 *
 * @param pixels The pixels to scan.
 * @return The background, or `null` when the corners show none.
 */
function getBackground( pixels: PixelData ): Background | null {
	const { data, width, height } = pixels;
	const corners = [
		0,
		width - 1,
		( height - 1 ) * width,
		( height - 1 ) * width + width - 1,
	].map( ( pixel ) => pixel * 4 );

	if ( corners.every( ( index ) => isTransparentAt( data, index ) ) ) {
		return 'transparent';
	}
	if (
		corners.every(
			( index ) =>
				isTransparentAt( data, index ) || isWhiteAt( data, index )
		)
	) {
		return 'white';
	}
	return null;
}

/**
 * The smallest box that holds everything in the image but its background:
 * transparent pixels, or white ones when the image sits on white.
 *
 * The box is tight, with no margin. A margin used to hide the error of the
 * old cropper's zoom-and-offset positioning; a crop rectangle is exact.
 *
 * @param pixels The pixels to scan.
 * @return The content's bounds, or `null` when there is no background to
 *         remove, or nothing but background.
 */
export function getContentBounds( pixels: PixelData ): PixelBounds | null {
	const { data, width, height } = pixels;
	if ( ! width || ! height ) {
		return null;
	}

	const background = getBackground( pixels );
	if ( ! background ) {
		return null;
	}

	const isBackgroundAt =
		background === 'transparent'
			? isTransparentAt
			: ( d: Uint8ClampedArray, index: number ) =>
					isTransparentAt( d, index ) || isWhiteAt( d, index );

	const isRowEmpty = ( y: number, fromX = 0, toX = width ) => {
		for ( let x = fromX; x < toX; x++ ) {
			if ( ! isBackgroundAt( data, ( y * width + x ) * 4 ) ) {
				return false;
			}
		}
		return true;
	};
	const isColumnEmpty = ( x: number, fromY: number, toY: number ) => {
		for ( let y = fromY; y < toY; y++ ) {
			if ( ! isBackgroundAt( data, ( y * width + x ) * 4 ) ) {
				return false;
			}
		}
		return true;
	};

	// Scan inward from each edge and stop at the first content, so the
	// middle of the image is never read.
	let top = 0;
	while ( top < height && isRowEmpty( top ) ) {
		top++;
	}
	if ( top === height ) {
		return null;
	}
	let bottom = height;
	while ( isRowEmpty( bottom - 1 ) ) {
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
 * Load an image and find its content's bounds, in source pixels.
 *
 * The image is read at full size, so the bounds land on exact pixels.
 * It is loaded with `crossOrigin` set to `anonymous`, as the editor's
 * export does, so a source on another origin must send CORS headers.
 *
 * @param src The image URL.
 * @return The content's bounds, or `null` when there is nothing to crop.
 */
export async function loadContentBounds(
	src: string
): Promise< PixelBounds | null > {
	const image = new window.Image();
	image.crossOrigin = 'anonymous';
	image.src = src;
	await image.decode();

	const canvas = document.createElement( 'canvas' );
	canvas.width = image.naturalWidth;
	canvas.height = image.naturalHeight;
	const context = canvas.getContext( '2d', { willReadFrequently: true } );
	if ( ! context ) {
		return null;
	}
	context.drawImage( image, 0, 0 );
	const pixels = context.getImageData( 0, 0, canvas.width, canvas.height );
	// Let the backing store go before the result is used.
	canvas.width = 0;
	canvas.height = 0;
	return getContentBounds( pixels );
}
