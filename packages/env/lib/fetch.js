'use strict';
const http = require( 'http' );
const https = require( 'https' );

const MAX_REDIRECTS = 10;
const REDIRECT_STATUS_CODES = [ 301, 302, 303, 307, 308 ];
const PROTOCOLS = { 'http:': http, 'https:': https };

/**
 * Creates a network error that names the host and keeps the original error.
 *
 * @param {string}           host  Host of the failed request.
 * @param {Error}            error Original error.
 * @param {string|undefined} code  System error code, such as `ECONNRESET`.
 * @return {Error} The network error.
 */
function networkError( host, error, code ) {
	const failure = new Error( `Network request failed: ${ host }`, {
		cause: error,
	} );
	failure.code = code;
	return failure;
}

/**
 * Fetches a URL, naming the host and keeping the system error code when the
 * request fails.
 *
 * @param {string} url URL to fetch, without credentials.
 * @return {Promise<Response>} The response.
 */
async function fetchURL( url ) {
	try {
		return await fetch( url );
	} catch ( error ) {
		throw networkError( new URL( url ).host, error, error.cause?.code );
	}
}

/**
 * Requests a URL with `node:http` or `node:https` and follows redirects.
 *
 * Node sends Basic auth for credentials in the URL. Relative redirect targets
 * inherit those credentials through URL resolution.
 *
 * `fetch` can replace this once the minimum supported Node.js version bundles
 * undici 6.29.2, 7.30.4, 8.4.1 or later in its major version
 * (`process.versions.undici`). Earlier versions can crash the process when the
 * server closes the connection during a download:
 * https://github.com/nodejs/undici/issues/5360
 *
 * @param {string} input URL to request.
 * @return {Promise<{ response: import('http').IncomingMessage, host: string }>} The final response and its host.
 */
async function requestURL( input ) {
	let url;
	try {
		url = new URL( input );
	} catch {
		throw new Error( 'Invalid download URL.' );
	}
	const headers = {
		'user-agent': 'wp-env',
		'accept-encoding': 'gzip, deflate, br',
	};

	for ( let redirects = 0; ; redirects++ ) {
		const protocol = PROTOCOLS[ url.protocol ];
		if ( ! protocol ) {
			throw new Error( 'Unsupported URL protocol.' );
		}
		const { host } = url;
		const response = await new Promise( ( resolve, reject ) => {
			protocol
				.get( url, { headers }, resolve )
				.on( 'error', ( error ) =>
					reject( networkError( host, error, error.code ) )
				);
		} );

		if (
			! REDIRECT_STATUS_CODES.includes( response.statusCode ) ||
			! response.headers.location
		) {
			return { response, host };
		}
		response.resume();
		if ( redirects === MAX_REDIRECTS ) {
			throw new Error( 'Too many redirects.' );
		}
		const location = Buffer.from(
			response.headers.location,
			'latin1'
		).toString();
		let locationFromOrigin;
		try {
			locationFromOrigin = new URL( location, url.origin );
			url = new URL( location, url );
		} catch {
			throw new Error( 'Invalid redirect URL.' );
		}
		if ( locationFromOrigin.username || locationFromOrigin.password ) {
			throw new Error( 'Redirect URL includes credentials.' );
		}
	}
}

module.exports = { fetchURL, requestURL };
