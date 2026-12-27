'use strict';
const fs = require( 'fs' ).promises;
const path = require( 'path' );

/**
 * @typedef {import('./config').WPConfig} WPConfig
 * @typedef {import('./config').WPSource} WPSource
 */

/**
 * Saves the name of the folder inside a ZIP file. It is only known after the
 * download, but later commands need it too.
 *
 * @param {WPSource} source     The ZIP source.
 * @param {?string}  folderName The folder's name, or null if the ZIP file does not have a single top-level folder.
 */
async function saveZipFolderName( source, folderName ) {
	await fs.writeFile( getNameFile( source ), folderName ?? '' );
}

/**
 * Names plugins and themes from ZIP files after the folder inside the ZIP file,
 * like WordPress does. Sources without a usable folder name keep the name taken
 * from their URL.
 *
 * @param {WPConfig} config The wp-env config object. Its sources are updated.
 */
async function applyZipFolderNames( config ) {
	for ( const {
		pluginSources = [],
		themeSources = [],
		mappings = {},
	} of Object.values( config.env ) ) {
		await applyNames( pluginSources, '/wp-content/plugins', mappings );
		await applyNames( themeSources, '/wp-content/themes', mappings );
	}
}

/**
 * Names the sources that are installed in the same folder.
 *
 * @param {WPSource[]}               sources   The plugins or the themes of an environment.
 * @param {string}                   directory The folder they are installed in.
 * @param {Object<string, WPSource>} mappings  The mappings of the environment.
 */
async function applyNames( sources, directory, mappings ) {
	const mappedNames = Object.keys( mappings )
		.map( ( wpPath ) => path.posix.join( '/', wpPath ) )
		.filter( ( wpPath ) => path.posix.dirname( wpPath ) === directory )
		.map( ( wpPath ) => path.posix.basename( wpPath ) );
	const candidates = await Promise.all(
		sources.map( async ( source ) => ( {
			source,
			defaultName:
				source.type === 'zip'
					? path.basename( source.path )
					: source.basename,
			folderName: await readFolderName( source ),
		} ) )
	);
	for ( const { source, defaultName, folderName } of candidates ) {
		// Sources with the same name would replace each other. Some file systems
		// ignore case.
		const otherNames = candidates
			.filter( ( other ) => other.source.path !== source.path )
			.flatMap( ( other ) => [ other.defaultName, other.folderName ] );
		const isTaken = [ ...mappedNames, ...otherNames ].some(
			( name ) => name?.toLowerCase() === folderName?.toLowerCase()
		);
		source.basename = folderName && ! isTaken ? folderName : defaultName;
	}
}

/**
 * Reads the saved folder name of a source.
 *
 * @param {WPSource} source The source.
 * @return {Promise<?string>} The name, or null if there is no usable one.
 */
async function readFolderName( source ) {
	if ( source.type !== 'zip' ) {
		return null;
	}
	try {
		const name = await fs.readFile( getNameFile( source ), 'utf8' );
		// The name ends up in shell commands and Docker mounts, so only use it
		// when it needs no escaping.
		return /^\w[\w.-]*$/.test( name ) ? name : null;
	} catch ( error ) {
		if ( error.code === 'ENOENT' ) {
			return null;
		}
		throw error;
	}
}

/**
 * The file that holds the folder name, next to the extracted ZIP file. Names
 * taken from a URL never contain an `@`, so it can't be another ZIP's folder.
 *
 * @param {WPSource} source The ZIP source.
 * @return {string} The path of the file.
 */
function getNameFile( source ) {
	return `${ source.path }@folder-name`;
}

module.exports = { saveZipFolderName, applyZipFolderNames };
