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
let getWordPressVersionStatus;

beforeEach( () => {
	delete require.cache[ wordpressPath ];
	require.cache.dns = { exports: { promises: { lookup } } };
	require.cache[ cachePath ] = { exports: { getCache, setCache } };
	( { getLatestWordPressVersion, getWordPressVersionStatus } = require(
		wordpressPath
	) );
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
	vi.useRealTimers();
} );

describe( 'latest WordPress version', () => {
	it( 'retries a cut-off body and caches the latest version', async () => {
		vi.useFakeTimers();
		const fetch = vi
			.fn()
			.mockResolvedValueOnce(
				new Response(
					new ReadableStream( {
						start( controller ) {
							controller.error( new TypeError( 'terminated' ) );
						},
					} )
				)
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
		expect( fetch ).toHaveBeenCalledWith(
			'https://api.wordpress.org/core/stable-check/1.0/'
		);
		expect( setCache ).toHaveBeenCalledWith(
			'latestWordPressVersion',
			'6.9',
			{ workDirectoryPath: '/cache' }
		);
	} );
	it( 'retries once after one second and reports the final HTTP status', async () => {
		vi.useFakeTimers();
		const fetch = vi
			.fn()
			.mockResolvedValueOnce(
				new Response( '', {
					status: 429,
					headers: { 'retry-after': '30' },
				} )
			)
			.mockImplementation(
				async () => new Response( '', { status: 503 } )
			);
		vi.stubGlobal( 'fetch', fetch );
		const result = getLatestWordPressVersion( {
			cacheDirectoryPath: '/cache',
		} );
		await Promise.all( [
			expect( result ).rejects.toThrow(
				'WordPress version request failed: HTTP 503'
			),
			vi.advanceTimersByTimeAsync( 999 ).then( () => {
				expect( fetch ).toHaveBeenCalledTimes( 1 );
				return vi.advanceTimersByTimeAsync( 1 );
			} ),
		] );
		expect( fetch ).toHaveBeenCalledTimes( 2 );
	} );
} );

describe( 'WordPress version status', () => {
	it( 'returns the status WordPress.org reports for the version', async () => {
		const fetch = vi.fn().mockResolvedValue(
			Response.json( {
				'6.2.1': 'insecure',
				'6.8.3': 'outdated',
				6.9: 'latest',
			} )
		);
		vi.stubGlobal( 'fetch', fetch );
		expect( await getWordPressVersionStatus( '6.2.1' ) ).toBe( 'insecure' );
		expect( await getWordPressVersionStatus( '6.8.3' ) ).toBe( 'outdated' );
		expect( await getWordPressVersionStatus( '7.0-beta1' ) ).toBe(
			undefined
		);
		expect( fetch ).toHaveBeenCalledTimes( 1 );
	} );
	it( 'returns undefined without a request when offline', async () => {
		lookup.mockRejectedValue( new Error( 'offline' ) );
		const fetch = vi.fn();
		vi.stubGlobal( 'fetch', fetch );
		expect( await getWordPressVersionStatus( '6.2.1' ) ).toBe( undefined );
		expect( fetch ).not.toHaveBeenCalled();
	} );
	it( 'returns undefined when the request fails', async () => {
		vi.useFakeTimers();
		vi.stubGlobal(
			'fetch',
			vi.fn( async () => new Response( '', { status: 503 } ) )
		);
		const result = getWordPressVersionStatus( '6.2.1' );
		await vi.runAllTimersAsync();
		expect( await result ).toBe( undefined );
	} );
} );
