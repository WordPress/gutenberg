const fs = require( 'fs' );
const formatter = require( './formatter' );
const embed = require( './embed' );
const createProcessor = require( './processor' );
const { getDefinitions, parseWithDefinitions } = require( './definitions' );

const embedContents = ( { options, newContents } ) => {
	return function transform( targetAst, file, next ) {
		if ( ! embed( options.useToken, targetAst, newContents ) ) {
			return next(
				new Error(
					`Start and/or end tokens for ${ options.useToken } not found.`
				)
			);
		}
		next();
	};
};

module.exports = ( options, processDir, doc, filteredIR, headingTitle ) => {
	if ( options.toToken ) {
		const currentReadmeFile = fs.readFileSync( options.output, 'utf8' );
		const definitions = getDefinitions( currentReadmeFile );
		const newContents = parseWithDefinitions(
			formatter(
				processDir,
				doc,
				filteredIR,
				null,
				undefined,
				definitions
			),
			definitions
		);
		createProcessor()
			.use( embedContents, { options, newContents } )
			.process( currentReadmeFile, ( err, file ) => {
				if ( err ) {
					throw err;
				}
				fs.writeFileSync( doc, file.toString() );
			} );
	} else {
		const output = formatter( processDir, doc, filteredIR, headingTitle );
		fs.writeFileSync( doc, output );
	}
};
