'use strict';
const fs = require( 'fs' );
const path = require( 'path' );
const util = require( 'util' );
const zlib = require( 'zlib' );
const pipeline = util.promisify( require( 'stream' ).pipeline );
const { Transform } = require( 'stream' );
const AdmZip = require( 'adm-zip' );
const { simpleGit } = require( 'simple-git' );
const { rimraf } = require( 'rimraf' );
const { requestURL } = require( './fetch' );
const { saveZipFolderName } = require( './zip-folder-names' );

const DECOMPRESSORS = new Map( [
	[ 'gzip', zlib.createUnzip ],
	[ 'deflate', zlib.createUnzip ],
	[ 'br', zlib.createBrotliDecompress ],
] );

/**
 * @typedef {import('./config').WPSource} WPSource
 */

/**
 * Downloads the given source if necessary. The specific action taken depends
 * on the source type. The source is downloaded to source.path.
 *
 * @param {WPSource} source             The source to download.
 * @param {Object}   options
 * @param {Function} options.onProgress A function called with download progress. Will be invoked with one argument: a number that ranges from 0 to 1 which indicates current download progress for this source.
 * @param {Object}   options.spinner    A CLI spinner which indicates progress.
 * @param {boolean}  options.debug      True if debug mode is enabled.
 */
async function downloadSource( source, options ) {
	if ( source.type === 'git' ) {
		await downloadGitSource( source, options );
	} else if ( source.type === 'zip' ) {
		await downloadZipSource( source, options );
	}
}

/**
 * Clones the git repository at `source.url` into `source.path`. If the
 * repository already exists, it is updated instead.
 *
 * @param {WPSource} source             The source to download.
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
	const git = simpleGit( { progress: progressHandler } );

	const isRepo =
		fs.existsSync( source.clonePath ) &&
		( await git.cwd( source.clonePath ).checkIsRepo( 'root' ) );

	if ( isRepo ) {
		log( 'Repo already exists, using it.' );
	} else {
		await git.clone( source.url, source.clonePath, {
			'--depth': '1',
			'--filter': 'blob:none',
			'--no-single-branch': null,
		} );
		await git.cwd( source.clonePath );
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
 * @param {WPSource} source             The source to download.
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
	const { response, host } = await requestURL( source.url );
	if ( response.statusCode < 200 || response.statusCode >= 300 ) {
		response.resume();
		throw new Error(
			`Download failed: ${ host }: HTTP ${ response.statusCode }`
		);
	}
	const total = Number( response.headers[ 'content-length' ] );
	let downloaded = 0;
	const progress = new Transform( {
		transform( chunk, encoding, callback ) {
			downloaded += chunk.length;
			onProgress( total ? Math.min( downloaded / total, 1 ) : 0 );
			callback( null, chunk );
		},
	} );
	const streams = [ response, progress ];
	// Undo a Content-Encoding the server applied to the ZIP.
	const decompress = DECOMPRESSORS.get(
		response.headers[ 'content-encoding' ]?.trim().toLowerCase()
	);
	if ( decompress ) {
		streams.push( decompress() );
	}
	try {
		await pipeline( ...streams, fs.createWriteStream( zipName ) );
	} catch ( error ) {
		throw new Error( `Download failed: ${ host }: ${ error.message }`, {
			cause: error,
		} );
	}
	onProgress( 1 );

	log( 'Extracting to temporary directory.' );
	const tempDir = `${ source.path }.temp`;
	const zip = new AdmZip( zipName );
	await util.promisify( zip.extractAllToAsync.bind( zip ) )(
		tempDir,
		/* overwrite */ true,
		/* keepOriginalPermission */ false
	);
	// macOS adds this folder to the ZIP files it creates. WordPress skips it too.
	await rimraf( path.join( tempDir, '__MACOSX' ) );

	const files = (
		await Promise.all( [
			rimraf( zipName ),
			rimraf( source.path ),
			fs.promises.readdir( tempDir ),
		] )
	)[ 2 ];

	/**
	 * The plugin container is the extracted directory which is the direct parent
	 * of the contents of the plugin. It seems a zip file can have two fairly
	 * common approaches to where the content lives:
	 * 1. The .zip is the direct container of the files. So after extraction, the
	 *    extraction directory contains plugin contents.
	 * 2. The .zip contains a single directory which is the container.
	 *    So after extraction, the extraction directory contains another directory.
	 *    That subdirectory is the actual container of the plugin contents.
	 *
	 * We support both situations with the following check.
	 */
	let pluginContainer = tempDir;
	let folderName = null;
	const firstSubItem = path.join( tempDir, files[ 0 ] );
	if (
		files.length === 1 &&
		( await fs.promises.lstat( firstSubItem ) ).isDirectory()
	) {
		// In this case, only one sub directory exists, so use that as the container.
		pluginContainer = firstSubItem;
		folderName = files[ 0 ];
	}
	await fs.promises.rename( pluginContainer, source.path );
	await saveZipFolderName( source, folderName );
	await rimraf( tempDir );

	onProgress( 1 );
}

module.exports = {
	downloadSource,
	downloadGitSource,
	downloadZipSource,
};
