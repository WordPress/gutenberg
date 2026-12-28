'use strict';
const dns = require( 'dns' ).promises;
const fs = require( 'fs' ).promises;
const path = require( 'path' );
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

/**
 * Requests the stable-check endpoint on WordPress.org, which maps each
 * WordPress release to its status: `latest`, `outdated` or `insecure`.
 *
 * @return {Promise<Object<string, string>>} The status of each release, keyed by version.
 */
let CACHED_WP_VERSIONS;
async function getWordPressVersions() {
	// Avoid extra network requests.
	if ( CACHED_WP_VERSIONS ) {
		return CACHED_WP_VERSIONS;
	}

	for ( let attempt = 0; ; attempt++ ) {
		try {
			const response = await fetch(
				'https://api.wordpress.org/core/stable-check/1.0/'
			);
			if ( ! response.ok ) {
				await response.body?.cancel();
				throw new Error(
					`WordPress version request failed: HTTP ${ response.status }`
				);
			}
			CACHED_WP_VERSIONS = await response.json();
			return CACHED_WP_VERSIONS;
		} catch ( error ) {
			if ( attempt > 0 ) {
				throw error;
			}
			await new Promise( ( resolve ) => setTimeout( resolve, 1000 ) );
		}
	}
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

	const versions = await getWordPressVersions();
	for ( const [ version, status ] of Object.entries( versions ) ) {
		if ( status === 'latest' ) {
			CACHED_WP_VERSION = version;
			await setCache( 'latestWordPressVersion', version, cacheOptions );
			return version;
		}
	}
}

/**
 * Returns the status WordPress.org gives a release: `latest`, `outdated` or
 * `insecure`. The status is only informative, so this never throws: when
 * WordPress.org cannot be reached, or does not know the version (such as a
 * beta), it returns undefined.
 *
 * @param {string} version The version of WordPress, like "6.0.1".
 * @return {Promise<string|undefined>} The status of the release, if known.
 */
async function getWordPressVersionStatus( version ) {
	if ( ! ( await canAccessWPORG() ) ) {
		return undefined;
	}
	try {
		const versions = await getWordPressVersions();
		return versions[ version ];
	} catch {
		return undefined;
	}
}

module.exports = {
	readWordPressVersion,
	canAccessWPORG,
	getLatestWordPressVersion,
	getWordPressVersionStatus,
};
