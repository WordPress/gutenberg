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
 * Requests a URL with `node:http` or `node:https` and follows redirects,
 * keeping credentials out of request URLs and errors.
 *
 * Credentials in the URL are sent as a Basic `authorization` header until a
 * redirect leaves the URL's origin.
 *
 * `fetch` can replace this once it rejects when the server resets the
 * connection partway through a download, and the minimum supported Node.js
 * version bundles undici 6.29.2, 7.30.4, 8.4.1 or later in its major version
 * (`process.versions.undici`). Earlier undici versions can crash the process
 * when the server closes the connection during a download:
 * https://github.com/nodejs/undici/issues/5360. Undici 8.12.4 (Node.js
 * 26.14.0) can leave a download pending after a reset.
 *
 * @param {string} input URL to request.
 * @return {Promise<import('http').IncomingMessage>} The final response.
 */
async function requestURL( input ) {
	let url;
	try {
		url = new URL( input );
	} catch {
		throw new Error( 'Invalid download URL.' );
	}
	let authorization;
	if ( url.username || url.password ) {
		let credentials;
		try {
			credentials = `${ decodeURIComponent(
				url.username
			) }:${ decodeURIComponent( url.password ) }`;
		} catch {
			throw new Error( 'Invalid credentials in download URL.' );
		}
		authorization = `Basic ${ Buffer.from( credentials ).toString(
			'base64'
		) }`;
		url.username = '';
		url.password = '';
	}
	const { origin } = url;

	for ( let redirects = 0; ; redirects++ ) {
		const protocol = PROTOCOLS[ url.protocol ];
		if ( ! protocol ) {
			throw new Error( 'Unsupported URL protocol.' );
		}
		if ( url.origin !== origin ) {
			authorization = undefined;
		}
		const headers = { 'user-agent': 'wp-env' };
		if ( authorization ) {
			headers.authorization = authorization;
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
			return response;
		}
		response.resume();
		if ( redirects === MAX_REDIRECTS ) {
			throw new Error( 'Too many redirects.' );
		}
		try {
			url = new URL(
				Buffer.from( response.headers.location, 'latin1' ).toString(),
				url
			);
		} catch {
			throw new Error( 'Invalid redirect URL.' );
		}
		if ( url.username || url.password ) {
			throw new Error( 'Redirect URL includes credentials.' );
		}
	}
}

module.exports = { fetchURL, requestURL };
