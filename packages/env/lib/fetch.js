'use strict';

/**
 * Fetch a URL while keeping credentials out of request URLs and errors.
 *
 * Credentials in the URL are sent as a Basic `authorization` header, which
 * `fetch` removes when a redirect leaves the origin.
 *
 * @param {string} input URL to fetch.
 * @return {Promise<Response>} The response.
 */
async function fetchURL( input ) {
	let url;
	try {
		url = new URL( input );
	} catch {
		throw new Error( 'Invalid download URL.' );
	}
	if ( ! [ 'http:', 'https:' ].includes( url.protocol ) ) {
		throw new Error( 'Unsupported URL protocol.' );
	}
	const headers = {};
	if ( url.username || url.password ) {
		let credentials;
		try {
			credentials = `${ decodeURIComponent(
				url.username
			) }:${ decodeURIComponent( url.password ) }`;
		} catch {
			throw new Error( 'Invalid credentials in download URL.' );
		}
		headers.authorization = `Basic ${ Buffer.from( credentials ).toString(
			'base64'
		) }`;
	}
	url.username = '';
	url.password = '';

	try {
		return await fetch( url, { headers } );
	} catch ( error ) {
		const failure = new Error( `Network request failed: ${ url.host }`, {
			cause: error,
		} );
		failure.code = error.cause?.code;
		throw failure;
	}
}

module.exports = { fetchURL };
