'use strict';
const dns = require( 'dns' ).promises;
const fs = require( 'fs' ).promises;
const path = require( 'path' );
const { fetchURL } = require( './fetch' );
const { getCache, setCache } = require( './cache' );

/**
 * @typedef {import('./config').WPSource} WPSource
 */

/**
 * Scans through a WordPress source to find the version of WordPress it contains.
 *
 * @param {WPSource} coreSource The WordPress source.
 * @param {Object}   spinner    A CLI spinner which indicates progress.
 * @param {boolean}  debug      Indicates whether or not the CLI is in debug mode.
 * @return {string} The version of WordPress the source is for.
 */
async function readWordPressVersion( coreSource, spinner, debug ) {
	const versionFilePath = path.join(
		coreSource.path,
		'wp-includes',
		'version.php'
	);
	const versionFile = await fs.readFile( versionFilePath, {
		encoding: 'utf-8',
	} );
	const versionMatch = versionFile.match(
		/\$wp_version = '([A-Za-z\-0-9.]+)'/
	);
	if ( ! versionMatch ) {
		throw new Error( `Failed to find version in ${ versionFilePath }` );
	}

	if ( debug ) {
		spinner.info(
			`Found WordPress ${ versionMatch[ 1 ] } in ${ versionFilePath }.`
		);
	}

	return versionMatch[ 1 ];
}

/**
 * Basically a quick check to see if we can connect to the internet.
 *
 * @return {boolean} True if we can connect to WordPress.org, false otherwise.
 */
let CAN_ACCESS_WPORG;
async function canAccessWPORG() {
	// Avoid situations where some parts of the code think we're offline and others don't.
	if ( CAN_ACCESS_WPORG !== undefined ) {
		return CAN_ACCESS_WPORG;
	}
	CAN_ACCESS_WPORG = !! ( await dns
		.lookup( 'WordPress.org' )
		.catch( () => {} ) );
	return CAN_ACCESS_WPORG;
}

const MAX_ATTEMPTS = 3;
const MAX_RETRY_AFTER = 60 * 1000;
const RETRY_STATUS_CODES = [ 408, 429, 500, 502, 503, 504, 521, 522, 524 ];
const RETRY_ERROR_CODES = [
	'ETIMEDOUT',
	'ECONNRESET',
	'EADDRINUSE',
	'ECONNREFUSED',
	'EPIPE',
	'ENOTFOUND',
	'ENETUNREACH',
	'EAI_AGAIN',
	'UND_ERR_SOCKET',
	'UND_ERR_CONNECT_TIMEOUT',
];

/**
 * Returns the delay a response's Retry-After header requests.
 *
 * @param {Response} response The response.
 * @return {number} The delay in milliseconds, or 0 when the header is missing or invalid.
 */
function getRetryAfter( response ) {
	const value = response.headers.get( 'retry-after' )?.trim();
	if ( ! value ) {
		return 0;
	}
	// The header is either a number of seconds or an HTTP date.
	if ( /^\d+$/.test( value ) ) {
		return Number( value ) * 1000;
	}
	const date = Date.parse( value );
	return Number.isNaN( date ) ? 0 : Math.max( date - Date.now(), 0 );
}

/**
 * Returns the latest stable version of WordPress by requesting the stable-check
 * endpoint on WordPress.org.
 *
 * @param {Object} options an object with cacheDirectoryPath set to the path to the cache directory in ~/.wp-env.
 * @return {string} The latest stable version of WordPress, like "6.0.1"
 */
let CACHED_WP_VERSION;
async function getLatestWordPressVersion( options ) {
	// Avoid extra network requests.
	if ( CACHED_WP_VERSION ) {
		return CACHED_WP_VERSION;
	}

	const cacheOptions = {
		workDirectoryPath: options.cacheDirectoryPath,
	};

	// When we can't connect to the internet, we don't want to break wp-env or
	// wait for the stable-check result to timeout.
	if ( ! ( await canAccessWPORG() ) ) {
		const latestVersion = await getCache(
			'latestWordPressVersion',
			cacheOptions
		);
		if ( ! latestVersion ) {
			throw new Error(
				'Could not find the current WordPress version in the cache and the network is not available.'
			);
		}
		return latestVersion;
	}

	let versions;
	for ( let attempt = 0; attempt < MAX_ATTEMPTS; attempt++ ) {
		const isLastAttempt = attempt === MAX_ATTEMPTS - 1;
		let response;
		try {
			response = await fetchURL(
				'https://api.wordpress.org/core/stable-check/1.0/'
			);
			if ( response.ok ) {
				versions = await response.json();
				break;
			}
		} catch ( error ) {
			response = undefined;
			if ( error instanceof SyntaxError ) {
				throw new Error(
					'WordPress version request failed: invalid response',
					{ cause: error }
				);
			}
			if (
				isLastAttempt ||
				! RETRY_ERROR_CODES.includes( error.code ?? error.cause?.code )
			) {
				throw error;
			}
		}

		let delay = 1000 * 2 ** attempt + Math.random() * 100;
		if ( response ) {
			await response.body?.cancel();
			if (
				isLastAttempt ||
				! RETRY_STATUS_CODES.includes( response.status )
			) {
				throw new Error(
					`WordPress version request failed: HTTP ${ response.status }`
				);
			}
			const retryAfter = getRetryAfter( response );
			if ( retryAfter > MAX_RETRY_AFTER ) {
				throw new Error(
					`WordPress version request failed: HTTP ${
						response.status
					}, retry requested after ${ Math.ceil(
						retryAfter / 1000
					) } seconds`
				);
			}
			delay = Math.max( delay, retryAfter );
		}
		await new Promise( ( resolve ) => setTimeout( resolve, delay ) );
	}

	for ( const [ version, status ] of Object.entries( versions ) ) {
		if ( status === 'latest' ) {
			CACHED_WP_VERSION = version;
			await setCache( 'latestWordPressVersion', version, cacheOptions );
			return version;
		}
	}
}

module.exports = {
	readWordPressVersion,
	canAccessWPORG,
	getLatestWordPressVersion,
};
