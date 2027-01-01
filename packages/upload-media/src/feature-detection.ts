import type { ImageDimensions } from './get-image-dimensions';

interface NavigatorNetworkInformation {
	saveData: boolean;
	effectiveType: 'slow-2g' | '2g' | '3g' | '4g';
}

interface NavigatorExtended extends Navigator {
	deviceMemory?: number;
	connection?: NavigatorNetworkInformation;
}

/**
 * Result of client-side media processing support detection.
 */
export interface FeatureDetectionResult {
	/**
	 * Whether client-side media processing is supported.
	 */
	supported: boolean;
	/**
	 * Reason why client-side media processing is not supported (if applicable).
	 */
	reason?: string;
}

/**
 * Cached result of feature detection.
 */
let cachedResult: FeatureDetectionResult | null = null;

// The browser may report a blocked worker after the synchronous check returns.
let workerSupport: Promise< boolean > | undefined;

// Don't hold up uploads indefinitely if the worker never responds.
const WORKER_TEST_TIMEOUT = 5000;

const workerErrors = {
	start: 'Could not start a blob URL worker. The Content Security Policy (worker-src) may restrict workers.',
	fetch: 'The worker could not fetch a blob URL. The Content Security Policy (connect-src) may restrict requests.',
	compile:
		'The worker could not compile WebAssembly. The Content Security Policy (script-src) may restrict compilation.',
	timeout: 'The media processing worker check timed out.',
};

// Like vips, fetch the WebAssembly bytes from a blob URL inside a module
// worker. An empty WASM module (magic number and version) is enough to
// check compilation without loading vips itself.
const workerTest = `
	let failure = 'fetch';
	const bytes = new Uint8Array( [ 0, 97, 115, 109, 1, 0, 0, 0 ] );
	const url = URL.createObjectURL( new Blob( [ bytes ] ) );
	try {
		const response = await fetch( url );
		const buffer = await response.arrayBuffer();
		failure = 'compile';
		await WebAssembly.compile( buffer );
		failure = null;
	} catch {
		// Report the operation that failed.
	} finally {
		URL.revokeObjectURL( url );
	}
	postMessage( failure );
`;

/**
 * Detects whether the browser supports client-side media processing.
 *
 * Checks (in order of evaluation):
 * 1. WebAssembly support (required for wasm-vips).
 * 2. SharedArrayBuffer support (required for WASM threading; relies on
 *    cross-origin isolation headers being set).
 * 3. Web Worker support (baseline requirement for the processing worker).
 * 4. Device memory: disables on devices reporting ≤ 2 GB of RAM.
 * 5. Hardware concurrency: disables on devices reporting fewer than 2 CPU cores.
 * 6. Network conditions: disables when the data saver flag is on, or when the
 *    connection's effective type is `slow-2g` or `2g`.
 * 7. A blob URL worker must be able to fetch and compile WebAssembly.
 *    The first result can be `supported: true` while the worker is running.
 *    Later calls return the corrected result.
 *
 * Results are cached after the first call. Use `clearFeatureDetectionCache()` to reset.
 *
 * @return Feature detection result with supported status and reason if not supported.
 */
export function detectClientSideMediaSupport(): FeatureDetectionResult {
	// Return cached result if available.
	if ( cachedResult !== null ) {
		return cachedResult;
	}

	// Check WebAssembly support.
	if ( typeof WebAssembly === 'undefined' ) {
		cachedResult = {
			supported: false,
			reason: 'WebAssembly is not supported in this browser.',
		};
		return cachedResult;
	}

	// Check SharedArrayBuffer support (required for WASM threading).
	if ( typeof SharedArrayBuffer === 'undefined' ) {
		cachedResult = {
			supported: false,
			reason: 'SharedArrayBuffer is not available. This may be due to missing cross-origin isolation headers.',
		};
		return cachedResult;
	}

	// Check Web Worker support.
	if ( typeof Worker === 'undefined' ) {
		cachedResult = {
			supported: false,
			reason: 'Web Workers are not supported in this browser.',
		};
		return cachedResult;
	}

	// Check device memory.
	if (
		typeof navigator !== 'undefined' &&
		'deviceMemory' in navigator &&
		( navigator as NavigatorExtended ).deviceMemory! <= 2
	) {
		cachedResult = {
			supported: false,
			reason: 'Device has insufficient memory for client-side media processing.',
		};
		return cachedResult;
	}

	// Check hardware concurrency (number of CPU cores).
	if (
		typeof navigator !== 'undefined' &&
		'hardwareConcurrency' in navigator &&
		navigator.hardwareConcurrency < 2
	) {
		cachedResult = {
			supported: false,
			reason: 'Device has insufficient CPU cores for client-side media processing.',
		};
		return cachedResult;
	}

	// Check network conditions.
	if ( typeof navigator !== 'undefined' ) {
		const connection = ( navigator as NavigatorExtended ).connection;
		if ( connection ) {
			if ( connection.saveData ) {
				cachedResult = {
					supported: false,
					reason: 'Data saver mode is enabled.',
				};
				return cachedResult;
			}
			if (
				connection.effectiveType === 'slow-2g' ||
				connection.effectiveType === '2g'
			) {
				cachedResult = {
					supported: false,
					reason: 'Network connection is too slow for client-side media processing.',
				};
				return cachedResult;
			}
		}
	}

	if ( typeof window !== 'undefined' ) {
		let testWorker: Worker;
		try {
			const testBlob = new Blob( [ workerTest ], {
				type: 'application/javascript',
			} );
			const testUrl = URL.createObjectURL( testBlob );
			try {
				testWorker = new Worker( testUrl, { type: 'module' } );
			} finally {
				URL.revokeObjectURL( testUrl );
			}
		} catch {
			cachedResult = { supported: false, reason: workerErrors.start };
			return cachedResult;
		}

		const probe = new Promise< boolean >( ( resolve ) => {
			const finish = ( failure: keyof typeof workerErrors | null ) => {
				clearTimeout( timer );
				testWorker.terminate();
				// Clearing the cache may have started a new probe.
				if ( failure && workerSupport === probe ) {
					cachedResult = {
						supported: false,
						reason: workerErrors[ failure ],
					};
				}
				resolve( failure === null );
			};
			const timer = setTimeout(
				() => finish( 'timeout' ),
				WORKER_TEST_TIMEOUT
			);
			testWorker.onmessage = ( event ) => finish( event.data );
			testWorker.onerror = () => finish( 'start' );
		} );
		workerSupport = probe;
	}

	cachedResult = { supported: true };
	return cachedResult;
}

/**
 * Returns whether client-side media processing is supported.
 *
 * This is a convenience function that returns just the boolean result.
 *
 * @return Whether client-side media processing is supported.
 */
export function isClientSideMediaSupported(): boolean {
	return detectClientSideMediaSupport().supported;
}

/**
 * Checks support for uploads made directly through the store and waits for
 * the worker if the synchronous checks passed.
 *
 * @return Whether client-side media processing is supported.
 */
export function isClientSideMediaSupportedAsync(): Promise< boolean > {
	const { supported } = detectClientSideMediaSupport();
	return workerSupport ?? Promise.resolve( supported );
}

/**
 * Detects whether the browser can decode HEIC images via canvas APIs.
 *
 * This checks for createImageBitmap and OffscreenCanvas support,
 * which are sufficient to convert HEIC to JPEG without VIPS/WASM.
 * Safari supports both APIs and can natively decode HEIC via
 * createImageBitmap(), leveraging macOS platform codecs.
 *
 * @return Whether HEIC canvas-based processing is supported.
 */
export function isHeicCanvasSupported(): boolean {
	return (
		typeof createImageBitmap !== 'undefined' &&
		typeof OffscreenCanvas !== 'undefined'
	);
}

/**
 * Clears the cached feature detection result.
 *
 * This is primarily useful for testing purposes.
 */
export function clearFeatureDetectionCache(): void {
	cachedResult = null;
	workerSupport = undefined;
}

/**
 * Estimated bytes of WASM memory required per decoded pixel.
 *
 * A decoded image needs roughly width * height * 4 bytes (RGBA) in memory,
 * plus additional working buffers while vips processes and re-encodes it.
 * Four bytes per pixel is a deliberately conservative lower bound.
 */
const BYTES_PER_PIXEL = 4;

/**
 * Memory budget (in bytes) for processing interlaced images client-side.
 *
 * wasm-vips can grow its WASM memory up to 2 GiB, but growth can fail on
 * memory-constrained devices. Progressive JPEGs and Adam7-interlaced PNGs
 * cannot be decoded with shrink-on-load, so the entire image must be buffered
 * at once. A tighter ~0.75 GiB budget leaves headroom for the encode step and
 * avoids the out-of-memory failures these images hit.
 */
const INTERLACED_MEMORY_BUDGET = 0.75 * 1024 * 1024 * 1024;

/**
 * Memory budget (in bytes) for processing non-interlaced images client-side.
 *
 * Baseline images can be shrunk during decode, so vips needs far less peak
 * memory. A generous ~1.5 GiB budget acts as a backstop against extreme sizes
 * while leaving the vast majority of real-world uploads on the client.
 */
const BASELINE_MEMORY_BUDGET = 1.5 * 1024 * 1024 * 1024;

/**
 * Determines whether an image is too large to process client-side.
 *
 * Very large images, especially interlaced/progressive ones, can exceed the
 * 2 GiB wasm-vips memory ceiling and fail to process. Such images are better
 * handled by the server, which has no comparable per-image memory ceiling.
 *
 * @param dimensions The image's parsed dimensions and interlacing.
 * @return Whether the image's estimated memory use exceeds the client budget.
 */
export function exceedsClientProcessingMemory(
	dimensions: ImageDimensions
): boolean {
	const { width, height, interlaced } = dimensions;
	const estimatedBytes = width * height * BYTES_PER_PIXEL;
	const budget = interlaced
		? INTERLACED_MEMORY_BUDGET
		: BASELINE_MEMORY_BUDGET;
	return estimatedBytes > budget;
}
