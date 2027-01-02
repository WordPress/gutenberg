import { beforeEach, describe, expect, it, vi } from 'vitest';
import apiFetch from '@wordpress/api-fetch';

vi.mock( import( '@wordpress/api-fetch' ) );

describe( 'defaultProcessor', () => {
	let defaultProcessor: ( typeof import( '../default-processor' ) )[ 'default' ];

	beforeEach( async () => {
		vi.resetModules();
		( { default: defaultProcessor } =
			await import( '../default-processor' ) );
	} );

	const preflightResponse = {
		endpoints: [
			{
				args: {
					requests: {
						maxItems: 25,
					},
				},
			},
		],
	};

	const requests = [
		{
			path: '/v1/cricketers',
			data: 'Lyon',
			method: 'POST',
			headers: {},
		},
		{
			path: '/v1/cricketers/1',
			data: 'Starc',
			method: 'POST',
			headers: {},
		},
	];

	const expectedPreflightOptions = {
		path: '/batch/v1',
		method: 'OPTIONS',
	};

	const expectedBatchOptions = {
		path: '/batch/v1',
		method: 'POST',
		data: {
			validation: 'require-all-validate',
			requests: [
				{
					path: '/v1/cricketers',
					body: 'Lyon',
					method: 'POST',
					headers: {},
				},
				{
					path: '/v1/cricketers/1',
					body: 'Starc',
					method: 'POST',
					headers: {},
				},
			],
		},
	};

	it( 'handles a successful request', async () => {
		vi.mocked( apiFetch ).mockImplementation( async ( { method } ) =>
			method === 'OPTIONS'
				? preflightResponse
				: {
						failed: false,
						responses: [
							{
								status: 200,
								body: 'Lyon',
							},
							{
								status: 400,
								body: 'Error!',
							},
						],
					}
		);
		const results = await defaultProcessor( requests );
		expect( apiFetch ).toHaveBeenCalledWith( expectedPreflightOptions );
		expect( apiFetch ).toHaveBeenCalledWith( expectedBatchOptions );
		expect( results ).toEqual( [
			{ output: 'Lyon' },
			{ error: 'Error!' },
		] );
	} );

	it( 'handles a failed request', async () => {
		vi.mocked( apiFetch ).mockImplementation( async ( { method } ) =>
			method === 'OPTIONS'
				? preflightResponse
				: {
						failed: true,
						responses: [
							null,
							{
								status: 400,
								body: 'Error!',
							},
						],
					}
		);
		const results = await defaultProcessor( requests );
		expect( apiFetch ).toHaveBeenCalledWith( expectedPreflightOptions );
		expect( apiFetch ).toHaveBeenCalledWith( expectedBatchOptions );
		expect( results ).toEqual( [
			{ error: undefined },
			{ error: 'Error!' },
		] );
	} );

	const blockedError = {
		code: 'invalid_json',
		message: 'The response is not a valid JSON response.',
		data: { status: 403 },
	};

	const individualOptions = requests.map( ( request ) => ( {
		path: request.path,
		method: request.method,
		data: request.data,
		headers: request.headers,
	} ) );

	it.each( [ 'OPTIONS', 'POST' ] )(
		'sends the requests one by one when the batch %s request is blocked',
		async ( blockedMethod ) => {
			vi.mocked( apiFetch ).mockImplementation(
				async ( { path, method, data } ) => {
					if ( path !== '/batch/v1' ) {
						return data;
					}
					if ( method === blockedMethod ) {
						throw blockedError;
					}
					return preflightResponse;
				}
			);

			const results = await defaultProcessor( requests );

			expect( apiFetch ).toHaveBeenCalledWith( individualOptions[ 0 ] );
			expect( apiFetch ).toHaveBeenCalledWith( individualOptions[ 1 ] );
			expect( results ).toEqual( [
				{ output: 'Lyon' },
				{ output: 'Starc' },
			] );
		}
	);

	it( 'sends a request without a method as POST, as a batch does', async () => {
		vi.mocked( apiFetch ).mockImplementation( async ( { path, data } ) => {
			if ( path === '/batch/v1' ) {
				throw blockedError;
			}
			return data;
		} );

		await defaultProcessor( [ { path: '/v1/cricketers', data: 'Lyon' } ] );

		expect( apiFetch ).toHaveBeenLastCalledWith(
			expect.objectContaining( { method: 'POST' } )
		);
	} );

	it( 'returns the error of a request that fails on its own', async () => {
		const error = { code: 'rest_forbidden' };
		vi.mocked( apiFetch ).mockImplementation( async ( { path, data } ) => {
			if ( path === '/batch/v1' ) {
				throw blockedError;
			}
			if ( data === 'Lyon' ) {
				throw error;
			}
			return data;
		} );

		const results = await defaultProcessor( requests );

		expect( results ).toEqual( [ { error }, { output: 'Starc' } ] );
	} );

	it( 'only sends the remaining requests when a later chunk is blocked', async () => {
		let batchCount = 0;
		vi.mocked( apiFetch ).mockImplementation(
			async ( { path, method, data } ) => {
				if ( path !== '/batch/v1' ) {
					return data;
				}
				if ( method === 'OPTIONS' ) {
					return {
						endpoints: [ { args: { requests: { maxItems: 1 } } } ],
					};
				}
				if ( ++batchCount === 2 ) {
					throw blockedError;
				}
				return {
					responses: [ { status: 200, body: 'Lyon' } ],
				};
			}
		);

		const results = await defaultProcessor( requests );

		expect( apiFetch ).not.toHaveBeenCalledWith( individualOptions[ 0 ] );
		expect( apiFetch ).toHaveBeenCalledWith( individualOptions[ 1 ] );
		expect( results ).toEqual( [
			{ output: 'Lyon' },
			{ output: 'Starc' },
		] );
	} );

	it( 'does not try the batch endpoint again once it is blocked', async () => {
		vi.mocked( apiFetch ).mockImplementation( async ( { path, data } ) => {
			if ( path === '/batch/v1' ) {
				throw blockedError;
			}
			return data;
		} );

		await defaultProcessor( requests );
		vi.mocked( apiFetch ).mockClear();
		await defaultProcessor( requests );

		expect( apiFetch ).toHaveBeenCalledTimes( requests.length );
		expect( apiFetch ).not.toHaveBeenCalledWith( expectedPreflightOptions );
	} );

	it.each( [
		{ code: 'rest_cookie_invalid_nonce', data: { status: 403 } },
		{ code: 'invalid_json', data: { status: 500 } },
		{ code: 'fetch_error' },
	] )( 'throws other batch errors: $code', async ( error ) => {
		vi.mocked( apiFetch ).mockRejectedValue( error );

		await expect( defaultProcessor( requests ) ).rejects.toBe( error );
		expect( apiFetch ).toHaveBeenCalledTimes( 1 );
	} );
} );
