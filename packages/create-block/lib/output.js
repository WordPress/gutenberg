const { dirname, join } = require( 'path' );
const { writeFile } = require( 'fs' ).promises;
const makeDir = require( 'make-dir' );
const Mustache = require( 'mustache' );

const { render } = Mustache;

/**
 * Renders a file path template without HTML escaping the view values.
 *
 * @param {string} path The file path template.
 * @param {Object} view The view values.
 *
 * @return {string} The rendered file path.
 */
const renderPath = ( path, view ) => {
	// Mustache 4.0 has no per-call escape option; rendering is synchronous.
	const { escape } = Mustache;
	Mustache.escape = ( value ) => value;
	try {
		return render( path, view );
	} finally {
		Mustache.escape = escape;
	}
};

const writeOutputAsset = async ( inputFile, outputFile, view ) => {
	const outputFilePath = join( view.rootDirectory, 'assets', outputFile );
	await makeDir( dirname( outputFilePath ) );
	writeFile( outputFilePath, inputFile );
};

const writeOutputTemplate = async ( inputFile, outputFile, view ) => {
	// If the rendered template is empty, don't write it. This is how we can conditionally add template files.
	const renderedFile = render( inputFile, view );
	if ( renderedFile.trim().length ) {
		// File names can use view values, e.g. `index.{{jsExt}}.mustache`.
		const outputFilePath = join(
			view.rootDirectory,
			renderPath( outputFile, view )
		);
		await makeDir( dirname( outputFilePath ) );
		writeFile(
			outputFilePath.replace( /\$slug/g, view.slug ),
			renderedFile
		);
	}
};

module.exports = {
	writeOutputAsset,
	writeOutputTemplate,
};
