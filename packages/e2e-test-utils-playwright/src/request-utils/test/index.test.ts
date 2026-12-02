import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import type { APIRequestContext, Cookie } from '@playwright/test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RequestUtils } from '../index';
import { test as extendedFixtures } from '../../test';

const { extendMock, newContextMock } = vi.hoisted( () => ( {
	extendMock: vi.fn( ( fixtures ) => fixtures ),
	newContextMock: vi.fn(),
} ) );

vi.mock( import( '@playwright/test' ), () => ( {
	chromium: {} as never,
	expect: {} as never,
	request: {
		newContext: newContextMock,
	} as never,
	test: {
		extend: extendMock,
	} as never,
} ) );

describe( 'RequestUtils.setup', () => {
	const mockRequestContext = {} as APIRequestContext;

	beforeEach( () => {
		newContextMock.mockReset();
		newContextMock.mockResolvedValue( mockRequestContext );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'passes default baseURL and Connection close header when called with no options', async () => {
		const requestUtils = await RequestUtils.setup();

		expect( newContextMock ).toHaveBeenCalledWith( {
			baseURL: 'http://localhost:8889',
			extraHTTPHeaders: { Connection: 'close' },
			storageState: undefined,
		} );
		expect( requestUtils.request ).toBe( mockRequestContext );
	} );

	it( 'merges caller extraHTTPHeaders with the default Connection close header', async () => {
		await RequestUtils.setup( {
			baseURL: 'https://example.test',
			extraHTTPHeaders: {
				Authorization: 'Bearer test-token',
				'X-Custom-Header': 'custom-value',
			},
		} );

		expect( newContextMock ).toHaveBeenCalledWith( {
			baseURL: 'https://example.test',
			extraHTTPHeaders: {
				Connection: 'close',
				Authorization: 'Bearer test-token',
				'X-Custom-Header': 'custom-value',
			},
			storageState: undefined,
		} );
	} );

	it( 'respects a caller-provided Connection header regardless of casing', async () => {
		await RequestUtils.setup( {
			extraHTTPHeaders: {
				connection: 'keep-alive',
				'X-Custom-Header': 'custom-value',
			},
		} );

		expect( newContextMock ).toHaveBeenCalledWith( {
			baseURL: 'http://localhost:8889',
			extraHTTPHeaders: {
				connection: 'keep-alive',
				'X-Custom-Header': 'custom-value',
			},
			storageState: undefined,
		} );
	} );

	it( 'forwards Playwright APIRequestContext options without leaking user or storageStatePath', async () => {
		const httpCredentials = {
			username: 'basic-user',
			password: 'basic-password',
		};

		const requestUtils = await RequestUtils.setup( {
			user: { username: 'editor', password: 'secret' },
			baseURL: 'https://staging.example.test',
			httpCredentials,
			ignoreHTTPSErrors: true,
			userAgent: 'custom-agent',
		} );

		expect( newContextMock ).toHaveBeenCalledWith( {
			baseURL: 'https://staging.example.test',
			extraHTTPHeaders: { Connection: 'close' },
			httpCredentials,
			ignoreHTTPSErrors: true,
			userAgent: 'custom-agent',
			storageState: undefined,
		} );
		expect( requestUtils.user ).toEqual( {
			username: 'editor',
			password: 'secret',
		} );
	} );

	it( 'preserves storageState loaded from storageStatePath alongside custom request context options', async () => {
		const tempDir = await fs.mkdtemp(
			path.join( os.tmpdir(), 'request-utils-test-' )
		);
		const storageStatePath = path.join( tempDir, 'state.json' );
		const savedCookies: Cookie[] = [
			{
				name: 'wordpress_logged_in',
				value: 'cookie-val',
				domain: 'example.test',
				path: '/',
				expires: -1,
				httpOnly: true,
				secure: false,
				sameSite: 'Lax',
			},
		];

		try {
			await fs.writeFile(
				storageStatePath,
				JSON.stringify( {
					cookies: savedCookies,
					nonce: 'test-nonce',
					rootURL: 'https://example.test/wp-json/',
				} ),
				'utf-8'
			);

			const requestUtils = await RequestUtils.setup( {
				baseURL: 'https://example.test',
				storageStatePath,
				extraHTTPHeaders: { 'X-Env': 'ci' },
				ignoreHTTPSErrors: true,
			} );

			expect( newContextMock ).toHaveBeenCalledWith( {
				baseURL: 'https://example.test',
				extraHTTPHeaders: {
					Connection: 'close',
					'X-Env': 'ci',
				},
				ignoreHTTPSErrors: true,
				storageState: {
					cookies: savedCookies,
					origins: [],
				},
			} );
			expect( requestUtils.storageState ).toEqual( {
				cookies: savedCookies,
				nonce: 'test-nonce',
				rootURL: 'https://example.test/wp-json/',
			} );
		} finally {
			await fs.rm( tempDir, { recursive: true, force: true } );
		}
	} );
} );

describe( 'requestUtils Playwright fixture', () => {
	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'forwards configured Playwright project options to RequestUtils.setup', async () => {
		const mockInstance = {} as RequestUtils;
		const setupSpy = vi
			.spyOn( RequestUtils, 'setup' )
			.mockResolvedValue( mockInstance );
		const use = vi.fn();
		const [ requestUtilsFixture ] = (
			extendedFixtures as unknown as {
				requestUtils: [
					(
						args: Record< string, never >,
						useFn: ( value: RequestUtils ) => Promise< void >,
						workerInfo: {
							project: { use: Record< string, unknown > };
						}
					) => Promise< void >,
				];
			}
		 ).requestUtils;

		await requestUtilsFixture( {}, use, {
			project: {
				use: {
					baseURL: 'https://staging.example.test',
					extraHTTPHeaders: { 'X-Auth': 'secret' },
					httpCredentials: { username: 'u', password: 'p' },
					ignoreHTTPSErrors: true,
					userAgent: 'custom-ua',
				},
			},
		} );

		expect( setupSpy ).toHaveBeenCalledWith(
			expect.objectContaining( {
				baseURL: 'https://staging.example.test',
				extraHTTPHeaders: { 'X-Auth': 'secret' },
				httpCredentials: { username: 'u', password: 'p' },
				ignoreHTTPSErrors: true,
				userAgent: 'custom-ua',
				storageStatePath: expect.any( String ),
			} )
		);
		expect( setupSpy.mock.calls[ 0 ][ 0 ] ).not.toHaveProperty( 'proxy' );
		expect( setupSpy.mock.calls[ 0 ][ 0 ] ).not.toHaveProperty(
			'clientCertificates'
		);
		expect( use ).toHaveBeenCalledWith( mockInstance );
	} );
} );
