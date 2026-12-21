/**
 * A step before `core/upload` that generates a CSS-gradient low-quality
 * image placeholder (LQIP) for an image in the browser and sends it along
 * with the upload.
 *
 * The encoder below is a JavaScript port of the PHP implementation in the
 * WordPress Performance plugin's dominant-color-images feature
 * (`lqip-generator.php`), which itself ports the algorithm from Kalabasa's
 * leanrada.com `common.css`. Given identical base and grid RGB inputs, both
 * encoders produce the same integer. The sampling that produces those
 * inputs mirrors the Performance plugin's VIPS and Imagick editors, which
 * both thumbnail the image to 1x1 for the base colour and resize it to
 * 3x2 for the grid (then sharpen — see below).
 *
 * Sampling is done with canvas in the browser
 * (`createImageBitmap` + `OffscreenCanvas`). The decoded bitmap is
 * read back in natural-size strips and every pixel is accumulated
 * into exact box (area) averages in linear light, matching the
 * Performance plugin's PHP editors: the GD editor averages in linear
 * light, and the Imagick/VIPS editors thumbnail to 1x1 and resize
 * to 3x2. A canvas downscale cannot be used for those averages:
 * `drawImage` from an `ImageBitmap` point-samples (bilinear
 * footprint, no area averaging) in Chromium, so for the 300x199
 * cherry-blossom JPEG fixture its 1x1 result is (205,115,103)
 * against the true area average (208,181,189) — an
 * `HTMLImageElement` draw does average, the bitmap draw does not.
 * Box accumulation from the strip readback is exact area averaging
 * and gives the reference placeholder integer -92437 for that
 * image through the unchanged encoder. The sharpen the PHP
 * Imagick/VIPS editors apply to the 3x2 grid is still omitted,
 * because canvas has no sharpen; that remains a divergence from
 * the server editors.
 *
 * Whatever reaches `additionalData` is sent to the server as fields of
 * the upload request, which the plugin's PHP side accepts as
 * `dominant_color` and `lqip` on the media endpoint, mirroring what the
 * Performance plugin stores: the hex colour always, the integer only
 * when the image has no transparency.
 */
( function () {
	const { registerUploadOperation } = wp.uploadMedia;
	const { __ } = wp.i18n;

	/**
	 * Still-raster MIME types an LQIP is generated for, mirroring the
	 * Performance plugin's supported list. SVG is excluded because it is
	 * resolution-independent and may be transparent, and HEIC/HEIF are
	 * excluded by the `originalHeicFile` check in `plan()` because they
	 * are converted to JPEG during upload preparation, so the file the
	 * LQIP would ride along with is not the file that was sampled.
	 */
	const SUPPORTED_MIME_TYPES = [
		'image/jpeg',
		'image/png',
		'image/webp',
		'image/gif',
		'image/avif',
	];

	/**
	 * Rows drawn at a time when accumulating the full-resolution
	 * bitmap. Accumulating in strips keeps the canvas small
	 * however large the photo is.
	 */
	const STRIP_HEIGHT = 256;

	/**
	 * Clamp and round a channel value to an integer in [0, 255].
	 *
	 * The PHP encoder receives integers; rounding here keeps the JS
	 * encoder in parity when handed values from canvas sampling.
	 *
	 * @param {number} value Channel value.
	 * @return {number} Integer channel value in [0, 255].
	 */
	function clampChannel( value ) {
		return Math.min( 255, Math.max( 0, Math.round( value ) ) );
	}

	/**
	 * Linearise one sRGB channel (IEC 61966-2-1 gamma decoding).
	 *
	 * @param {number} channel Channel value, 0-255.
	 * @return {number} Linear-light channel value, 0-1.
	 */
	function srgbChannelToLinear( channel ) {
		const normalized = channel / 255;
		return normalized >= 0.04045
			? ( ( normalized + 0.055 ) / 1.055 ) ** 2.4
			: normalized / 12.92;
	}

	/**
	 * Precomputed linear-light values for every 8-bit sRGB channel,
	 * so the per-pixel strip accumulation below needs no `Math.pow`
	 * per pixel. Built once from `srgbChannelToLinear`.
	 */
	const SRGB_CHANNEL_TO_LINEAR = Array.from(
		{ length: 256 },
		( _unused, channel ) => srgbChannelToLinear( channel )
	);

	/**
	 * Convert one linear-light channel back to an 8-bit sRGB value,
	 * mirroring the PHP GD editor's linear-to-sRGB conversion.
	 *
	 * @param {number} value Linear-light channel value, 0-1.
	 * @return {number} Integer channel value in [0, 255].
	 */
	function linearChannelToSrgb( value ) {
		return clampChannel(
			( value <= 0.0031308
				? 12.92 * value
				: 1.055 * value ** ( 1 / 2.4 ) - 0.055 ) * 255
		);
	}

	/**
	 * Convert an sRGB colour to OKLab.
	 *
	 * @param {number} r Red channel, 0-255.
	 * @param {number} g Green channel, 0-255.
	 * @param {number} b Blue channel, 0-255.
	 * @return {{L: number, a: number, b: number}} The OKLab colour.
	 */
	function rgbToOklab( r, g, b ) {
		const rLin = srgbChannelToLinear( clampChannel( r ) );
		const gLin = srgbChannelToLinear( clampChannel( g ) );
		const bLin = srgbChannelToLinear( clampChannel( b ) );

		// Linear RGB → LMS (cube-root in one step).
		const l =
			( 0.4122214708 * rLin +
				0.5363325363 * gLin +
				0.0514459929 * bLin ) **
			( 1 / 3 );
		const m =
			( 0.2119034982 * rLin +
				0.6806995451 * gLin +
				0.1073969566 * bLin ) **
			( 1 / 3 );
		const s =
			( 0.0883024619 * rLin +
				0.2817188376 * gLin +
				0.6299787005 * bLin ) **
			( 1 / 3 );

		return {
			L: l * 0.2104542553 + m * 0.793617785 + s * -0.0040720468,
			a: l * 1.9779984951 + m * -2.428592205 + s * 0.4505937099,
			b: l * 0.0259040371 + m * 0.7827717662 + s * -0.808675766,
		};
	}

	/**
	 * Decode packed bits back to OKLab values.
	 *
	 * @param {number} ll  2-bit lightness index, 0-3.
	 * @param {number} aaa 3-bit a-axis index, 0-7.
	 * @param {number} bbb 3-bit b-axis index, 0-7.
	 * @return {{L: number, a: number, b: number}} The OKLab colour the
	 *         bits represent.
	 */
	function bitsToLab( ll, aaa, bbb ) {
		return {
			L: ( ll / 3 ) * 0.6 + 0.2,
			a: ( aaa / 8 ) * 0.7 - 0.35,
			b: ( ( bbb + 1 ) / 8 ) * 0.7 - 0.35,
		};
	}

	/**
	 * Scale a chroma component for perceptual difference calculation.
	 *
	 * @param {number} x      The component value.
	 * @param {number} chroma The chroma (sqrt(a²+b²)) of the colour.
	 * @return {number} The scaled component.
	 */
	function scaleComponentForDiff( x, chroma ) {
		return x / ( 1e-6 + chroma ** 0.5 );
	}

	/**
	 * Brute-force search for the 8-bit (2+3+3) combination that best
	 * approximates the given OKLab target colour.
	 *
	 * Iteration is in ll/aaa/bbb ascending order and the comparison is a
	 * strict `<`, so ties keep the earliest combination — both details
	 * are load-bearing for parity with the PHP implementation.
	 *
	 * @param {number} targetL Target L channel.
	 * @param {number} targetA Target a channel.
	 * @param {number} targetB Target b channel.
	 * @return {{ll: number, aaa: number, bbb: number}} The best-fitting
	 *         bits.
	 */
	function findOklabBits( targetL, targetA, targetB ) {
		const targetChroma = Math.hypot( targetA, targetB );
		const scaledTargetA = scaleComponentForDiff( targetA, targetChroma );
		const scaledTargetB = scaleComponentForDiff( targetB, targetChroma );

		let bestBits = { ll: 0, aaa: 0, bbb: 0 };
		let bestDiff = Infinity;

		for ( let ll = 0; ll <= 3; ll++ ) {
			for ( let aaa = 0; aaa <= 7; aaa++ ) {
				for ( let bbb = 0; bbb <= 7; bbb++ ) {
					const lab = bitsToLab( ll, aaa, bbb );
					const chroma = Math.hypot( lab.a, lab.b );

					const grayPenalty = aaa === 4 && bbb === 3 ? 0.04 : 0;

					const scaledA = scaleComponentForDiff( lab.a, chroma );
					const scaledB = scaleComponentForDiff( lab.b, chroma );

					const diff =
						grayPenalty +
						Math.sqrt(
							( lab.L - targetL ) ** 2 +
								( scaledA - scaledTargetA ) ** 2 +
								( scaledB - scaledTargetB ) ** 2
						);

					if ( diff < bestDiff ) {
						bestDiff = diff;
						bestBits = { ll, aaa, bbb };
					}
				}
			}
		}

		return bestBits;
	}

	/**
	 * Generate an LQIP integer from a base colour and 6 grid pixels.
	 *
	 * The grid pixels are in left-to-right, top-to-bottom order. Each
	 * channel is clamped and rounded to an integer first, matching the
	 * integer inputs the PHP encoder receives.
	 *
	 * @param {{r: number, g: number, b: number}}        rgb     Base colour, channels 0-255.
	 * @param {Array<{r: number, g: number, b: number}>} gridRgb 6 grid cell colours, channels 0-255.
	 * @return {number} LQIP integer in the range [-524288, 524287].
	 */
	function generateLqip( rgb, gridRgb ) {
		const baseLab = rgbToOklab( rgb.r, rgb.g, rgb.b );
		const bits = findOklabBits( baseLab.L, baseLab.a, baseLab.b );
		const base = bitsToLab( bits.ll, bits.aaa, bits.bbb );

		// Compute relative lightness for each grid cell.
		const values = gridRgb.map( ( cellRgb ) => {
			const cellLab = rgbToOklab( cellRgb.r, cellRgb.g, cellRgb.b );
			return Math.max( 0, Math.min( 1, 0.5 + cellLab.L - base.L ) );
		} );

		// Pack 6 × 2-bit cell values + 8-bit base colour. The order
		// ca..cf (<<18..<<8), ll (<<6), aaa (<<3), bbb matches both the
		// PHP encoder and the CSS decoder. Written arithmetically
		// rather than with bitwise operators, which lint forbids; the
		// values are small non-negative integers well inside exact
		// double range, so the result is identical.
		const { ll, aaa, bbb } = bits;
		let lqip =
			-( 2 ** 19 ) +
			( ll % 4 ) * 2 ** 6 +
			( aaa % 8 ) * 2 ** 3 +
			( bbb % 8 );
		values.forEach( ( value, index ) => {
			lqip += ( Math.round( value * 3 ) % 4 ) * 2 ** ( 18 - index * 2 );
		} );

		return lqip;
	}

	/**
	 * Decode a file into an ImageBitmap, honouring EXIF orientation
	 * where the browser supports the option.
	 *
	 * @param {File} file Source image file.
	 * @return {Promise<ImageBitmap>} The decoded bitmap. Caller must
	 *         call `close()` on it.
	 */
	async function decodeBitmap( file ) {
		try {
			return await createImageBitmap( file, {
				imageOrientation: 'from-image',
			} );
		} catch {
			// The option may be unsupported, or the file undecodable; a
			// plain retry separates the two only by failing again, and
			// the caller treats both as "no LQIP".
			return createImageBitmap( file );
		}
	}

	/**
	 * Format an RGB colour as a lowercase hex string, like `#00ff00`.
	 *
	 * @param {{r: number, g: number, b: number}} rgb Colour, channels 0-255.
	 * @return {string} The hex colour.
	 */
	function rgbToHex( rgb ) {
		const channel = ( value ) =>
			clampChannel( value ).toString( 16 ).padStart( 2, '0' );
		return '#' + channel( rgb.r ) + channel( rgb.g ) + channel( rgb.b );
	}

	/**
	 * Sample an image file for its dominant colour and LQIP integer.
	 *
	 * The bitmap is read back in strips at natural size and every
	 * pixel is accumulated there, in linear light, into an overall
	 * average, an opaque-only average, and per-cell averages for
	 * the 3x2 grid. The base colour is the opaque-only average when
	 * any pixel is opaque and the overall average otherwise,
	 * matching the GD editor's two-pass semantics. The grid cell
	 * columns are the ranges [floor(i*width/3),
	 * floor((i+1)*width/3)) for i 0-2 and the cell rows are
	 * [0, floor(height/2)) and [floor(height/2), height), so every
	 * pixel belongs to exactly one cell even when the size does
	 * not divide evenly. A cell that is empty on a degenerate
	 * image (width < 3 or height < 2) falls back to the base
	 * colour.
	 *
	 * Transparency is any alpha below 255 anywhere (no single
	 * transparent pixel is averaged away by downscaling). Any
	 * transparency suppresses the LQIP integer but not the
	 * dominant colour, matching what the PHP side stores. The PHP
	 * Imagick/VIPS editors sharpen the 3x2 grid afterwards; canvas
	 * has no sharpen, so that step is still omitted.
	 *
	 * This never throws: any failure (no canvas APIs, decode failure,
	 * abort) resolves to undefined so an upload can never fail because
	 * its placeholder did.
	 *
	 * @param {File}        file     Source image file.
	 * @param {AbortSignal} [signal] Optional abort signal.
	 * @return {Promise<{dominantColor: string, lqip?: number}|undefined>}
	 *         The hex dominant colour and, for opaque images, the LQIP
	 *         integer; or undefined when no values could be generated.
	 */
	async function getLqipValuesFromFile( file, signal ) {
		if ( signal?.aborted || typeof createImageBitmap === 'undefined' ) {
			return undefined;
		}

		let bitmap;
		try {
			bitmap = await decodeBitmap( file );
		} catch {
			return undefined;
		}

		try {
			const { width, height } = bitmap;
			if ( signal?.aborted || width === 0 || height === 0 ) {
				return undefined;
			}

			// Cell column ranges [floor(i*width/3),
			// floor((i+1)*width/3)) and row ranges
			// [0, floor(height/2)) and [floor(height/2), height):
			// every pixel belongs to exactly one cell, including on
			// sizes that do not divide evenly by 3 or 2.
			const columnBounds = [
				0,
				Math.floor( width / 3 ),
				Math.floor( ( 2 * width ) / 3 ),
				width,
			];
			const rowBoundary = Math.floor( height / 2 );

			// Strip accumulation: every pixel, at natural size, in
			// strips drawn from the bitmap so the canvas stays
			// small. Averages accumulate in linear light (the GD
			// editor averages in linear light), one lookup per
			// channel, never a full-bitmap downscale draw.
			let hasTransparency = false;
			let totalR = 0;
			let totalG = 0;
			let totalB = 0;
			let totalCount = 0;
			let opaqueR = 0;
			let opaqueG = 0;
			let opaqueB = 0;
			let opaqueCount = 0;
			const cellSums = Array.from( { length: 6 }, () => ( {
				r: 0,
				g: 0,
				b: 0,
				count: 0,
			} ) );
			for ( let stripY = 0; stripY < height; stripY += STRIP_HEIGHT ) {
				if ( signal?.aborted ) {
					return undefined;
				}
				const stripHeight = Math.min( STRIP_HEIGHT, height - stripY );
				const stripCanvas = new OffscreenCanvas( width, stripHeight );
				const stripCtx = stripCanvas.getContext( '2d', {
					willReadFrequently: true,
				} );
				if ( ! stripCtx ) {
					return undefined;
				}
				stripCtx.drawImage(
					bitmap,
					0,
					stripY,
					width,
					stripHeight,
					0,
					0,
					width,
					stripHeight
				);
				const stripData = stripCtx.getImageData(
					0,
					0,
					width,
					stripHeight
				).data;
				for ( let row = 0; row < stripHeight; row++ ) {
					const cellRow = stripY + row < rowBoundary ? 0 : 1;
					const rowOffset = row * width * 4;
					// Walk the row segment by cell segment, so the
					// cell column needs no per-pixel division.
					for ( let cellCol = 0; cellCol < 3; cellCol++ ) {
						const cell = cellSums[ cellRow * 3 + cellCol ];
						const xStart = columnBounds[ cellCol ];
						const xEnd = columnBounds[ cellCol + 1 ];
						for ( let x = xStart; x < xEnd; x++ ) {
							const i = rowOffset + x * 4;
							const rLin =
								SRGB_CHANNEL_TO_LINEAR[ stripData[ i ] ];
							const gLin =
								SRGB_CHANNEL_TO_LINEAR[ stripData[ i + 1 ] ];
							const bLin =
								SRGB_CHANNEL_TO_LINEAR[ stripData[ i + 2 ] ];
							totalR += rLin;
							totalG += gLin;
							totalB += bLin;
							totalCount++;
							cell.r += rLin;
							cell.g += gLin;
							cell.b += bLin;
							cell.count++;
							if ( stripData[ i + 3 ] === 255 ) {
								opaqueR += rLin;
								opaqueG += gLin;
								opaqueB += bLin;
								opaqueCount++;
							} else {
								hasTransparency = true;
							}
						}
					}
				}
			}
			if ( signal?.aborted ) {
				return undefined;
			}

			const averageToRgb = ( rSum, gSum, bSum, count ) => ( {
				r: linearChannelToSrgb( rSum / count ),
				g: linearChannelToSrgb( gSum / count ),
				b: linearChannelToSrgb( bSum / count ),
			} );

			// Base colour: the opaque-only average when any pixel
			// is opaque, otherwise the overall average (the GD
			// editor's two-pass semantics).
			const base =
				opaqueCount > 0
					? averageToRgb( opaqueR, opaqueG, opaqueB, opaqueCount )
					: averageToRgb( totalR, totalG, totalB, totalCount );
			const dominantColor = rgbToHex( base );

			if ( hasTransparency ) {
				// The gradient would show through transparent areas,
				// so only the dominant colour is sent, matching the
				// PHP side.
				return { dominantColor };
			}
			if ( signal?.aborted ) {
				return undefined;
			}

			// Grid: the per-cell box averages. A cell with no
			// pixels (degenerate tiny images) falls back to the
			// base colour; with no transparency every non-empty
			// cell count is positive by construction.
			const grid = cellSums.map( ( cell ) =>
				cell.count > 0
					? averageToRgb( cell.r, cell.g, cell.b, cell.count )
					: base
			);

			return {
				dominantColor,
				lqip: generateLqip( base, grid ),
			};
		} catch {
			return undefined;
		} finally {
			bitmap.close();
		}
	}

	registerUploadOperation( 'gutenberg-test/generate-lqip', {
		label: __( 'Generating placeholder' ),
		concurrency: 'image',

		plan( item ) {
			if ( item.parentId || item.originalHeicFile ) {
				return;
			}
			if ( ! SUPPORTED_MIME_TYPES.includes( item.file.type ) ) {
				return;
			}
			return { before: 'core/upload' };
		},

		async handler( item, args, context ) {
			if ( item.parentId ) {
				return;
			}
			const existing = item.additionalData ?? {};
			const values = await getLqipValuesFromFile(
				item.file,
				context?.signal
			);
			if ( ! values ) {
				return;
			}
			// A value the caller already supplied is the single
			// authoritative write and is never replaced.
			const additionalData = { ...existing };
			if ( existing.dominant_color === undefined ) {
				additionalData.dominant_color = values.dominantColor;
			}
			if ( values.lqip !== undefined && existing.lqip === undefined ) {
				additionalData.lqip = values.lqip;
			}
			if (
				additionalData.dominant_color === existing.dominant_color &&
				additionalData.lqip === existing.lqip
			) {
				return;
			}
			return { additionalData };
		},
	} );
} )();
