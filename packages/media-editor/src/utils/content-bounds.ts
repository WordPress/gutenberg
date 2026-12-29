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
 * How far each RGB channel may stray from the background colour and still
 * be background. JPEG compression rings around hard edges, leaving
 * off-colour pixels in the background next to the content: measured 14
 * away at quality 90, more at lower quality. Content within this of the
 * background at the edge, such as a #f0f0f0 border on white, is read as
 * background too.
 */
const COLOR_TOLERANCE = 20;

type Rgb = [ number, number, number ];

function isTransparentAt( data: Uint8ClampedArray, index: number ) {
	// Only fully transparent pixels are background: a faint shadow or an
	// anti-aliased edge is still part of the image, and the crop is tight.
	return data[ index + 3 ] === 0;
}

function isColorAt( data: Uint8ClampedArray, index: number, color: Rgb ) {
	return (
		Math.abs( data[ index ] - color[ 0 ] ) <= COLOR_TOLERANCE &&
		Math.abs( data[ index + 1 ] - color[ 1 ] ) <= COLOR_TOLERANCE &&
		Math.abs( data[ index + 2 ] - color[ 2 ] ) <= COLOR_TOLERANCE
	);
}

/**
 * The background inside `region`, read from its four corners: a corner is
 * the one place a padded logo or icon is sure to show its background.
 * The corners must all be transparent or all one solid colour, so a
 * photo, a gradient or a corner on content is not taken for background.
 *
 * @param pixels The pixels to scan.
 * @param region The box to read the corners of.
 * @return A test for background pixels, or `null` when the corners show
 *         no background.
 */
function getBackgroundTest(
	pixels: PixelData,
	region: PixelBounds
): ( ( index: number ) => boolean ) | null {
	const { data, width } = pixels;
	const right = region.x + region.width - 1;
	const bottom = region.y + region.height - 1;
	const corners = [
		[ region.x, region.y ],
		[ right, region.y ],
		[ region.x, bottom ],
		[ right, bottom ],
	].map( ( [ x, y ] ) => ( y * width + x ) * 4 );

	if ( corners.every( ( index ) => isTransparentAt( data, index ) ) ) {
		return ( index ) => isTransparentAt( data, index );
	}
	// A mix of transparent and coloured corners is a corner on content.
	if ( corners.some( ( index ) => isTransparentAt( data, index ) ) ) {
		return null;
	}

	const color = [ 0, 1, 2 ].map( ( channel ) =>
		Math.round(
			corners.reduce(
				( sum, index ) => sum + data[ index + channel ],
				0
			) / corners.length
		)
	) as Rgb;
	if ( ! corners.every( ( index ) => isColorAt( data, index, color ) ) ) {
		return null;
	}
	return ( index ) =>
		isTransparentAt( data, index ) || isColorAt( data, index, color );
}

type BackgroundTest = ( index: number ) => boolean;

/**
 * The smallest box inside `region` that holds every pixel the test does
 * not call background.
 *
 * @param pixels         The pixels to scan.
 * @param region         The box to look in, in whole source pixels.
 * @param isBackgroundAt The background test, by index into the pixel data.
 * @return The box, or `null` when the region is all background.
 */
function scanForContent(
	pixels: PixelData,
	region: PixelBounds,
	isBackgroundAt: BackgroundTest
): PixelBounds | null {
	const { width } = pixels;
	const isRowEmpty = ( y: number, fromX: number, toX: number ) => {
		for ( let x = fromX; x < toX; x++ ) {
			if ( ! isBackgroundAt( ( y * width + x ) * 4 ) ) {
				return false;
			}
		}
		return true;
	};
	const isColumnEmpty = ( x: number, fromY: number, toY: number ) => {
		for ( let y = fromY; y < toY; y++ ) {
			if ( ! isBackgroundAt( ( y * width + x ) * 4 ) ) {
				return false;
			}
		}
		return true;
	};

	// Scan inward from each edge and stop at the first content, so the
	// middle of the region is never read.
	const regionRight = region.x + region.width;
	const regionBottom = region.y + region.height;
	let top = region.y;
	while ( top < regionBottom && isRowEmpty( top, region.x, regionRight ) ) {
		top++;
	}
	if ( top === regionBottom ) {
		return null;
	}
	let bottom = regionBottom;
	while ( isRowEmpty( bottom - 1, region.x, regionRight ) ) {
		bottom--;
	}
	let left = region.x;
	while ( isColumnEmpty( left, top, bottom ) ) {
		left++;
	}
	let right = regionRight;
	while ( isColumnEmpty( right - 1, top, bottom ) ) {
		right--;
	}
	return { x: left, y: top, width: right - left, height: bottom - top };
}

function isOverlapping( a: PixelBounds, b: PixelBounds ) {
	return (
		a.x < b.x + b.width &&
		b.x < a.x + a.width &&
		a.y < b.y + b.height &&
		b.y < a.y + a.height
	);
}

function isSameRegion( a: PixelBounds, b: PixelBounds ) {
	return (
		a.x === b.x &&
		a.y === b.y &&
		a.width === b.width &&
		a.height === b.height
	);
}

/**
 * The smallest box that holds everything in the image but its background:
 * transparent pixels, or the solid colour its corners show.
 *
 * The box is tight, with no margin. A margin used to hide the error of the
 * old cropper's zoom-and-offset positioning; a crop rectangle is exact.
 *
 * @param pixels The pixels to scan.
 * @return The content's bounds, or `null` when there is no background to
 *         remove, or nothing but background.
 */
export function getContentBounds( pixels: PixelData ): PixelBounds | null {
	const image = { x: 0, y: 0, width: pixels.width, height: pixels.height };
	if ( ! image.width || ! image.height ) {
		return null;
	}
	const isBackgroundAt = getBackgroundTest( pixels, image );
	const bounds = isBackgroundAt
		? scanForContent( pixels, image, isBackgroundAt )
		: null;
	return bounds && ! isSameRegion( bounds, image ) ? bounds : null;
}

/**
 * The content to crop to, given the part of the image the crop keeps.
 *
 * Inside the crop, the background is the one its own corners show, so a
 * crop already fitted to a card on a transparent canvas finds the logo on
 * the card. When the crop cuts through content, or lies wholly off it, as
 * a locked ratio can leave it, this is the whole image's content instead.
 *
 * @param pixels The pixels to scan.
 * @param region The part of the image the crop keeps, in whole source
 *               pixels.
 * @return The content's bounds, or `null` when the crop has nothing to
 *         trim: its corners are content, or it fits the content already.
 */
export function getContentBoundsInRegion(
	pixels: PixelData,
	region: PixelBounds
): PixelBounds | null {
	if ( region.width <= 0 || region.height <= 0 ) {
		return null;
	}
	const isBackgroundAt = getBackgroundTest( pixels, region );
	if ( ! isBackgroundAt ) {
		return null;
	}
	const bounds = scanForContent( pixels, region, isBackgroundAt );
	if ( ! bounds ) {
		// One colour throughout: content the crop already fits, such as a
		// solid logo, unless the crop lies wholly off the image's content.
		const content = getContentBounds( pixels );
		return content && ! isOverlapping( content, region ) ? content : null;
	}

	// Content on an edge of the crop that carries on past it was cut.
	const { width } = pixels;
	const hasContent = ( indexes: number[] ) =>
		indexes.some( ( index ) => ! isBackgroundAt( index ) );
	const column = ( x: number ) =>
		Array.from(
			{ length: bounds.height },
			( _, i ) => ( ( bounds.y + i ) * width + x ) * 4
		);
	const row = ( y: number ) =>
		Array.from(
			{ length: bounds.width },
			( _, i ) => ( y * width + bounds.x + i ) * 4
		);
	const right = region.x + region.width;
	const bottom = region.y + region.height;
	const isCut =
		( bounds.x === region.x &&
			region.x > 0 &&
			hasContent( column( region.x - 1 ) ) ) ||
		( bounds.y === region.y &&
			region.y > 0 &&
			hasContent( row( region.y - 1 ) ) ) ||
		( bounds.x + bounds.width === right &&
			right < pixels.width &&
			hasContent( column( right ) ) ) ||
		( bounds.y + bounds.height === bottom &&
			bottom < pixels.height &&
			hasContent( row( bottom ) ) );
	if ( isCut ) {
		return getContentBounds( pixels );
	}
	return bounds;
}

/**
 * Load an image's pixels, to find its content in.
 *
 * The image is read at full size, so the bounds land on exact pixels.
 * It is loaded with `crossOrigin` set to `anonymous`, as the editor's
 * export does, so a source on another origin must send CORS headers.
 *
 * @param src The image URL.
 * @return The image's pixels, or `null` when they cannot be read.
 */
export async function loadPixels( src: string ): Promise< PixelData | null > {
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
	// Let the backing store go; the pixels are a copy.
	canvas.width = 0;
	canvas.height = 0;
	return pixels;
}
