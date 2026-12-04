'use strict';

/**
 * Fetch a URL while keeping credentials out of request URLs and errors.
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
	let authorization;
	if ( url.username || url.password ) {
		authorization = `Basic ${ Buffer.from(
			`${ decodeURIComponent( url.username ) }:${ decodeURIComponent( url.password ) }`
		).toString( 'base64' ) }`;
	}
	url.username = '';
	url.password = '';

	for ( let redirects = 0; redirects <= 10; redirects++ ) {
		let response;
		try {
			response = await fetch( url, {
				redirect: 'manual',
				headers: authorization ? { authorization } : {},
			} );
		} catch ( error ) {
			const failure = new Error( 'Network request failed.' );
			failure.code = error.cause?.code;
			throw failure;
		}
		const location = response.headers.get( 'location' );
		if (
			! [ 301, 302, 303, 307, 308 ].includes( response.status ) ||
			! location
		) {
			return response;
		}
		await response.body?.cancel();
		let next;
		try {
			next = new URL( location, url );
		} catch {
			throw new Error( 'Invalid redirect URL.' );
		}
		if ( ! [ 'http:', 'https:' ].includes( next.protocol ) ) {
			throw new Error( 'Unsupported redirect protocol.' );
		}
		if ( next.origin !== url.origin ) {
			authorization = undefined;
		}
		next.username = '';
		next.password = '';
		url = next;
	}
	throw new Error( 'Too many redirects.' );
}

module.exports = { fetchURL };
