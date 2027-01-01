import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRegistry } from '@wordpress/data';
import { unlock } from '../lock-unlock';
import { store as uploadStore } from '../store';
import {
	detectClientSideMediaSupport,
	isClientSideMediaSupported,
	isHeicCanvasSupported,
	isClientSideMediaSupportedAsync,
	clearFeatureDetectionCache,
	exceedsClientProcessingMemory,
} from '../feature-detection';

describe( 'feature-detection', () => {
	const originalWebAssembly = global.WebAssembly;
	const originalSharedArrayBuffer = global.SharedArrayBuffer;
	const originalWorker = global.Worker;
	const workers: Worker[] = [];
	const originalCreateObjectURL = global.URL.createObjectURL;
	const originalRevokeObjectURL = global.URL.revokeObjectURL;

	// Store original property descriptors for navigator properties.
	const originalDeviceMemoryDescriptor = Object.getOwnPropertyDescriptor(
		navigator,
		'deviceMemory'
	);
	const originalConnectionDescriptor = Object.getOwnPropertyDescriptor(
		navigator,
		'connection'
	);
	const originalHardwareConcurrencyDescriptor =
		Object.getOwnPropertyDescriptor( navigator, 'hardwareConcurrency' );

	beforeEach( () => {
		// Clear the cache before each test.
		clearFeatureDetectionCache();

		// Restore WebAssembly and SharedArrayBuffer before each test.
		global.WebAssembly = originalWebAssembly;
		global.SharedArrayBuffer = originalSharedArrayBuffer;

		workers.length = 0;
		global.Worker = class MockWorker {
			constructor() {
				workers.push( this as unknown as Worker );
			}
			terminate() {}
		} as unknown as typeof Worker;

		// jsdom does not implement URL.createObjectURL/revokeObjectURL.
		global.URL.createObjectURL = vi.fn(
			() => 'blob:http://localhost/test'
		);
		global.URL.revokeObjectURL = vi.fn();

		// Remove navigator.deviceMemory and navigator.connection by default
		// so they don't interfere with unrelated tests.
		if ( 'deviceMemory' in navigator ) {
			delete navigator.deviceMemory;
		}
		if ( 'connection' in navigator ) {
			delete navigator.connection;
		}
		if ( 'hardwareConcurrency' in navigator ) {
			// @ts-expect-error The test removes a typed browser capability.
			delete navigator.hardwareConcurrency;
		}
	} );

	afterEach( () => {
		// Restore original values.
		global.WebAssembly = originalWebAssembly;
		global.SharedArrayBuffer = originalSharedArrayBuffer;
		global.Worker = originalWorker;
		global.URL.createObjectURL = originalCreateObjectURL;
		global.URL.revokeObjectURL = originalRevokeObjectURL;

		// Restore navigator.deviceMemory.
		if ( originalDeviceMemoryDescriptor ) {
			Object.defineProperty(
				navigator,
				'deviceMemory',
				originalDeviceMemoryDescriptor
			);
		} else if ( 'deviceMemory' in navigator ) {
			delete navigator.deviceMemory;
		}

		// Restore navigator.connection.
		if ( originalConnectionDescriptor ) {
			Object.defineProperty(
				navigator,
				'connection',
				originalConnectionDescriptor
			);
		} else if ( 'connection' in navigator ) {
			delete navigator.connection;
		}

		// Restore navigator.hardwareConcurrency.
		if ( originalHardwareConcurrencyDescriptor ) {
			Object.defineProperty(
				navigator,
				'hardwareConcurrency',
				originalHardwareConcurrencyDescriptor
			);
		} else if ( 'hardwareConcurrency' in navigator ) {
			// @ts-expect-error The test removes a typed browser capability.
			delete navigator.hardwareConcurrency;
		}
	} );

	describe( 'detectClientSideMediaSupport', () => {
		it( 'returns supported when all features are available', () => {
			const result = detectClientSideMediaSupport();

			expect( result.supported ).toBe( true );
			expect( result.reason ).toBeUndefined();
		} );

		it( 'returns not supported when WebAssembly is unavailable', () => {
			// @ts-expect-error - Intentionally setting WebAssembly to undefined for testing.
			global.WebAssembly = undefined;

			const result = detectClientSideMediaSupport();

			expect( result.supported ).toBe( false );
			expect( result.reason ).toBe(
				'WebAssembly is not supported in this browser.'
			);
		} );

		it( 'returns not supported when SharedArrayBuffer is unavailable', () => {
			// @ts-expect-error - Intentionally setting SharedArrayBuffer to undefined for testing.
			global.SharedArrayBuffer = undefined;

			const result = detectClientSideMediaSupport();

			expect( result.supported ).toBe( false );
			expect( result.reason ).toContain( 'SharedArrayBuffer' );
		} );

		it( 'returns not supported when Worker is unavailable', async () => {
			// @ts-expect-error - Intentionally setting Worker to undefined for testing.
			global.Worker = undefined;

			const result = detectClientSideMediaSupport();

			expect( result.supported ).toBe( false );
			expect( result.reason ).toBe(
				'Web Workers are not supported in this browser.'
			);
			expect( await isClientSideMediaSupportedAsync() ).toBe( false );
		} );

		it( 'returns not supported when device memory is 2 GB or less', () => {
			Object.defineProperty( navigator, 'deviceMemory', {
				value: 2,
				configurable: true,
			} );

			const result = detectClientSideMediaSupport();

			expect( result.supported ).toBe( false );
			expect( result.reason ).toContain( 'insufficient memory' );
		} );

		it( 'returns supported when device memory is greater than 2 GB', () => {
			Object.defineProperty( navigator, 'deviceMemory', {
				value: 4,
				configurable: true,
			} );

			const result = detectClientSideMediaSupport();

			expect( result.supported ).toBe( true );
		} );

		it( 'returns not supported when hardware concurrency is less than 2', () => {
			Object.defineProperty( navigator, 'hardwareConcurrency', {
				value: 1,
				configurable: true,
			} );

			const result = detectClientSideMediaSupport();

			expect( result.supported ).toBe( false );
			expect( result.reason ).toContain( 'insufficient CPU cores' );
		} );

		it( 'returns supported when hardware concurrency is 2 or more', () => {
			Object.defineProperty( navigator, 'hardwareConcurrency', {
				value: 2,
				configurable: true,
			} );

			const result = detectClientSideMediaSupport();

			expect( result.supported ).toBe( true );
		} );

		it( 'returns not supported when data saver is enabled', () => {
			Object.defineProperty( navigator, 'connection', {
				value: { saveData: true, effectiveType: '4g' },
				configurable: true,
			} );

			const result = detectClientSideMediaSupport();

			expect( result.supported ).toBe( false );
			expect( result.reason ).toBe( 'Data saver mode is enabled.' );
		} );

		it( 'returns not supported when connection is 2g', () => {
			Object.defineProperty( navigator, 'connection', {
				value: { saveData: false, effectiveType: '2g' },
				configurable: true,
			} );

			const result = detectClientSideMediaSupport();

			expect( result.supported ).toBe( false );
			expect( result.reason ).toContain( 'too slow' );
		} );

		it( 'returns supported when connection is 3g', () => {
			Object.defineProperty( navigator, 'connection', {
				value: { saveData: false, effectiveType: '3g' },
				configurable: true,
			} );

			const result = detectClientSideMediaSupport();

			expect( result.supported ).toBe( true );
		} );

		it( 'returns not supported when connection is slow-2g', () => {
			Object.defineProperty( navigator, 'connection', {
				value: {
					saveData: false,
					effectiveType: 'slow-2g',
				},
				configurable: true,
			} );

			const result = detectClientSideMediaSupport();

			expect( result.supported ).toBe( false );
			expect( result.reason ).toContain( 'too slow' );
		} );

		it( 'returns not supported when CSP blocks blob workers', async () => {
			// Simulate CSP blocking blob URL workers by throwing a SecurityError.
			global.Worker = class ThrowingWorker {
				constructor() {
					throw new DOMException(
						"Refused to create a worker from 'blob:...' because it violates the Content Security Policy directive: \"worker-src 'self'\".",
						'SecurityError'
					);
				}
			} as unknown as typeof Worker;

			const result = detectClientSideMediaSupport();

			expect( result.supported ).toBe( false );
			expect( result.reason ).toContain( 'Content Security Policy' );
			expect( result.reason ).toContain( 'worker-src' );
			expect( await isClientSideMediaSupportedAsync() ).toBe( false );
		} );

		it( 'returns not supported once the browser reports that CSP blocked the worker', async () => {
			// Browsers do not throw: the worker gets an error event later.
			global.Worker = class BlockedWorker {
				onerror?: () => void;
				constructor() {
					setTimeout( () => this.onerror?.() );
				}
				terminate() {}
			} as unknown as typeof Worker;

			detectClientSideMediaSupport();

			expect( await isClientSideMediaSupportedAsync() ).toBe( false );
			const result = detectClientSideMediaSupport();
			expect( result.supported ).toBe( false );
			expect( result.reason ).toContain( 'Content Security Policy' );
		} );

		it( 'checks the worker when nothing has checked support before', async () => {
			global.Worker = class BlockedWorker {
				onerror?: () => void;
				constructor() {
					setTimeout( () => this.onerror?.() );
				}
				terminate() {}
			} as unknown as typeof Worker;

			expect( await isClientSideMediaSupportedAsync() ).toBe( false );
		} );

		it.each( [
			[
				'uses server sizing when the worker cannot fetch a blob URL',
				'fetch',
				expect.stringContaining( 'connect-src' ),
			],
			[
				'uses server sizing when the worker cannot compile WebAssembly',
				'compile',
				expect.stringContaining( 'script-src' ),
			],
			[
				'uses server sizing when the worker times out',
				'timeout',
				expect.stringContaining( 'timed out' ),
			],
			[ 'keeps client sizing when both checks pass', null, undefined ],
		] )( '%s', async ( _name, failure, reason ) => {
			const registry = createRegistry();
			registry.register( uploadStore );
			const actions = unlock( registry.dispatch( uploadStore ) );
			const selectors = registry.select( uploadStore );
			actions.pauseQueue();
			await actions.addItem( {
				file: new File( [ 'jpeg' ], 'photo.jpg', {
					type: 'image/jpeg',
				} ),
			} );

			vi.useFakeTimers();
			const preparing = actions.prepareItem(
				selectors.getItems()[ 0 ].id
			);
			if ( failure === 'timeout' ) {
				vi.runOnlyPendingTimers();
			} else {
				workers[ 0 ].onmessage?.(
					new MessageEvent( 'message', { data: failure } )
				);
			}
			vi.useRealTimers();
			await preparing;

			expect(
				selectors.getItems()[ 0 ].additionalData?.generate_sub_sizes
			).toBe( failure !== null );
			expect( isClientSideMediaSupported() ).toBe( failure === null );
			expect( detectClientSideMediaSupport().reason ).toEqual( reason );
		} );

		it( 'caches the result', () => {
			const result1 = detectClientSideMediaSupport();
			expect( result1.supported ).toBe( true );

			// Now set WebAssembly to undefined - cached result should still be returned.
			// @ts-expect-error - Intentionally setting WebAssembly to undefined for testing.
			global.WebAssembly = undefined;

			const result2 = detectClientSideMediaSupport();
			expect( result2.supported ).toBe( true );
			expect( result2 ).toBe( result1 ); // Same object reference.
		} );
	} );

	describe( 'isClientSideMediaSupported', () => {
		it( 'returns true when all features are available', () => {
			expect( isClientSideMediaSupported() ).toBe( true );
		} );

		it( 'returns false when features are unavailable', () => {
			// @ts-expect-error - Intentionally setting WebAssembly to undefined for testing.
			global.WebAssembly = undefined;

			expect( isClientSideMediaSupported() ).toBe( false );
		} );
	} );

	describe( 'isHeicCanvasSupported', () => {
		const originalCreateImageBitmap =
			global.createImageBitmap as typeof createImageBitmap;
		const originalOffscreenCanvas =
			global.OffscreenCanvas as typeof OffscreenCanvas;

		afterEach( () => {
			// Restore globals after each test.
			if ( originalCreateImageBitmap !== undefined ) {
				global.createImageBitmap =
					originalCreateImageBitmap as typeof createImageBitmap;
			} else {
				// @ts-expect-error The test removes a typed browser capability.
				delete global.createImageBitmap;
			}
			if ( originalOffscreenCanvas !== undefined ) {
				global.OffscreenCanvas =
					originalOffscreenCanvas as typeof OffscreenCanvas;
			} else {
				// @ts-expect-error The test removes a typed browser capability.
				delete global.OffscreenCanvas;
			}
		} );

		it( 'returns true when both createImageBitmap and OffscreenCanvas are available', () => {
			global.createImageBitmap = vi.fn();
			global.OffscreenCanvas = vi.fn();

			expect( isHeicCanvasSupported() ).toBe( true );
		} );

		it( 'returns false when createImageBitmap is unavailable', () => {
			// @ts-expect-error The test removes a typed browser capability.
			delete global.createImageBitmap;
			global.OffscreenCanvas = vi.fn();

			expect( isHeicCanvasSupported() ).toBe( false );
		} );

		it( 'returns false when OffscreenCanvas is unavailable', () => {
			global.createImageBitmap = vi.fn();
			// @ts-expect-error The test removes a typed browser capability.
			delete global.OffscreenCanvas;

			expect( isHeicCanvasSupported() ).toBe( false );
		} );

		it( 'returns false when both are unavailable', () => {
			// @ts-expect-error The test removes a typed browser capability.
			delete global.createImageBitmap;
			// @ts-expect-error The test removes a typed browser capability.
			delete global.OffscreenCanvas;

			expect( isHeicCanvasSupported() ).toBe( false );
		} );
	} );

	describe( 'clearFeatureDetectionCache', () => {
		it( 'ignores an old worker error after a new check succeeds', async () => {
			const first = isClientSideMediaSupportedAsync();
			clearFeatureDetectionCache();
			const second = isClientSideMediaSupportedAsync();

			workers[ 1 ].onmessage?.( new MessageEvent( 'message' ) );
			expect( await second ).toBe( true );
			workers[ 0 ].onerror?.( new ErrorEvent( 'error' ) );
			expect( await first ).toBe( false );
			expect( isClientSideMediaSupported() ).toBe( true );
		} );

		it( 'clears the cached result', () => {
			const result1 = detectClientSideMediaSupport();
			expect( result1.supported ).toBe( true );

			// Clear cache and set WebAssembly to undefined.
			clearFeatureDetectionCache();
			// @ts-expect-error - Intentionally setting WebAssembly to undefined for testing.
			global.WebAssembly = undefined;

			const result2 = detectClientSideMediaSupport();
			expect( result2.supported ).toBe( false );
		} );
	} );

	describe( 'exceedsClientProcessingMemory', () => {
		it( 'allows typical images', () => {
			expect(
				exceedsClientProcessingMemory( {
					width: 4000,
					height: 3000,
					interlaced: false,
				} )
			).toBe( false );
			expect(
				exceedsClientProcessingMemory( {
					width: 4000,
					height: 3000,
					interlaced: true,
				} )
			).toBe( false );
		} );

		it( 'gates the reported interlaced flower.jpg (20000x11857)', () => {
			expect(
				exceedsClientProcessingMemory( {
					width: 20000,
					height: 11857,
					interlaced: true,
				} )
			).toBe( true );
		} );

		it( 'applies a tighter budget to interlaced images', () => {
			// ~200 MP: over the ~0.75 GiB interlaced budget but under the
			// ~1.5 GiB baseline budget.
			const dimensions = { width: 17000, height: 12000 };

			expect(
				exceedsClientProcessingMemory( {
					...dimensions,
					interlaced: true,
				} )
			).toBe( true );
			expect(
				exceedsClientProcessingMemory( {
					...dimensions,
					interlaced: false,
				} )
			).toBe( false );
		} );

		it( 'allows a large interlaced image the 1 GiB budgets rejected', () => {
			// ~150 MP interlaced exceeded the old ~0.5 GiB budget.
			expect(
				exceedsClientProcessingMemory( {
					width: 15000,
					height: 10000,
					interlaced: true,
				} )
			).toBe( false );
		} );

		it( 'gates extremely large baseline images', () => {
			// ~450 MP exceeds even the generous baseline budget.
			expect(
				exceedsClientProcessingMemory( {
					width: 25000,
					height: 18000,
					interlaced: false,
				} )
			).toBe( true );
		} );
	} );
} );
