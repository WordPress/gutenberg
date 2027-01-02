import Vips from 'wasm-vips';
// @ts-expect-error - WASM files are inlined as Uint8Array at build time.
import VipsModule from 'wasm-vips/vips.wasm';
// @ts-expect-error - WASM files are inlined as Uint8Array at build time.
import VipsHeifModule from 'wasm-vips/vips-heif.wasm';
import type {
	ItemId,
	ImageSizeCrop,
	LoadOptions,
	SaveOptions,
	ThumbnailOptions,
	ConvertImageOptions,
	EncodePixelsOptions,
	ResizeImageOptions,
	EditImageOptions,
	ImageEditModifier,
} from './types.ts';
import {
	supportsAnimation,
	supportsInterlace,
	supportsQuality,
} from './utils.ts';

interface EmscriptenModule {
	setAutoDeleteLater: ( autoDelete: boolean ) => void;
	setDelayFunction: ( fn: ( fn: () => void ) => void ) => void;
}

let cleanup: () => void;

let vipsPromise: Promise< typeof Vips > | undefined;

/**
 * Bytes of WASM memory a decoded pixel occupies.
 *
 * This is RGBA at one byte per channel, nothing more: it does not account for
 * the working buffers vips allocates while resizing and re-encoding. All of
 * the safety margin lives in `ANIMATION_MEMORY_BUDGET` being well under the
 * heap size, so raise that constant rather than assuming slack here.
 */
const BYTES_PER_PIXEL = 4;

/**
 * Memory budget (in bytes) for decoding every frame of an animated image.
 *
 * An animation loaded with `[n=-1]` (every frame stacked into one tall image)
 * costs at most frames * width * pageHeight * 4 bytes, so a long animation of
 * otherwise modest dimensions can exhaust the heap even though a single frame
 * is small. wasm-vips grows its heap up to 2 GiB, but growth can fail
 * on memory-constrained devices, so ~0.75 GiB leaves headroom for that and
 * for the resize and re-encode steps.
 *
 * The estimate is the fully materialized frame stack, which is an upper bound:
 * libvips streams the sequential load/resize/save pipeline, so real peak usage
 * is lower and by how much depends on the operation. The check therefore errs
 * toward flattening, trading the occasional static sub-size for an animation
 * that would have fit against never failing an upload outright. See
 * `logAnimationFallback()` for how that decision is surfaced.
 */
const ANIMATION_MEMORY_BUDGET = 0.75 * 1024 * 1024 * 1024;

/**
 * Warns that an animation was flattened even though it was asked to keep it.
 *
 * Silently producing a static sub-size would look like
 * `wp_generate_animated_image_subsizes` had no effect.
 * `ANIMATION_MEMORY_BUDGET` is a deliberate over-estimate, so this is also
 * the signal that tells someone tuning it which uploads it turned away.
 *
 * @param frames         Frame count of the source animation.
 * @param width          Width of a single frame, in pixels.
 * @param pageHeight     Height of a single frame, in pixels.
 * @param estimatedBytes Estimated bytes to hold every decoded frame at once.
 */
function logAnimationFallback(
	frames: number,
	width: number,
	pageHeight: number,
	estimatedBytes: number
): void {
	const mib = ( bytes: number ) => Math.round( bytes / ( 1024 * 1024 ) );

	// eslint-disable-next-line no-console -- Deliberately log the degradation.
	console.warn(
		`[vips] Generating a static sub-size from the first frame: decoding all ${ frames } frames of this ${ width }x${ pageHeight } animation needs up to ${ mib(
			estimatedBytes
		) } MiB, over the ${ mib(
			ANIMATION_MEMORY_BUDGET
		) } MiB budget for the WASM heap.`
	);
}

/**
 * Caches Blob URLs created for inlined WASM binaries.
 *
 * The WASM binaries are inlined as `Uint8Array` values at build time. wasm-vips
 * loads them (including the HEIF dynamic library) by fetching a URL, so the
 * bytes are wrapped in a Blob URL the first time each is requested.
 */
const wasmUrls = new WeakMap< Uint8Array< ArrayBuffer >, string >();

/**
 * Returns a Blob URL for an inlined WASM binary, creating it on first use.
 *
 * @param bytes The inlined WASM binary.
 * @return A Blob URL pointing at the binary.
 */
function getWasmUrl( bytes: Uint8Array< ArrayBuffer > ): string {
	let url = wasmUrls.get( bytes );
	if ( ! url ) {
		url = URL.createObjectURL(
			new Blob( [ bytes ], { type: 'application/wasm' } )
		);
		wasmUrls.set( bytes, url );
	}
	return url;
}

/**
 * Instantiates and returns a new vips instance.
 *
 * Reuses any existing instance.
 */
async function getVips(): Promise< typeof Vips > {
	if ( vipsPromise ) {
		return await vipsPromise;
	}

	vipsPromise = Vips( {
		// Load HEIF dynamic module for HEIF/HEIC and AVIF format support.
		// JXL is omitted as WordPress Core does not currently support it.
		// It can be re-added when Core adds JXL support.
		dynamicLibraries: [ 'vips-heif.wasm' ],
		locateFile: ( fileName: string ) => {
			// WASM files are inlined as a Uint8Array at build time and exposed
			// here as Blob URLs. This eliminates the need for separate file
			// downloads and avoids issues with hosts not serving WASM files
			// with correct MIME types, while keeping the inlined bytes
			// compressible (see the build-time binary encoding).
			if ( fileName.endsWith( 'vips.wasm' ) ) {
				return getWasmUrl( VipsModule );
			} else if ( fileName.endsWith( 'vips-heif.wasm' ) ) {
				return getWasmUrl( VipsHeifModule );
			}
			return fileName;
		},
		preRun: ( module: EmscriptenModule ) => {
			// https://github.com/kleisauke/wasm-vips/issues/13#issuecomment-1073246828
			module.setAutoDeleteLater( true );
			module.setDelayFunction( ( fn: () => void ) => {
				cleanup = fn;
			} );
		},
		// Redirect wasm-vips internal stdout/stderr to prevent console errors
		// (e.g. AVIF codec warnings that are not actionable for users).
		// Set globalThis.__vipsDebug to a function to capture this output during development.
		print: ( text: string ) => {
			( globalThis as any ).__vipsDebug?.( text );
		},
		printErr: ( text: string ) => {
			( globalThis as any ).__vipsDebug?.( text );
		},
	} );

	const vipsInstance = await vipsPromise;

	// Disable the operation cache to prevent out-of-memory crashes
	// during repeated image processing. libvips caches results from
	// previous operations which accumulates WASM memory over time.
	// See https://github.com/WordPress/gutenberg/issues/76706
	vipsInstance.Cache.max( 0 );

	return vipsInstance;
}

/**
 * Holds a list of ongoing operations for a given ID.
 *
 * This way, operations can be cancelled mid-progress.
 */
const inProgressOperations = new Set< ItemId >();

/**
 * Cancels all ongoing image operations for a given item ID.
 *
 * The onProgress callbacks check for an IDs existence in this list,
 * killing the process if it's absent.
 *
 * @param id Item ID.
 * @return boolean Whether any operation was cancelled.
 */
export async function cancelOperations( id: ItemId ) {
	return inProgressOperations.delete( id );
}

/**
 * Converts an image to a different format using vips.
 *
 * @param id         Item ID.
 * @param buffer     Original file buffer.
 * @param inputType  Input mime type.
 * @param outputType Output mime type.
 * @param options    Conversion options.
 */
export async function convertImageFormat(
	id: ItemId,
	buffer: ArrayBuffer,
	inputType: string,
	outputType: string,
	options: ConvertImageOptions = {}
): Promise< ArrayBuffer | ArrayBufferLike > {
	const {
		quality = 0.82,
		interlaced = false,
		stripMeta = true,
		maxBitdepth = 16,
	} = options;
	const ext = outputType.split( '/' )[ 1 ];

	inProgressOperations.add( id );

	try {
		let strOptions = '';
		const loadOptions: LoadOptions< typeof inputType > = {};

		/*
		 * To ensure all frames are loaded in case the image is animated and
		 * the output format can represent them. A still output (e.g. a JPEG
		 * poster for a GIF) only needs the first frame; loading all frames
		 * would decode them as one vertical strip whose height easily
		 * exceeds encoder dimension limits for long animations.
		 * See https://github.com/WordPress/gutenberg/issues/80259.
		 */
		if (
			supportsAnimation( inputType ) &&
			supportsAnimation( outputType )
		) {
			strOptions = '[n=-1]';
			( loadOptions as LoadOptions< typeof inputType > ).n = -1;
		}

		const vips = await getVips();
		const image = vips.Image.newFromBuffer(
			buffer,
			strOptions,
			loadOptions
		);

		// TODO: Report progress, see https://github.com/swissspidy/media-experiments/issues/327.
		image.onProgress = () => {
			if ( ! inProgressOperations.has( id ) ) {
				image.kill = true;
			}
		};

		const saveOptions: SaveOptions< typeof outputType > = {
			// Strip metadata except ICC color profiles,
			// matching WordPress core's behavior. The `image_strip_meta`
			// filter can disable stripping entirely.
			keep: stripMeta ? 'icc' : 'all',
		};

		if ( supportsQuality( outputType ) ) {
			saveOptions.Q = quality * 100;
		}

		if ( interlaced && supportsInterlace( outputType ) ) {
			saveOptions.interlace = interlaced;
		}

		// Keep indexed sources indexed. libvips decodes a palette image into
		// RGB(A) pixels, so without this a compressed or converted PNG is
		// written as truecolour and can grow several times larger than the
		// indexed original.
		// See https://core.trac.wordpress.org/ticket/65922.
		if ( 'image/png' === outputType && isPaletteImage( image ) ) {
			saveOptions.palette = true;
		}

		// See https://github.com/swissspidy/media-experiments/issues/324.
		if ( 'image/avif' === outputType ) {
			saveOptions.effort = 2;

			// Preserve the source bit depth so high-bit-depth (10/12-bit) HDR
			// images stay high-bit-depth when compressed or converted to AVIF
			// instead of being flattened to 8-bit. Unlike resizing, this path
			// keeps the decoded 16-bit image, so no extra handling is needed.
			// The `image_max_bit_depth` filter can cap the output depth; the
			// depth is set explicitly whenever the source is high-bit-depth,
			// since heifsave would otherwise default to 12-bit for 16-bit
			// pixel data.
			const sourceBitdepth = getSourceBitdepth( image );
			if ( sourceBitdepth > 8 ) {
				saveOptions.bitdepth = resolveSaveBitdepth(
					sourceBitdepth,
					maxBitdepth
				);
			}
		}

		const outBuffer = image.writeToBuffer( `.${ ext }`, saveOptions );
		const result = outBuffer.buffer;

		cleanup?.();

		return result;
	} finally {
		inProgressOperations.delete( id );
	}
}

/**
 * Compresses an existing image using vips.
 *
 * @param id      Item ID.
 * @param buffer  Original file buffer.
 * @param type    Mime type.
 * @param options Compression options.
 * @return Compressed file data.
 */
export async function compressImage(
	id: ItemId,
	buffer: ArrayBuffer,
	type: string,
	options: ConvertImageOptions = {}
): Promise< ArrayBuffer | ArrayBufferLike > {
	return convertImageFormat( id, buffer, type, type, options );
}

/**
 * Works out where a positional crop starts within a resized image.
 *
 * The result can be negative when the image is smaller than the crop.
 *
 * @param position   Horizontal and vertical crop position.
 * @param width      Width of the resized image.
 * @param height     Height of the resized image (of one frame, if animated).
 * @param cropWidth  Width of the crop.
 * @param cropHeight Height of the crop.
 * @return The top-left corner of the crop.
 */
function getCropOrigin(
	position: Exclude< ImageSizeCrop[ 'crop' ], boolean | undefined >,
	width: number,
	height: number,
	cropWidth: number,
	cropHeight: number
): { left: number; top: number } {
	let left = 0;
	if ( 'center' === position[ 0 ] ) {
		left = ( width - cropWidth ) / 2;
	} else if ( 'right' === position[ 0 ] ) {
		left = width - cropWidth;
	}

	let top = 0;
	if ( 'center' === position[ 1 ] ) {
		top = ( height - cropHeight ) / 2;
	} else if ( 'bottom' === position[ 1 ] ) {
		top = height - cropHeight;
	}

	return { left, top };
}

/**
 * Applies resize and optional crop logic to produce a thumbnail.
 *
 * Handles three crop modes: no crop (simple downscale), boolean `true`
 * (center/attention crop), and positional crop (e.g. ['center', 'top']).
 *
 * @param resize          Resize options including target dimensions and crop mode.
 * @param originalWidth   Width of the source image.
 * @param originalHeight  Height (pageHeight) of the source image.
 * @param smartCrop       Whether to use saliency-aware cropping.
 * @param createThumbnail Callback that creates a thumbnail at the given width/options.
 * @return The resized (and optionally cropped) image.
 */
function applyResizeAndCrop<
	T extends {
		width: number;
		height: number;
		crop: ( ...args: number[] ) => T;
		// Optional UltraHDR support: present on Vips.Image instances when the
		// source has an embedded gain map.
		gainmap?: T;
		copy?: () => T;
		setImage?: ( name: string, value: T ) => void;
	},
>(
	resize: ImageSizeCrop,
	originalWidth: number,
	originalHeight: number,
	smartCrop: boolean,
	createThumbnail: ( width: number, options: ThumbnailOptions ) => T
): T {
	// Clone so we don't mutate the caller's config.
	// If resize.height is zero, calculate from aspect ratio.
	const target: ImageSizeCrop = {
		...resize,
		height:
			resize.height || ( originalHeight / originalWidth ) * resize.width,
	};

	const thumbnailOptions: ThumbnailOptions = {
		size: 'down',
		height: target.height,
	};

	let resizeWidth = target.width;

	if ( ! target.crop ) {
		return createThumbnail( resizeWidth, thumbnailOptions );
	}

	if ( true === target.crop ) {
		thumbnailOptions.crop = smartCrop ? 'attention' : 'centre';
		return createThumbnail( resizeWidth, thumbnailOptions );
	}

	// Positional crop: first resize, then crop to exact dimensions.
	if ( originalWidth < originalHeight ) {
		resizeWidth =
			target.width >= target.height
				? target.width
				: ( originalWidth / originalHeight ) * target.height;
		thumbnailOptions.height =
			target.width >= target.height
				? ( originalHeight / originalWidth ) * resizeWidth
				: target.height;
	} else {
		resizeWidth =
			target.width >= target.height
				? ( originalWidth / originalHeight ) * target.height
				: target.width;
		thumbnailOptions.height =
			target.width >= target.height
				? target.height
				: ( originalHeight / originalWidth ) * resizeWidth;
	}

	const image = createThumbnail( resizeWidth, thumbnailOptions );

	let { left, top } = getCropOrigin(
		target.crop,
		image.width,
		image.height,
		target.width,
		target.height
	);

	// Address rounding errors where `left` or `top` become negative integers
	// and `target.width` / `target.height` are bigger than the actual dimensions.
	// Downside: one side could be 1px smaller than the requested size.
	left = Math.max( 0, left );
	top = Math.max( 0, top );
	const cropWidth = Math.min( image.width, target.width );
	const cropHeight = Math.min( image.height, target.height );

	const cropped = image.crop( left, top, cropWidth, cropHeight );

	// For UltraHDR sources, also crop the attached gain map. The gain map
	// can be smaller than the main image, so we scale the crop coordinates
	// to its resolution. See:
	// https://www.libvips.org/API/current/uhdr.html#a-la-carte-processing
	const gainmap = image.gainmap;
	const copy = cropped.copy;
	const setImage = cropped.setImage;
	if ( ! gainmap || ! copy || ! setImage ) {
		return cropped;
	}

	// Scale the crop rect to the gain map's resolution. `crop` expects integer
	// pixel coordinates, so round here rather than relying on an implicit
	// float-to-int conversion, and clamp to the gain map bounds so the rect
	// never extends past its edges.
	const hscale = gainmap.width / image.width;
	const vscale = gainmap.height / image.height;
	const gainmapLeft = Math.round( left * hscale );
	const gainmapTop = Math.round( top * vscale );
	const gainmapWidth = Math.min(
		Math.round( cropWidth * hscale ),
		gainmap.width - gainmapLeft
	);
	const gainmapHeight = Math.min(
		Math.round( cropHeight * vscale ),
		gainmap.height - gainmapTop
	);
	const newGainmap = gainmap.crop(
		gainmapLeft,
		gainmapTop,
		gainmapWidth,
		gainmapHeight
	);

	// setImage mutates, so produce a unique copy first.
	const result = copy.call( cropped );
	setImage.call( result, 'gainmap', newGainmap );
	return result;
}

/**
 * Determines whether a decoded image came from an indexed (palette) source.
 *
 * libvips decodes indexed images into full RGB(A) pixels and flags the source
 * encoding with a `palette` metadata field. Writing such an image back out
 * without asking for quantisation produces a truecolour PNG, which for
 * palette-based artwork is typically several times larger than the indexed
 * original. See https://core.trac.wordpress.org/ticket/65922.
 *
 * libvips only attaches the field when the source was indexed, so its presence
 * is the signal. `getTypeof` reports the GType of a field, or 0 when absent.
 *
 * @param image Decoded vips image.
 * @return Whether the source image used a palette.
 */
function isPaletteImage( image: Vips.Image ): boolean {
	return image.getTypeof( 'palette' ) !== 0;
}

/**
 * Reads the source bit depth of a decoded HEIF/AVIF image.
 *
 * High-bit-depth (10/12-bit) AVIF/HEIF images decode into a 16-bit `ushort`
 * container and expose a `heif-bitdepth` metadata field. Standard 8-bit images
 * report 8 or omit the field. Used to keep HDR sub-sizes at their original bit
 * depth instead of silently flattening them to 8-bit.
 *
 * @param image Decoded vips image.
 * @return Source bit depth (typically 8, 10, or 12).
 */
function getSourceBitdepth( image: Vips.Image ): number {
	try {
		const bitdepth = image.getInt( 'heif-bitdepth' );
		if ( bitdepth > 8 ) {
			return bitdepth;
		}
	} catch {
		// Field absent: standard (8-bit) image.
	}
	return 8;
}

/**
 * Resolves the effective AVIF save bit depth from the source depth and the
 * `image_max_bit_depth` cap, snapping down to the nearest depth supported by
 * heifsave (8, 10, or 12) since the filter may return any integer.
 *
 * @param sourceBitdepth Source bit depth (8, 10, or 12).
 * @param maxBitdepth    Maximum bit depth from the `image_max_bit_depth` filter.
 * @return The bit depth to save at.
 */
function resolveSaveBitdepth(
	sourceBitdepth: number,
	maxBitdepth: number
): number {
	const target = Math.min( sourceBitdepth, maxBitdepth );
	if ( target >= 12 ) {
		return 12;
	}
	if ( target >= 10 ) {
		return 10;
	}
	return 8;
}

/**
 * Builds save options for writing an image to a buffer.
 *
 * @param options           Save option inputs.
 * @param options.type      Output mime type.
 * @param options.quality   Desired quality (0-1).
 * @param options.bitdepth  Save bit depth; values above 8 are preserved for
 *                          AVIF.
 * @param options.stripMeta Whether to strip metadata (except color
 *                          profiles), from the `image_strip_meta` filter.
 * @param options.isPalette Whether the source image was indexed (palette)
 *                          encoded.
 * @return Save options object.
 */
function buildSaveOptions( {
	type,
	quality,
	bitdepth = 8,
	stripMeta = true,
	isPalette = false,
}: {
	type: string;
	quality: number;
	bitdepth?: number;
	stripMeta?: boolean;
	isPalette?: boolean;
} ): SaveOptions< string > {
	const saveOptions: SaveOptions< typeof type > = {
		// Strip metadata except ICC color profiles or gainmaps,
		// matching WordPress core's behavior. The `image_strip_meta`
		// filter can disable stripping entirely.
		keep: stripMeta ? 'icc|gainmap' : 'all',
	};

	if ( supportsQuality( type ) ) {
		saveOptions.Q = quality * 100;
	}

	// Keep indexed sources indexed. libvips decodes a palette PNG into RGB(A)
	// pixels, so without this the sub-sizes are written as truecolour and can
	// end up larger than the indexed original.
	// See https://core.trac.wordpress.org/ticket/65922.
	if ( 'image/png' === type && isPalette ) {
		saveOptions.palette = true;
	}

	// See https://github.com/swissspidy/media-experiments/issues/324.
	if ( 'image/avif' === type ) {
		saveOptions.effort = 2;

		// Preserve the source bit depth so high-bit-depth (10/12-bit) HDR
		// images are not flattened to 8-bit on output.
		if ( bitdepth > 8 ) {
			saveOptions.bitdepth = bitdepth;
		}
	}

	return saveOptions;
}

/**
 * Resizes a decoded high-bit-depth image while preserving its 16-bit samples.
 *
 * libvips `thumbnail` performs a colour-managed export that flattens samples to
 * 8-bit sRGB, which would silently turn HDR sub-sizes into 8-bit. `resize` and
 * `crop` keep the full 16-bit precision, so this mirrors `thumbnail`'s geometry
 * (shrink-to-fit, or fill-then-centre-crop when a crop is requested) using those
 * operations instead. Attention/smart cropping is unavailable here and falls
 * back to a centre crop. `size: 'down'` semantics are preserved: images are
 * never enlarged.
 *
 * @param image       Decoded 16-bit source image.
 * @param targetWidth Target width in pixels.
 * @param options     Thumbnail options (target height and optional crop).
 * @return The resized (and optionally cropped) 16-bit image.
 */
function resizeHighBitDepth<
	T extends {
		width: number;
		pageHeight: number;
		resize: ( scale: number ) => T;
		crop: ( left: number, top: number, width: number, height: number ) => T;
	},
>( image: T, targetWidth: number, options: ThumbnailOptions ): T {
	const targetHeight = options.height ?? targetWidth;

	if ( options.crop ) {
		// Fill the target box, then centre-crop to the exact dimensions.
		const scale = Math.min(
			1,
			Math.max(
				targetWidth / image.width,
				targetHeight / image.pageHeight
			)
		);
		const resized = image.resize( scale );
		const cropWidth = Math.min( resized.width, Math.round( targetWidth ) );
		const cropHeight = Math.min(
			resized.pageHeight,
			Math.round( targetHeight )
		);
		const left = Math.max(
			0,
			Math.round( ( resized.width - cropWidth ) / 2 )
		);
		const top = Math.max(
			0,
			Math.round( ( resized.pageHeight - cropHeight ) / 2 )
		);
		return resized.crop( left, top, cropWidth, cropHeight );
	}

	// Shrink to fit within the target box, preserving the aspect ratio.
	const scale = Math.min(
		1,
		targetWidth / image.width,
		targetHeight / image.pageHeight
	);
	return image.resize( scale );
}

/**
 * Resizes and crops every frame of an animation to the same rectangle.
 *
 * `thumbnail` flattens a multi-frame image to its first frame when it crops,
 * so the animation is instead scaled to cover the target size, the crop
 * rectangle is worked out once, and each frame is cut with it.
 *
 * @param vips           Vips instance.
 * @param buffer         Original file buffer.
 * @param optionString   Load options that keep every frame.
 * @param resize         Target dimensions and crop mode.
 * @param originalWidth  Width of the source image.
 * @param originalHeight Height of one frame of the source image.
 * @param smartCrop      Whether to use saliency-aware cropping.
 * @return The resized and cropped animation.
 */
function resizeAndCropAnimation(
	vips: typeof Vips,
	buffer: ArrayBuffer,
	optionString: string,
	resize: ImageSizeCrop,
	originalWidth: number,
	originalHeight: number,
	smartCrop: boolean
): Vips.Image {
	const targetWidth = resize.width;
	const targetHeight =
		resize.height || ( originalHeight / originalWidth ) * resize.width;

	// Cover the target without upscaling, as `thumbnail` does when cropping.
	const scale = Math.min(
		1,
		Math.max( targetWidth / originalWidth, targetHeight / originalHeight )
	);
	const resized = vips.Image.thumbnailBuffer(
		buffer,
		Math.ceil( originalWidth * scale ),
		{
			option_string: optionString,
			height: Math.ceil( originalHeight * scale ),
			size: 'down',
		}
	);

	const frameWidth = resized.width;
	const frameHeight = resized.pageHeight;
	const cropWidth = Math.min( frameWidth, Math.round( targetWidth ) );
	const cropHeight = Math.min( frameHeight, Math.round( targetHeight ) );

	let left: number;
	let top: number;
	if ( Array.isArray( resize.crop ) ) {
		( { left, top } = getCropOrigin(
			resize.crop,
			frameWidth,
			frameHeight,
			cropWidth,
			cropHeight
		) );
	} else if ( smartCrop ) {
		// Pick the area from the first frame. `smartcrop` reports where it
		// cut as a negative offset.
		const firstFrame = resized
			.crop( 0, 0, frameWidth, frameHeight )
			.smartcrop( cropWidth, cropHeight, { interesting: 'attention' } );
		left = -firstFrame.xoffset;
		top = -firstFrame.yoffset;
	} else {
		left = ( frameWidth - cropWidth ) / 2;
		top = ( frameHeight - cropHeight ) / 2;
	}
	left = Math.max( 0, Math.round( left ) );
	top = Math.max( 0, Math.round( top ) );

	const frames = [];
	for ( let i = 0; i < resized.height / frameHeight; i++ ) {
		frames.push(
			resized.crop( left, i * frameHeight + top, cropWidth, cropHeight )
		);
	}

	// `arrayjoin` keeps the first frame's metadata, such as the frame delays
	// and loop count, but not the new frame height. `setInt` mutates, so
	// produce a unique copy first.
	const animation = vips.Image.arrayjoin( frames, { across: 1 } ).copy();
	animation.setInt( 'page-height', cropHeight );
	return animation;
}

/**
 * Resizes an image using vips.
 *
 * UltraHDR JPEGs are auto-detected and preserved: libvips's `uhdrload*`
 * has higher priority than `jpegload*`, so `newFromBuffer`/`thumbnailBuffer`
 * decode the gain map alongside the base image, and `jpegsave*` delegates
 * to `uhdrsave*` on output when a gain map is attached.
 *
 * Sub-sizes of animated GIF and WebP images keep every frame when
 * `preserveAnimation` is set, as it is by default from the
 * `wp_generate_animated_image_subsizes` filter. Cropped sizes cut every
 * frame with the same rectangle. Animations whose decoded frames would not
 * fit the WASM heap flatten to the first frame, so the upload gets a static
 * sub-size rather than failing.
 * See https://github.com/WordPress/gutenberg/issues/80383.
 *
 * Without `preserveAnimation`, sub-sizes are generated from the first frame
 * only, matching WordPress core's server-side behavior: both GD and Imagick
 * flatten animated images when resizing. Re-encoding every frame takes
 * longer, and can produce sub-sizes larger than the original file.
 * See https://github.com/WordPress/gutenberg/issues/80266.
 *
 * @param id      Item ID.
 * @param buffer  Original file buffer.
 * @param type    Mime type.
 * @param resize  Resize options.
 * @param options Additional resize options.
 * @return Processed file data plus the old and new dimensions.
 */
export async function resizeImage(
	id: ItemId,
	buffer: ArrayBuffer,
	type: string,
	resize: ImageSizeCrop,
	options: ResizeImageOptions = {}
): Promise< {
	buffer: ArrayBuffer | ArrayBufferLike;
	width: number;
	height: number;
	originalWidth: number;
	originalHeight: number;
} > {
	const {
		smartCrop = false,
		quality = 0.82,
		stripMeta = true,
		maxBitdepth = 16,
		preserveAnimation = false,
	} = options;
	const ext = type.split( '/' )[ 1 ];

	inProgressOperations.add( id );

	try {
		const vips = await getVips();

		let strOptions = '';
		const loadOptions: LoadOptions< typeof type > = {};

		if ( preserveAnimation && supportsAnimation( type ) ) {
			strOptions = '[n=-1]';
			( loadOptions as LoadOptions< typeof type > ).n = -1;
		}

		// TODO: Report progress, see https://github.com/swissspidy/media-experiments/issues/327.
		const onProgress = () => {
			if ( ! inProgressOperations.has( id ) ) {
				image.kill = true;
			}
		};

		let image = vips.Image.newFromBuffer( buffer, strOptions, loadOptions );

		/*
		 * Decoding is lazy, so the frame count is known before any pixels are
		 * materialized. `[n=-1]` stacks every frame into one tall image, which
		 * for a long animation needs far more memory than the single-frame
		 * dimensions suggest. Rather than let the resize abort the whole
		 * upload when that exceeds the WASM heap, fall back to a first-frame
		 * sub-size, as WordPress core generates.
		 */
		let frames = 1;
		if ( strOptions ) {
			frames = image.pageHeight > 0 ? image.height / image.pageHeight : 1;
			const estimatedBytes =
				image.width * image.pageHeight * frames * BYTES_PER_PIXEL;
			if ( estimatedBytes > ANIMATION_MEMORY_BUDGET ) {
				logAnimationFallback(
					frames,
					image.width,
					image.pageHeight,
					estimatedBytes
				);
				strOptions = '';
				frames = 1;
				image = vips.Image.newFromBuffer( buffer, strOptions, {} );
			}
		}

		image.onProgress = onProgress;

		const { width, pageHeight } = image;

		// Detect high-bit-depth (10/12-bit) AVIF sources. `thumbnail` would
		// flatten these to 8-bit sRGB, so they are resized directly from the
		// decoded 16-bit image, which keeps full precision.
		const sourceBitdepth =
			'image/avif' === type ? getSourceBitdepth( image ) : 8;
		// The `image_max_bit_depth` filter can cap the output depth. When the
		// cap flattens the image to 8-bit anyway, the regular colour-managed
		// `thumbnail` path is used, matching standard-depth sources.
		const saveBitdepth =
			sourceBitdepth > 8
				? resolveSaveBitdepth( sourceBitdepth, maxBitdepth )
				: 8;
		const isHighBitDepth = saveBitdepth > 8;
		const sourceImage = image;

		if ( frames > 1 && resize.crop ) {
			image = resizeAndCropAnimation(
				vips,
				buffer,
				strOptions,
				resize,
				width,
				pageHeight,
				smartCrop
			);
			image.onProgress = onProgress;
		} else {
			image = applyResizeAndCrop(
				resize,
				width,
				pageHeight,
				smartCrop,
				( resizeWidth, thumbnailOptions ) => {
					if ( isHighBitDepth ) {
						const resized = resizeHighBitDepth(
							sourceImage,
							resizeWidth,
							thumbnailOptions
						);
						resized.onProgress = onProgress;
						return resized;
					}
					if ( strOptions ) {
						thumbnailOptions.option_string = strOptions;
					}
					const thumb = vips.Image.thumbnailBuffer(
						buffer,
						resizeWidth,
						thumbnailOptions
					);
					thumb.onProgress = onProgress;
					return thumb;
				}
			);
		}

		const saveOptions = buildSaveOptions( {
			type,
			quality,
			bitdepth: saveBitdepth,
			stripMeta,
			isPalette: isPaletteImage( sourceImage ),
		} );

		/*
		 * When writing an animated GIF, tune gifsave for speed and size:
		 * per-frame palette quantization dominates the re-encode cost, and
		 * the defaults can produce sub-sizes larger than the original file.
		 * Nearly all of that win comes from the lower effort, which is
		 * roughly 7x faster with no visible quality difference at sub-size
		 * dimensions. Rendering near-identical pixels as transparent adds a
		 * couple of percent off the file size for a negligible further loss.
		 *
		 * `interpalette_maxerror` is deliberately left at the libvips default
		 * (3). Raising it to reuse the previous frame's palette more often
		 * only pays off when successive palettes are already close; on an
		 * animation whose colours genuinely shift, frames reuse a palette
		 * that no longer fits and have to be dithered harder to compensate.
		 * Measured on a 48-frame colour-cycling GIF resized to 300px, a value
		 * of 16 was ~50% slower and more than doubled the mean per-pixel
		 * colour error against the default, to save 1.7% of the file size.
		 *
		 * This is keyed off the frame count rather than the option: the
		 * inter-frame tolerance means nothing for a single frame, so a static
		 * GIF would only pay the lower effort in worse compression.
		 * See https://github.com/WordPress/gutenberg/issues/80266.
		 */
		if ( frames > 1 && 'image/gif' === type ) {
			saveOptions.effort = 2;
			saveOptions.interframe_maxerror = 8;
		}

		let outBuffer;
		try {
			outBuffer = image.writeToBuffer( `.${ ext }`, saveOptions );
		} catch ( error ) {
			// A frame that fails to decode only surfaces here, when the
			// pipeline runs. Fall back to a first-frame sub-size, as for
			// animations over the memory budget.
			if ( ! strOptions || ! inProgressOperations.has( id ) ) {
				throw error;
			}
			// eslint-disable-next-line no-console -- Deliberately log the degradation.
			console.warn(
				'[vips] Generating a static sub-size from the first frame: a later frame of this animation could not be decoded.',
				error
			);
			return resizeImage( id, buffer, type, resize, {
				...options,
				preserveAnimation: false,
			} );
		}

		const result = {
			buffer: outBuffer.buffer,
			width: image.width,
			height: image.pageHeight,
			originalWidth: width,
			originalHeight: pageHeight,
		};

		// Only call after `image` is no longer being used.
		cleanup?.();

		return result;
	} finally {
		inProgressOperations.delete( id );
	}
}

/**
 * Information returned by getUltraHdrInfo() for a successfully probed
 * UltraHDR JPEG.
 */
interface UltraHdrInfo {
	width: number;
	height: number;
	/** HDR headroom in stops (log2 of the linear capacity). */
	hdrCapacity: number;
}

/**
 * Probes a JPEG to determine whether it is an UltraHDR image with an embedded
 * gain map.
 *
 * Returns dimensions and HDR headroom on success, or `null` if the buffer is
 * not a valid UltraHDR JPEG (no gain map, decode failure, or unsupported
 * format).
 *
 * @param buffer Image buffer.
 * @return UltraHDR info, or null when the buffer is not UltraHDR.
 */
export async function getUltraHdrInfo(
	buffer: ArrayBuffer
): Promise< UltraHdrInfo | null > {
	try {
		const vips = await getVips();
		const image = vips.Image.uhdrloadBuffer( buffer );
		if ( ! image.gainmap ) {
			cleanup?.();
			return null;
		}

		// `gainmap-hdr-capacity-max` is libultrahdr's linear-scale max capacity.
		// Convert to log2 stops so the value stored in attachment metadata
		// represents HDR headroom in stops.
		let hdrCapacityLinear = 1;
		try {
			hdrCapacityLinear = image.getDouble( 'gainmap-hdr-capacity-max' );
		} catch {
			// Field may be missing; fall back to no headroom.
		}
		const hdrCapacity =
			hdrCapacityLinear > 0 ? Math.log2( hdrCapacityLinear ) : 0;

		const info: UltraHdrInfo = {
			width: image.width,
			height: image.pageHeight,
			hdrCapacity,
		};

		cleanup?.();
		return info;
	} catch {
		// Not an UltraHDR image (or libultrahdr decoder unavailable).
		cleanup?.();
		return null;
	}
}

/**
 * Applies an EXIF orientation transform (2–8) to a libvips image.
 *
 * @param img         Image to transform.
 * @param orientation EXIF orientation value (1–8).
 * @return Transformed image, or the original image for orientation 1 / unknown.
 */
function applyExifOrientation(
	img: Vips.Image,
	orientation: number
): Vips.Image {
	// Apply transformation based on EXIF orientation.
	// See: https://exiftool.org/TagNames/EXIF.html#:~:text=0x0112,Orientation
	switch ( orientation ) {
		case 2:
			// Flipped horizontally
			return img.flipHor();
		case 3:
			// Rotated 180°
			return img.rot180();
		case 4:
			// Flipped vertically
			return img.flipVer();
		case 5:
			// Mirrored horizontally and rotated 270° CW (transpose).
			// The mirror is applied before the rotation, matching the
			// EXIF spec; the operand order matters for orientations 5/7.
			return img.flipHor().rot270();
		case 6:
			// Rotated 90° CW
			return img.rot90();
		case 7:
			// Mirrored horizontally and rotated 90° CW (transverse).
			// The mirror is applied before the rotation, matching the
			// EXIF spec; the operand order matters for orientations 5/7.
			return img.flipHor().rot90();
		case 8:
			// Rotated 90° CCW
			return img.rot270();
		default:
			// case 1 and default: no transformation needed
			return img;
	}
}

/**
 * Reads the EXIF orientation tag libvips copies through from the source.
 *
 * @param image Decoded vips image.
 * @return EXIF orientation value (1-8), or 1 when the tag is absent.
 */
function getExifOrientation( image: Vips.Image ): number {
	if ( image.getTypeof( 'orientation' ) === 0 ) {
		return 1;
	}
	try {
		return image.getInt( 'orientation' );
	} catch {
		return 1;
	}
}

/**
 * Rotates an image based on EXIF orientation value.
 *
 * EXIF orientation values:
 * 1 = Normal (no rotation needed)
 * 2 = Flipped horizontally
 * 3 = Rotated 180°
 * 4 = Flipped vertically
 * 5 = Rotated 90° CCW and flipped horizontally
 * 6 = Rotated 90° CW
 * 7 = Rotated 90° CW and flipped horizontally
 * 8 = Rotated 90° CCW
 *
 * @param id          Item ID.
 * @param buffer      Original file buffer.
 * @param type        Mime type.
 * @param orientation EXIF orientation value (1-8).
 * @return Rotated file data plus the new dimensions.
 */
export async function rotateImage(
	id: ItemId,
	buffer: ArrayBuffer,
	type: string,
	orientation: number
): Promise< {
	buffer: ArrayBuffer | ArrayBufferLike;
	width: number;
	height: number;
} > {
	const ext = type.split( '/' )[ 1 ];

	inProgressOperations.add( id );

	try {
		const vips = await getVips();

		let strOptions = '';
		const loadOptions: LoadOptions< typeof type > = {};

		// To ensure all frames are loaded in case the image is animated.
		if ( supportsAnimation( type ) ) {
			strOptions = '[n=-1]';
			( loadOptions as LoadOptions< typeof type > ).n = -1;
		}

		let image = vips.Image.newFromBuffer( buffer, strOptions, loadOptions );

		image.onProgress = () => {
			if ( ! inProgressOperations.has( id ) ) {
				image.kill = true;
			}
		};

		// Read these off the source, before the transforms below replace
		// `image` with their result.
		const isPalette = isPaletteImage( image );
		const gainmap = image.gainmap;

		image = applyExifOrientation( image, orientation );

		// For UltraHDR sources, also transform the attached gain map to match
		// the rotated/flipped base image. libvips pixel operations do not
		// transform attached gain maps automatically. See:
		// https://www.libvips.org/API/current/uhdr.html#a-la-carte-processing
		if ( gainmap && orientation >= 2 && orientation <= 8 ) {
			const rotatedGainmap = applyExifOrientation( gainmap, orientation );
			// setImage mutates, so produce a unique copy first.
			image = image.copy();
			image.setImage( 'gainmap', rotatedGainmap );
		}

		// The pixels have now been physically rotated, so strip the EXIF
		// orientation tag (which `newFromBuffer` copies through from the
		// source) to keep the output self-consistent. Otherwise a later
		// consumer that auto-rotates from EXIF could apply the rotation a
		// second time.
		image.remove( 'orientation' );

		const saveOptions: SaveOptions< typeof type > = {};

		// Keep indexed sources indexed, as the resize and convert paths do.
		// Rotating writes the full-size file, so losing the palette here
		// inflates the image the user actually uploaded.
		// See https://github.com/WordPress/gutenberg/issues/81895.
		if ( 'image/png' === type && isPalette ) {
			saveOptions.palette = true;
		}

		const outBuffer = image.writeToBuffer( `.${ ext }`, saveOptions );

		const result = {
			buffer: outBuffer.buffer,
			width: image.width,
			height: image.pageHeight,
		};

		// Only call after `image` is no longer being used.
		cleanup?.();

		return result;
	} finally {
		inProgressOperations.delete( id );
	}
}

/**
 * Applies a geometric operation to an image and, for UltraHDR sources, to
 * its attached gain map as well.
 *
 * libvips carries the gain map as image-valued metadata that geometric
 * operations copy through untouched, so it has to be transformed alongside
 * the base image or the two drift apart. The gain map can be smaller than
 * the base image, so `op` receives whichever image it runs on and must
 * derive any pixel coordinates from that image's own dimensions. See:
 * https://www.libvips.org/API/current/uhdr.html#a-la-carte-processing
 *
 * @param image Decoded vips image.
 * @param op    Operation to apply.
 * @return The transformed image.
 */
function transformWithGainmap(
	image: Vips.Image,
	op: ( input: Vips.Image ) => Vips.Image
): Vips.Image {
	const result = op( image );

	const gainmap = image.gainmap;
	const copy = result.copy;
	const setImage = result.setImage;
	if ( ! gainmap || ! copy || ! setImage ) {
		return result;
	}

	// setImage mutates, so produce a unique copy first.
	const output = copy.call( result );
	setImage.call( output, 'gainmap', op( gainmap ) );
	return output;
}

/**
 * Background colour for the canvas an arbitrary-angle rotation exposes.
 *
 * Transparent where the image has an alpha channel, white otherwise, which
 * is what WordPress core's GD editor produces for the same rotation. White
 * in CMYK is no ink, so zero in every band.
 *
 * @param image Decoded vips image.
 * @return Background pixel value, one entry per band.
 */
function getRotationBackground( image: Vips.Image ): number[] {
	if ( image.hasAlpha() || image.interpretation === 'cmyk' ) {
		return new Array( image.bands ).fill( 0 );
	}
	const max = image.format === 'ushort' ? 65535 : 255;
	return new Array( image.bands ).fill( max );
}

/**
 * Builds the vips operation for a single edit modifier.
 *
 * Rotation is clockwise-positive, matching the REST `/edit` endpoint. Right
 * angles use the exact `rot*` operations; anything else goes through the
 * interpolating `rotate`, whose output is the rotated image's bounding box,
 * the frame a following `crop` modifier is expressed in. Crop percentages
 * are rounded to whole pixels the way `edit_media_item()` does and clamped
 * so the rectangle never leaves the image.
 *
 * @param modifier Edit modifier.
 * @return Operation to apply, or null for an identity modifier.
 */
function getModifierOperation(
	modifier: ImageEditModifier
): ( ( input: Vips.Image ) => Vips.Image ) | null {
	switch ( modifier.type ) {
		case 'flip': {
			const { horizontal, vertical } = modifier.args.flip;
			if ( ! horizontal && ! vertical ) {
				return null;
			}
			return ( input ) => {
				let output = input;
				if ( horizontal ) {
					output = output.flipHor();
				}
				if ( vertical ) {
					output = output.flipVer();
				}
				return output;
			};
		}
		case 'rotate': {
			const angle = ( ( modifier.args.angle % 360 ) + 360 ) % 360;
			if ( angle === 0 ) {
				return null;
			}
			if ( angle === 90 ) {
				return ( input ) => input.rot90();
			}
			if ( angle === 180 ) {
				return ( input ) => input.rot180();
			}
			if ( angle === 270 ) {
				return ( input ) => input.rot270();
			}
			return ( input ) =>
				input.rotate( angle, {
					background: getRotationBackground( input ),
				} );
		}
		case 'crop': {
			const { left, top, width, height } = modifier.args;
			return ( input ) => {
				const inputWidth = input.width;
				const inputHeight = input.pageHeight;
				const cropLeft = Math.min(
					Math.max( 0, Math.round( ( inputWidth * left ) / 100 ) ),
					inputWidth - 1
				);
				const cropTop = Math.min(
					Math.max( 0, Math.round( ( inputHeight * top ) / 100 ) ),
					inputHeight - 1
				);
				const cropWidth = Math.min(
					Math.max( 1, Math.round( ( inputWidth * width ) / 100 ) ),
					inputWidth - cropLeft
				);
				const cropHeight = Math.min(
					Math.max( 1, Math.round( ( inputHeight * height ) / 100 ) ),
					inputHeight - cropTop
				);
				if (
					cropLeft === 0 &&
					cropTop === 0 &&
					cropWidth === inputWidth &&
					cropHeight === inputHeight
				) {
					return input;
				}
				return input.crop( cropLeft, cropTop, cropWidth, cropHeight );
			};
		}
		default:
			// Saving without the edit would lose it, so let the caller fall back.
			throw new Error(
				`Unsupported image edit: ${
					( modifier as { type: string } ).type
				}`
			);
	}
}

/**
 * Applies a list of edits to an image. Throws on an edit it does not support.
 *
 * Mirrors what `WP_REST_Attachments_Controller::edit_media_item()` does on
 * the server: any pending EXIF orientation is applied first, so the edits
 * run in the upright frame the user previewed, then the modifiers are
 * applied in order. The full-size result keeps its metadata (EXIF, ICC
 * profile), except the now stale EXIF thumbnail, and, for UltraHDR JPEGs,
 * its gain map, which is transformed in step with the base image.
 *
 * Only the first frame of an animated image is edited, as core's GD
 * editor does.
 *
 * @param id        Item ID.
 * @param buffer    Original file buffer.
 * @param type      Mime type.
 * @param modifiers Edits to apply, in order.
 * @param options   Edit options.
 * @return Edited file data plus the new dimensions.
 */
export async function editImage(
	id: ItemId,
	buffer: ArrayBuffer,
	type: string,
	modifiers: ImageEditModifier[],
	options: EditImageOptions = {}
): Promise< {
	buffer: ArrayBuffer | ArrayBufferLike;
	width: number;
	height: number;
} > {
	const { quality = 0.82 } = options;
	const ext = type.split( '/' )[ 1 ];

	inProgressOperations.add( id );

	try {
		const vips = await getVips();

		let image = vips.Image.newFromBuffer( buffer );

		image.onProgress = () => {
			if ( ! inProgressOperations.has( id ) ) {
				image.kill = true;
			}
		};

		// Read these off the source, before the transforms below replace
		// `image` with their result.
		const isPalette = isPaletteImage( image );
		const sourceBitdepth =
			'image/avif' === type ? getSourceBitdepth( image ) : 8;

		const orientation = getExifOrientation( image );
		if ( orientation !== 1 ) {
			image = transformWithGainmap( image, ( input ) =>
				applyExifOrientation( input, orientation )
			);
		}

		for ( const modifier of modifiers ) {
			const op = getModifierOperation( modifier );
			if ( op ) {
				image = transformWithGainmap( image, op );
			}
		}

		// The pixels are now upright, so drop the orientation tag copied
		// through from the source. Otherwise a later consumer that
		// auto-rotates from EXIF would apply the rotation a second time.
		image.remove( 'orientation' );

		// The embedded EXIF thumbnail still shows the unedited image, so
		// drop it. The rest of the EXIF, the ICC profile and any gain map
		// are kept.
		image.remove( 'jpeg-thumbnail-data' );

		const saveOptions = buildSaveOptions( {
			type,
			quality,
			bitdepth: sourceBitdepth,
			// This is the new full-size file, which core keeps intact;
			// only sub-sizes have their metadata stripped.
			stripMeta: false,
			isPalette,
		} );
		const outBuffer = image.writeToBuffer( `.${ ext }`, saveOptions );

		const result = {
			buffer: outBuffer.buffer,
			width: image.width,
			height: image.pageHeight,
		};

		// Only call after `image` is no longer being used.
		cleanup?.();

		return result;
	} finally {
		inProgressOperations.delete( id );
	}
}

/**
 * Determines whether an image has visible transparency.
 *
 * Channel presence alone is not enough: PNG encoders often retain an alpha
 * channel even when every pixel is fully opaque, and animated GIFs declare
 * a transparent color index for disposal-method frame compositing without
 * ever rendering a visibly transparent pixel. This check loads the first
 * frame (any transparency there is visible — there is no previous frame to
 * inherit from) and samples the alpha channel for an actually-transparent
 * pixel.
 *
 * @param buffer Original file object.
 * @return Whether any pixel in the image is partially or fully transparent.
 */
export async function hasTransparency(
	buffer: ArrayBuffer
): Promise< boolean > {
	const vips = await getVips();
	const image = vips.Image.newFromBuffer( buffer );

	if ( ! image.hasAlpha() ) {
		cleanup?.();
		return false;
	}

	// `min()` on the alpha band is one read of a single channel of frame 0.
	// For uchar (GIF/8-bit PNG) the opaque value is 255; 16-bit PNGs (rare
	// inputs here) use 65535. Anything lower means at least one pixel is
	// transparent.
	const alpha = image.extractBand( image.bands - 1 );
	const minAlpha = alpha.min();
	const opaqueValue = image.format === 'ushort' ? 65535 : 255;

	cleanup?.();

	return minAlpha < opaqueValue;
}

/**
 * Encodes raw RGBA pixels as a JPEG, optionally carrying over the EXIF block
 * from the file the pixels were decoded from.
 *
 * This backs the HEIC upload path: wasm-vips ships no HEVC decoder, so the
 * browser decodes HEIC to pixels with its platform codecs, and a canvas
 * re-encode would drop all metadata. libvips reads the source's EXIF from the
 * container header alone, so no HEVC decoding is needed here either.
 *
 * @param id      Item ID.
 * @param pixels  Tightly packed 8-bit RGBA pixel data, as returned by `ImageData.data`.
 * @param width   Image width in pixels.
 * @param height  Image height in pixels.
 * @param options Encoding options.
 * @return JPEG file data.
 */
export async function encodePixelsAsJpeg(
	id: ItemId,
	pixels: ArrayBuffer,
	width: number,
	height: number,
	options: EncodePixelsOptions = {}
): Promise< ArrayBuffer | ArrayBufferLike > {
	const { quality = 0.82, metadataSource } = options;

	inProgressOperations.add( id );

	try {
		const vips = await getVips();

		// JPEG has no alpha channel and decoded photo pixels are opaque, so
		// the alpha band is dropped rather than flattened.
		const image = vips.Image.newFromMemory(
			new Uint8Array( pixels ),
			width,
			height,
			4,
			vips.BandFormat.uchar
		)
			.extractBand( 0, { n: 3 } )
			.copy( { interpretation: vips.Interpretation.srgb } );

		image.onProgress = () => {
			if ( ! inProgressOperations.has( id ) ) {
				image.kill = true;
			}
		};

		if ( metadataSource ) {
			copyExif( vips, metadataSource, image );
		}

		const outBuffer = image.jpegsaveBuffer( {
			Q: quality * 100,
			// The source metadata was copied in deliberately; keep it.
			keep: 'all',
		} );
		const result = outBuffer.buffer;

		cleanup?.();

		return result;
	} finally {
		inProgressOperations.delete( id );
	}
}

/**
 * Copies the EXIF block of an image file onto a decoded image, resetting the
 * orientation to 1 as the destination pixels are already upright.
 *
 * Only the source header is read, so this works for formats libvips can parse
 * but not decode (HEIC with HEVC tiles). A source without EXIF, or one libvips
 * cannot parse, leaves the destination untouched.
 *
 * @param vips   The vips instance.
 * @param source Raw bytes of the source image file.
 * @param image  Decoded image to receive the EXIF block.
 */
function copyExif(
	vips: typeof Vips,
	source: ArrayBuffer,
	image: Vips.Image
): void {
	try {
		// `unlimited` lifts libheif's item-count limits, which the many tiles
		// and auxiliary items of a phone HEIC exceed. Only the header is
		// parsed here, so the decode-time guard it disables does not apply.
		const sourceImage = vips.Image.newFromBuffer( source, '[unlimited]' );
		image.setBlob( 'exif-data', sourceImage.getBlob( 'exif-data' ) );
		image.setInt( 'orientation', 1 );
	} catch {
		// Best effort: the JPEG is still valid without metadata.
	}
}

// Re-export with vips prefix for worker module compatibility.
// The worker loader expects these prefixed names.
export {
	convertImageFormat as vipsConvertImageFormat,
	compressImage as vipsCompressImage,
	resizeImage as vipsResizeImage,
	rotateImage as vipsRotateImage,
	editImage as vipsEditImage,
	hasTransparency as vipsHasTransparency,
	getUltraHdrInfo as vipsGetUltraHdrInfo,
	encodePixelsAsJpeg as vipsEncodePixelsAsJpeg,
	cancelOperations as vipsCancelOperations,
};
