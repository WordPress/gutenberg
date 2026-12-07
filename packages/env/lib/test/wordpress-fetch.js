import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const require = createRequire( import.meta.url );
const wordpressPath = require.resolve( '../wordpress' );
const cachePath = require.resolve( '../cache' );
const originalDns = require.cache.dns;
const originalCache = require.cache[ cachePath ];
const lookup = vi.fn();
const getCache = vi.fn();
const setCache = vi.fn();
let getLatestWordPressVersion;

beforeEach( () => {
	delete require.cache[ wordpressPath ];
	require.cache.dns = { exports: { promises: { lookup } } };
	require.cache[ cachePath ] = { exports: { getCache, setCache } };
	getLatestWordPressVersion =
		require( wordpressPath ).getLatestWordPressVersion;
	lookup.mockReset().mockResolvedValue( { address: '127.0.0.1' } );
	getCache.mockReset();
	setCache.mockReset().mockResolvedValue();
} );

afterEach( () => {
	delete require.cache[ wordpressPath ];
	if ( originalDns ) {
		require.cache.dns = originalDns;
	} else {
		delete require.cache.dns;
	}
	if ( originalCache ) {
		require.cache[ cachePath ] = originalCache;
	} else {
		delete require.cache[ cachePath ];
	}
	vi.unstubAllGlobals();
	vi.useRealTimers();
} );

describe( 'latest WordPress version', () => {
	it( 'retries a cut-off body and a closed socket, then caches the latest version', async () => {
		vi.useFakeTimers();
		const fetch = vi
			.fn()
			.mockResolvedValueOnce(
				new Response(
					new ReadableStream( {
						start( controller ) {
							controller.error(
								new TypeError( 'terminated', {
									cause: { code: 'UND_ERR_SOCKET' },
								} )
							);
						},
					} )
				)
			)
			.mockRejectedValueOnce(
				new TypeError( 'fetch failed', {
					cause: { code: 'UND_ERR_SOCKET' },
				} )
			)
			.mockResolvedValueOnce(
				Response.json( { '6.8.3': 'outdated', 6.9: 'latest' } )
			);
		vi.stubGlobal( 'fetch', fetch );
		const result = getLatestWordPressVersion( {
			cacheDirectoryPath: '/cache',
		} );
		await vi.runAllTimersAsync();
		expect( await result ).toBe( '6.9' );
		expect( fetch ).toHaveBeenCalledTimes( 3 );
		expect( fetch ).toHaveBeenCalledWith(
			'https://api.wordpress.org/core/stable-check/1.0/'
		);
		expect( setCache ).toHaveBeenCalledWith(
			'latestWordPressVersion',
			'6.9',
			{ workDirectoryPath: '/cache' }
		);
	} );
	it( 'waits for a Retry-After delay longer than the backoff', async () => {
		vi.useFakeTimers();
		const fetch = vi
			.fn()
			.mockResolvedValueOnce(
				new Response( '', {
					status: 429,
					headers: { 'retry-after': '30' },
				} )
			)
			.mockResolvedValueOnce( Response.json( { 6.9: 'latest' } ) );
		vi.stubGlobal( 'fetch', fetch );
		const result = getLatestWordPressVersion( {
			cacheDirectoryPath: '/cache',
		} );
		await vi.advanceTimersByTimeAsync( 29000 );
		expect( fetch ).toHaveBeenCalledTimes( 1 );
		await vi.advanceTimersByTimeAsync( 1000 );
		expect( await result ).toBe( '6.9' );
		expect( fetch ).toHaveBeenCalledTimes( 2 );
	} );
} );
