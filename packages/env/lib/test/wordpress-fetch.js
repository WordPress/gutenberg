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
	it( 'retries a temporary HTTP failure and caches the version', async () => {
		vi.useFakeTimers();
		const fetch = vi
			.fn()
			.mockResolvedValueOnce( new Response( '', { status: 503 } ) )
			.mockResolvedValueOnce( Response.json( { 6.9: 'latest' } ) );
		vi.stubGlobal( 'fetch', fetch );
		const result = getLatestWordPressVersion( {
			cacheDirectoryPath: '/cache',
		} );
		await vi.runAllTimersAsync();
		expect( await result ).toBe( '6.9' );
		expect( fetch ).toHaveBeenCalledTimes( 2 );
		expect( setCache ).toHaveBeenCalledWith(
			'latestWordPressVersion',
			'6.9',
			{ workDirectoryPath: '/cache' }
		);
	} );
	it( 'uses the cached version when offline', async () => {
		lookup.mockRejectedValue( new Error( 'offline' ) );
		getCache.mockResolvedValue( '6.8' );
		const fetch = vi.fn();
		vi.stubGlobal( 'fetch', fetch );
		expect(
			await getLatestWordPressVersion( { cacheDirectoryPath: '/cache' } )
		).toBe( '6.8' );
		expect( fetch ).not.toHaveBeenCalled();
	} );
	it( 'rejects non-retryable HTTP failures', async () => {
		const fetch = vi
			.fn()
			.mockResolvedValue( new Response( '', { status: 404 } ) );
		vi.stubGlobal( 'fetch', fetch );
		await expect(
			getLatestWordPressVersion( { cacheDirectoryPath: '/cache' } )
		).rejects.toThrow( 'HTTP 404' );
		expect( fetch ).toHaveBeenCalledTimes( 1 );
	} );
} );
