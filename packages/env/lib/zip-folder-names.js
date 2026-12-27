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
	// The name ends up in shell commands and Docker mounts, so only use it when
	// it needs no escaping. Otherwise keep the name taken from the URL.
	const name = /^\w[\w.-]*$/.test( folderName ?? '' )
		? folderName
		: path.basename( source.path );
	await fs.writeFile( getNameFile( source ), name );
}

/**
 * Names plugins and themes from ZIP files after the folder inside the ZIP file,
 * like WordPress does. Sources that have not been downloaded yet keep the name
 * taken from their URL.
 *
 * @param {WPConfig} config The wp-env config object. Its sources are updated.
 */
async function applyZipFolderNames( config ) {
	const sources = Object.values( config.env ).flatMap(
		( { pluginSources = [], themeSources = [] } ) => [
			...pluginSources,
			...themeSources,
		]
	);
	for ( const source of sources ) {
		if ( source.type !== 'zip' ) {
			continue;
		}
		try {
			source.basename = await fs.readFile(
				getNameFile( source ),
				'utf8'
			);
		} catch ( error ) {
			if ( error.code !== 'ENOENT' ) {
				throw error;
			}
		}
	}
}

/**
 * The file that holds the folder name, next to the extracted ZIP file.
 *
 * @param {WPSource} source The ZIP source.
 * @return {string} The path of the file.
 */
function getNameFile( source ) {
	return `${ source.path }.folder-name`;
}

module.exports = { saveZipFolderName, applyZipFolderNames };
