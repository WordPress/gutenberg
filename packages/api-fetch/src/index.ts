import { __ } from '@wordpress/i18n';
import { lock } from './lock-unlock';
import createNonceMiddleware from './middlewares/nonce';
import createRootURLMiddleware from './middlewares/root-url';
import createPreloadingMiddleware, {
	CLEAR as PRELOADING_CLEAR,
	ENABLE_MULTI_USE as PRELOADING_ENABLE_MULTI_USE,
} from './middlewares/preloading';
import fetchAllMiddleware from './middlewares/fetch-all-middleware';
import namespaceEndpointMiddleware from './middlewares/namespace-endpoint';
import httpV1Middleware from './middlewares/http-v1';
import userLocaleMiddleware from './middlewares/user-locale';
import mediaUploadMiddleware from './middlewares/media-upload';
import createThemePreviewMiddleware from './middlewares/theme-preview';
import {
	parseResponseAndNormalizeError,
	parseAndThrowError,
} from './utils/response';
import type {
	APIFetchMiddleware,
	APIFetchOptions,
	FetchHandler,
} from './types';

/**
 * Default set of header values which should be sent with every request unless
 * explicitly provided through apiFetch options.
 */
const DEFAULT_HEADERS: APIFetchOptions[ 'headers' ] = {
	// The backend uses the Accept header as a condition for considering an
	// incoming request as a REST request.
	//
	// See: https://core.trac.wordpress.org/ticket/44534
	Accept: 'application/json, */*;q=0.1',
};

/**
 * Default set of fetch option values which should be sent with every request
 * unless explicitly provided through apiFetch options.
 */
const DEFAULT_OPTIONS: APIFetchOptions = {
	credentials: 'include',
};

const middlewares: Array< APIFetchMiddleware > = [
	userLocaleMiddleware,
	namespaceEndpointMiddleware,
	httpV1Middleware,
	fetchAllMiddleware,
];

/**
 * Register a middleware
 *
 * @param middleware
 */
function registerMiddleware( middleware: APIFetchMiddleware ) {
	middlewares.unshift( middleware );
}

/**
 * Unregister a middleware
 *
 * @param middleware
 * @return Whether the middleware was registered.
 */
function unregisterMiddleware( middleware: APIFetchMiddleware ) {
	const index = middlewares.indexOf( middleware );
	if ( index === -1 ) {
		return false;
	}
	middlewares.splice( index, 1 );
	return true;
}

function enablePreloadMultiUse() {
	for ( const middleware of middlewares ) {
		( middleware as any )[ PRELOADING_ENABLE_MULTI_USE ]?.();
	}
}

function clearPreloadedData() {
	for ( const middleware of middlewares ) {
		( middleware as any )[ PRELOADING_CLEAR ]?.();
	}
}

/**
 * Rejects with an error for a request that failed without a response.
 *
 * @param err The error `window.fetch` rejected with.
 */
function throwFetchError( err: any ): never {
	// Re-throw AbortError for the users to handle it themselves.
	if ( err && err.name === 'AbortError' ) {
		throw err;
	}

	// The request's `signal` came from `AbortSignal.timeout()`.
	if ( err && err.name === 'TimeoutError' ) {
		throw {
			code: 'timeout_error',
			message: __( 'The request timed out.' ),
		};
	}

	// If the browser reports being offline, we'll just assume that
	// this is why the request failed.
	if ( ! globalThis.navigator.onLine ) {
		throw {
			code: 'offline_error',
			message: __(
				'Unable to connect. Please check your Internet connection.'
			),
		};
	}

	// Hard to diagnose further due to how Window.fetch reports errors.
	throw {
		code: 'fetch_error',
		message: __( 'Could not get a valid response from the server.' ),
	};
}

/**
 * Checks whether an error is a `rest_cookie_invalid_nonce` error.
 *
 * When `parse: false` is used, the error is the raw `Response` and the body
 * must be read from a clone to inspect the error code.
 *
 * @param error The rejected error.
 * @return Whether the error is an invalid nonce error.
 */
async function isInvalidNonceError( error: any ): Promise< boolean > {
	if ( error?.code === 'rest_cookie_invalid_nonce' ) {
		return true;
	}

	if ( error?.status === 403 && typeof error.clone === 'function' ) {
		try {
			const body = await error.clone().json();
			return body?.code === 'rest_cookie_invalid_nonce';
		} catch {
			return false;
		}
	}

	return false;
}

/**
 * The default fetch handler, using `window.fetch`. Exposed so it can be
 * restored after `setFetchHandler` overrides it.
 *
 * @param options The options for the fetch.
 */
const defaultFetchHandler: FetchHandler = ( options ) => {
	const { url, path, data, parse = true, ...remainingOptions } = options;
	let { body, headers } = options;

	// Merge explicitly-provided headers with default values.
	headers = { ...DEFAULT_HEADERS, ...headers };

	// The `data` property is a shorthand for sending a JSON body.
	if ( data ) {
		body = JSON.stringify( data );
		headers[ 'Content-Type' ] = 'application/json';
	}

	const responsePromise = globalThis.fetch(
		// Fall back to explicitly passing `window.location` which is the behavior if `undefined` is passed.
		url || path || window.location.href,
		{
			...DEFAULT_OPTIONS,
			...remainingOptions,
			body,
			headers,
		}
	);

	return responsePromise.then( ( response ) => {
		// If the response is not 2xx, still parse the response body as JSON
		// but throw the JSON as error.
		if ( ! response.ok ) {
			return parseAndThrowError( response, parse );
		}

		return parseResponseAndNormalizeError( response, parse );
	}, throwFetchError );
};

let fetchHandler = defaultFetchHandler;

/**
 * Defines a custom fetch handler for making the requests that will override
 * the default one using window.fetch
 *
 * @param newFetchHandler The new fetch handler
 */
function setFetchHandler( newFetchHandler: FetchHandler ) {
	fetchHandler = newFetchHandler;
}

export interface ApiFetch {
	< T, Parse extends boolean = true >(
		options: APIFetchOptions< Parse >
	): Promise< Parse extends true ? T : Response >;
	nonceEndpoint?: string;
	nonceMiddleware?: ReturnType< typeof createNonceMiddleware >;
	use: ( middleware: APIFetchMiddleware ) => void;
	unregister: ( middleware: APIFetchMiddleware ) => boolean;
	setFetchHandler: ( newFetchHandler: FetchHandler ) => void;
	defaultFetchHandler: FetchHandler;
	createNonceMiddleware: typeof createNonceMiddleware;
	createPreloadingMiddleware: typeof createPreloadingMiddleware;
	createRootURLMiddleware: typeof createRootURLMiddleware;
	fetchAllMiddleware: typeof fetchAllMiddleware;
	httpV1Middleware: typeof httpV1Middleware;
	mediaUploadMiddleware: typeof mediaUploadMiddleware;
	createThemePreviewMiddleware: typeof createThemePreviewMiddleware;
	privateApis: object;
}

/**
 * Fetch
 *
 * @param options The options for the fetch.
 * @return A promise representing the request processed via the registered middlewares.
 */
const apiFetch: ApiFetch = ( options ) => {
	// creates a nested function chain that calls all middlewares and finally the `fetchHandler`,
	// converting `middlewares = [ m1, m2, m3 ]` into:
	// ```
	// opts1 => m1( opts1, opts2 => m2( opts2, opts3 => m3( opts3, fetchHandler ) ) );
	// ```
	const enhancedHandler = middlewares.reduceRight< FetchHandler >(
		( next, middleware ) => {
			return ( workingOptions ) => middleware( workingOptions, next );
		},
		fetchHandler
	);

	return enhancedHandler( options ).catch( async ( error ) => {
		if ( ! ( await isInvalidNonceError( error ) ) ) {
			throw error;
		}

		// If the nonce is invalid, refresh it and try again. The refresh shares
		// the request's `signal`, so it can't outlast its time limit.
		return globalThis
			.fetch( apiFetch.nonceEndpoint!, { signal: options.signal } )
			.catch( throwFetchError )
			.then( ( response ) => {
				// If the nonce refresh fails, it means we failed to recover from the original
				// `rest_cookie_invalid_nonce` error and that it's time to finally re-throw it.
				if ( ! response.ok ) {
					return Promise.reject( error );
				}

				return response.text();
			} )
			.then( ( text ) => {
				apiFetch.nonceMiddleware!.nonce = text;
				return apiFetch( options );
			} );
	} );
};

apiFetch.use = registerMiddleware;
apiFetch.unregister = unregisterMiddleware;
apiFetch.setFetchHandler = setFetchHandler;
apiFetch.defaultFetchHandler = defaultFetchHandler;

// Attached to the function (rather than a named export) because
// `wpScriptDefaultExport: true` flattens this module to its default
// export — `wp.apiFetch` is the function itself, so anything that
// needs to be reachable from a consumer's `wp.apiFetch.X` lookup has
// to live on the function.
apiFetch.privateApis = {};
lock( apiFetch.privateApis, {
	enablePreloadMultiUse,
	clearPreloadedData,
} );

apiFetch.createNonceMiddleware = createNonceMiddleware;
apiFetch.createPreloadingMiddleware = createPreloadingMiddleware;
apiFetch.createRootURLMiddleware = createRootURLMiddleware;
apiFetch.fetchAllMiddleware = fetchAllMiddleware;
apiFetch.httpV1Middleware = httpV1Middleware;
apiFetch.mediaUploadMiddleware = mediaUploadMiddleware;
apiFetch.createThemePreviewMiddleware = createThemePreviewMiddleware;

export default apiFetch;
export type * from './types';
