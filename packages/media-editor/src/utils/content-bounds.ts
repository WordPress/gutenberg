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

type BackgroundTest = ( index: number ) => boolean;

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
 * How far in from a corner, along the diagonal, to look for a solid
 * background colour. A card on a transparent canvas has transparent
 * corners when they are rounded, and an anti-aliased or resized export
 * leaves a faint rim around it, so a crop fitted to the card can have
 * transparent corners although the card fills it. 8 pixels reaches past
 * a rim and inside corners rounded up to about 27 pixels.
 */
const EDGE_DEPTH = 8;

/**
 * Below this alpha a pixel's colour says little: a canvas stores colour
 * premultiplied by alpha, so a faint pixel comes back rounded off. On a
 * solid colour background such pixels are the rim of the shape.
 */
const FAINT_ALPHA = 128;

function isFaintAt( data: Uint8ClampedArray, index: number ) {
	return data[ index + 3 ] < FAINT_ALPHA;
}

/**
 * The ways to read the background inside `region`, from its four corners,
 * in the order to try them: a corner is the one place a padded logo or
 * icon is sure to show its background. The corners must all be
 * transparent or all one solid colour, so a photo, a gradient or a corner
 * on content is not taken for background.
 *
 * Transparent corners give two readings: a transparent background, and
 * if a solid colour lies a little way in from every corner, that colour,
 * for a card that fills the region.
 *
 * @param pixels The pixels to scan.
 * @param region The box to read the corners of.
 * @return Tests for background pixels, none when the corners show no
 *         background.
 */
function getBackgroundTests(
	pixels: PixelData,
	region: PixelBounds
): BackgroundTest[] {
	const { data, width } = pixels;
	const right = region.x + region.width - 1;
	const bottom = region.y + region.height - 1;
	const corners = [
		[ region.x, region.y, 1, 1 ],
		[ right, region.y, -1, 1 ],
		[ region.x, bottom, 1, -1 ],
		[ right, bottom, -1, -1 ],
	];
	const toIndex = ( x: number, y: number ) => ( y * width + x ) * 4;
	const tests: BackgroundTest[] = [];

	const isTransparent = corners.every( ( [ x, y ] ) =>
		isTransparentAt( data, toIndex( x, y ) )
	);
	if ( isTransparent ) {
		tests.push( ( index ) => isTransparentAt( data, index ) );
	}

	// Each corner's colour, from the first solid pixel inward. A solid
	// corner is read where it is; a transparent one only when all four
	// are, since one beside coloured corners is a corner on content.
	const depth = isTransparent
		? Math.min(
				EDGE_DEPTH,
				Math.floor( region.width / 2 ),
				Math.floor( region.height / 2 )
			)
		: 1;
	const samples: number[] = [];
	for ( const [ x, y, stepX, stepY ] of corners ) {
		let sample: number | undefined;
		for ( let step = 0; step < depth && sample === undefined; step++ ) {
			const index = toIndex( x + step * stepX, y + step * stepY );
			if ( ! isFaintAt( data, index ) ) {
				sample = index;
			}
		}
		if ( sample === undefined ) {
			return tests;
		}
		samples.push( sample );
	}

	const color = [ 0, 1, 2 ].map( ( channel ) =>
		Math.round(
			samples.reduce(
				( sum, index ) => sum + data[ index + channel ],
				0
			) / samples.length
		)
	) as Rgb;
	if ( samples.every( ( index ) => isColorAt( data, index, color ) ) ) {
		tests.push(
			( index ) =>
				isFaintAt( data, index ) || isColorAt( data, index, color )
		);
	}
	return tests;
}

/**
 * Tests for whether a run of pixels along a row or a column is all
 * background.
 *
 * @param pixels         The pixels to scan.
 * @param isBackgroundAt The background test, by index into the pixel data.
 * @return `isRowEmpty( y, fromX, toX )` and `isColumnEmpty( x, fromY, toY )`,
 *         each over a half-open range.
 */
function createLineTests( pixels: PixelData, isBackgroundAt: BackgroundTest ) {
	const { width } = pixels;
	return {
		isRowEmpty( y: number, fromX: number, toX: number ) {
			for ( let x = fromX; x < toX; x++ ) {
				if ( ! isBackgroundAt( ( y * width + x ) * 4 ) ) {
					return false;
				}
			}
			return true;
		},
		isColumnEmpty( x: number, fromY: number, toY: number ) {
			for ( let y = fromY; y < toY; y++ ) {
				if ( ! isBackgroundAt( ( y * width + x ) * 4 ) ) {
					return false;
				}
			}
			return true;
		},
	};
}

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
	const { isRowEmpty, isColumnEmpty } = createLineTests(
		pixels,
		isBackgroundAt
	);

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
	// The first reading: on a transparent canvas, a card is content.
	const [ isBackgroundAt ] = getBackgroundTests( pixels, image );
	const bounds = isBackgroundAt
		? scanForContent( pixels, image, isBackgroundAt )
		: null;
	return bounds && ! isSameRegion( bounds, image ) ? bounds : null;
}

/**
 * Whether content on an edge of the region carries on past it: the region
 * cuts through the content.
 *
 * @param pixels         The pixels to scan.
 * @param region         The region, in whole source pixels.
 * @param bounds         The content found inside the region.
 * @param isBackgroundAt The background test the content was found with.
 * @return Whether the region cuts through the content.
 */
function isCut(
	pixels: PixelData,
	region: PixelBounds,
	bounds: PixelBounds,
	isBackgroundAt: BackgroundTest
) {
	const { isRowEmpty, isColumnEmpty } = createLineTests(
		pixels,
		isBackgroundAt
	);
	const right = region.x + region.width;
	const bottom = region.y + region.height;
	const boundsRight = bounds.x + bounds.width;
	const boundsBottom = bounds.y + bounds.height;
	return (
		( bounds.x === region.x &&
			region.x > 0 &&
			! isColumnEmpty( region.x - 1, bounds.y, boundsBottom ) ) ||
		( bounds.y === region.y &&
			region.y > 0 &&
			! isRowEmpty( region.y - 1, bounds.x, boundsRight ) ) ||
		( boundsRight === right &&
			right < pixels.width &&
			! isColumnEmpty( right, bounds.y, boundsBottom ) ) ||
		( boundsBottom === bottom &&
			bottom < pixels.height &&
			! isRowEmpty( bottom, bounds.x, boundsRight ) )
	);
}

/**
 * The content to crop to, given the part of the image the crop keeps.
 *
 * Inside the crop, the background is the one its own corners show, so a
 * crop already fitted to a card on a transparent canvas finds the logo on
 * the card. When the crop cuts through content, or lies wholly off it, as
 * a locked ratio can leave it, this is the whole image's content instead.
 *
 * @param pixels       The pixels to scan.
 * @param region       The part of the image the crop keeps, in whole
 *                     source pixels.
 * @param imageContent The whole image's content, from `getContentBounds`,
 *                     so it is not scanned again.
 * @return The content's bounds, or `null` when the crop has nothing to
 *         trim: its corners are content, or it fits the content already.
 */
export function getContentBoundsInRegion(
	pixels: PixelData,
	region: PixelBounds,
	imageContent: PixelBounds | null
): PixelBounds | null {
	if ( region.width <= 0 || region.height <= 0 ) {
		return null;
	}
	const tests = getBackgroundTests( pixels, region );
	for ( const isBackgroundAt of tests ) {
		const bounds = scanForContent( pixels, region, isBackgroundAt );
		if ( ! bounds ) {
			// One colour throughout: content the crop already fits, such as
			// a solid logo, unless the crop lies wholly off the image's
			// content.
			return imageContent && ! isOverlapping( imageContent, region )
				? imageContent
				: null;
		}
		if ( isCut( pixels, region, bounds, isBackgroundAt ) ) {
			return imageContent;
		}
		if ( ! isSameRegion( bounds, region ) ) {
			return bounds;
		}
		// The content fills the region under this reading: try the next.
	}
	return null;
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
