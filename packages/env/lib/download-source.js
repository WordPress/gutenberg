'use strict';
/**
 * External dependencies
 */
const util = require( 'util' );
const SimpleGit = require( 'simple-git' );
const fs = require( 'fs' );
const requestProgress = require( 'request-progress' );
const request = require( 'request' );
const path = require( 'path' );

/**
 * Promisified dependencies
 */
const finished = util.promisify( require( 'stream' ).finished );
const extractZip = util.promisify( require( 'extract-zip' ) );
const rimraf = util.promisify( require( 'rimraf' ) );
const copyDir = util.promisify( require( 'copy-dir' ) );

/**
 * @typedef {import('./config').Source} Source
 */

/**
 * Downloads the given source if necessary. The specific action taken depends
 * on the source type.
 *
 * @param {Source}   source             The source to download.
 * @param {Object}   options
 * @param {Function} options.onProgress A function called with download progress. Will be invoked with one argument: a number that ranges from 0 to 1 which indicates current download progress for this source.
 * @param {Object}   options.spinner    A CLI spinner which indicates progress.
 * @param {boolean}  options.debug      True if debug mode is enabled.
 */
module.exports = async function downloadSource( source, options ) {
	if ( source.type === 'git' ) {
		await downloadGitSource( source, options );
	} else if ( source.type === 'zip' ) {
		await downloadZipSource( source, options );
	}
};

/**
 * Clones the git repository at `source.url` into `source.path`. If the
 * repository already exists, it is updated instead.
 *
 * @param {Source}   source             The source to download.
 * @param {Object}   options
 * @param {Function} options.onProgress A function called with download progress. Will be invoked with one argument: a number that ranges from 0 to 1 which indicates current download progress for this source.
 * @param {Object}   options.spinner    A CLI spinner which indicates progress.
 * @param {boolean}  options.debug      True if debug mode is enabled.
 */
async function downloadGitSource( source, { onProgress, spinner, debug } ) {
	const log = debug
		? ( message ) => {
				spinner.info( `SimpleGit: ${ message }` );
				spinner.start();
		  }
		: () => {};
	onProgress( 0 );

	const progressHandler = ( { progress } ) => {
		onProgress( progress / 100 );
	};

	log( 'Cloning or getting the repo.' );
	const git = SimpleGit( { progress: progressHandler } );

	const isRepo =
		fs.existsSync( source.path ) &&
		( await git.cwd( source.path ).checkIsRepo( 'root' ) );

	if ( isRepo ) {
		log( 'Repo already exists, using it.' );
	} else {
		await git.clone( source.url, source.path, {
			'--depth': '1',
			'--no-single-branch': null,
		} );
		await git.cwd( source.path );
	}

	log( 'Fetching the specified ref.' );
	await git.fetch( 'origin', source.ref, {
		'--tags': null,
	} );

	log( 'Checking out the specified ref.' );
	await git.checkout( source.ref );

	// Checking out a ref which already exists as a local branch doesn't advance
	// that branch to the commit which was just fetched, so the branch has to be
	// moved explicitly for updates to have any effect. `FETCH_HEAD` is used
	// rather than the ref itself because `source.ref` is undefined when the
	// source string has no `#ref` part, in which case the repository's default
	// branch is the intended target.
	log( 'Resetting to the fetched commit.' );
	await git.reset( [ '--hard', 'FETCH_HEAD' ] );

	onProgress( 1 );
}

/**
 * Downloads and extracts the zip file at `source.url` into `source.path`.
 *
 * @param {Source}   source             The source to download.
 * @param {Object}   options
 * @param {Function} options.onProgress A function called with download progress. Will be invoked with one argument: a number that ranges from 0 to 1 which indicates current download progress for this source.
 * @param {Object}   options.spinner    A CLI spinner which indicates progress.
 * @param {boolean}  options.debug      True if debug mode is enabled.
 */
async function downloadZipSource( source, { onProgress, spinner, debug } ) {
	const log = debug
		? ( message ) => {
				spinner.info( `NodeGit: ${ message }` );
				spinner.start();
		  }
		: () => {};
	onProgress( 0 );

	log( 'Downloading zip file.' );
	const zipName = `${ source.path }.zip`;
	const zipFile = fs.createWriteStream( zipName );
	await finished(
		requestProgress( request( source.url ) )
			.on( 'progress', ( { percent } ) => onProgress( percent ) )
			.pipe( zipFile )
	);

	log( 'Extracting to temporary folder.' );
	const dirName = `${ source.path }.temp`;
	await extractZip( zipName, { dir: dirName } );

	log( 'Copying to mounted folder and cleaning up.' );
	await Promise.all( [
		rimraf( zipName ),
		...( await fs.promises.readdir( dirName ) ).map( ( file ) =>
			copyDir( path.join( dirName, file ), source.path )
		),
	] );
	await rimraf( dirName );

	onProgress( 1 );
}
