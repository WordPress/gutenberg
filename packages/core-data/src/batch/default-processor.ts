import apiFetch from '@wordpress/api-fetch';
import type {
	BatchPreflightResponse,
	BatchRequest,
	BatchResponse,
	BatchResult,
} from './types';

/**
 * Maximum number of requests to place in a single batch request. Obtained by
 * sending a preflight OPTIONS request to /batch/v1/.
 */
let maxItems: number | null = null;

/**
 * Whether the server refused a request to /batch/v1. Some hosts block the
 * route with a firewall rule, so it is not tried again until the page reloads.
 */
let isBatchBlocked = false;

/**
 * Whether a request was refused before WordPress could answer it. WordPress
 * sends its own 403 errors as JSON.
 *
 * @param error What `apiFetch` rejected with.
 */
function isBlockedError( error: unknown ): boolean {
	const { code, data } = ( error ?? {} ) as {
		code?: string;
		data?: { status?: number };
	};
	return code === 'invalid_json' && data?.status === 403;
}

/**
 * Sends requests one by one, for servers that block /batch/v1. Unlike a batch,
 * a request that fails does not stop the others from being saved.
 *
 * @param requests List of API requests to send.
 */
async function sendIndividually(
	requests: ReadonlyArray< BatchRequest >
): Promise< Array< BatchResult > > {
	const results: Array< BatchResult > = [];

	// In order and defaulting to POST, as the batch endpoint does.
	for ( const { path, method = 'POST', data, headers } of requests ) {
		try {
			results.push( {
				output: await apiFetch( {
					path,
					method,
					data,
					headers: headers as Record< string, string >,
				} ),
			} );
		} catch ( error ) {
			results.push( { error } );
		}
	}

	return results;
}

function chunk< T >(
	arr: ReadonlyArray< T >,
	chunkSize: number
): Array< Array< T > > {
	const tmp = [ ...arr ];
	const cache: Array< Array< T > > = [];
	while ( tmp.length ) {
		cache.push( tmp.splice( 0, chunkSize ) );
	}

	return cache;
}

/**
 * Default batch processor. Sends its input requests to /batch/v1, or one by one
 * if the server blocks that route.
 *
 * @param requests List of API requests to perform at once.
 *
 * @return Promise that resolves to a list of objects containing
 *         either `output` (if that request was successful) or `error`
 *         (if not ).
 */
export default async function defaultProcessor(
	requests: ReadonlyArray< BatchRequest >
): Promise< Array< BatchResult > > {
	const results: Array< BatchResult > = [];

	if ( ! isBatchBlocked ) {
		try {
			if ( maxItems === null ) {
				const preflightResponse =
					await apiFetch< BatchPreflightResponse >( {
						path: '/batch/v1',
						method: 'OPTIONS',
					} );
				maxItems =
					preflightResponse.endpoints[ 0 ].args.requests.maxItems;
			}

			for ( const batchRequests of chunk( requests, maxItems ) ) {
				const batchResponse = await apiFetch< BatchResponse >( {
					path: '/batch/v1',
					method: 'POST',
					data: {
						validation: 'require-all-validate',
						requests: batchRequests.map( ( request ) => ( {
							path: request.path,
							body: request.data, // Rename 'data' to 'body'.
							method: request.method,
							headers: request.headers,
						} ) ),
					},
				} );

				let batchResults: Array< BatchResult >;

				if ( batchResponse.failed ) {
					batchResults = batchResponse.responses.map(
						( response ) => ( {
							error: response?.body,
						} )
					);
				} else {
					batchResults = batchResponse.responses.map(
						( response ) => {
							const result: BatchResult = {};
							if (
								response.status >= 200 &&
								response.status < 300
							) {
								result.output = response.body;
							} else {
								result.error = response.body;
							}
							return result;
						}
					);
				}

				results.push( ...batchResults );
			}

			return results;
		} catch ( error ) {
			if ( ! isBlockedError( error ) ) {
				throw error;
			}
			isBatchBlocked = true;
		}
	}

	// Chunks that already went through a batch are not sent again.
	const remaining = requests.slice( results.length );

	return [ ...results, ...( await sendIndividually( remaining ) ) ];
}
