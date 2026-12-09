const fs = require( 'fs' );
const inject = require( 'mdast-util-inject' );
const formatter = require( './formatter' );
const embed = require( './embed' );
const { createProcessor, markGitHubAlerts } = require( './processor' );
const { getDefinitions, parseWithDefinitions } = require( './definitions' );

const markDeepHeadings = ( node ) => {
	if ( node.type === 'heading' && node.depth > 6 ) {
		node.type = 'deepHeading';
	}
	node.children?.forEach( markDeepHeadings );
};

const appendOrEmbedContents = ( { options, newContents } ) => {
	return function transform( targetAst, file, next ) {
		markGitHubAlerts( targetAst, file.toString() );
		if (
			options.toSection &&
			! inject( options.toSection, targetAst, newContents )
		) {
			return next(
				new Error( `Heading ${ options.toSection } not found.` )
			);
		} else if (
			options.toToken &&
			! embed( options.useToken, targetAst, newContents )
		) {
			return next(
				new Error(
					`Start and/or end tokens for ${ options.useToken } not found.`
				)
			);
		}
		markDeepHeadings( newContents );
		next();
	};
};

module.exports = ( options, processDir, doc, filteredIR, headingTitle ) => {
	if ( options.toSection || options.toToken ) {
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
			.use( {
				settings: {
					handlers: {
						// Preserve headings deeper than six as runs of hashes.
						deepHeading( node, parent, state, info ) {
							const heading = {
								...node,
								type: 'heading',
								depth: 6,
							};
							return (
								'#'.repeat( node.depth - 6 ) +
								state.handle( heading, parent, state, info )
							);
						},
					},
				},
			} )
			.use( appendOrEmbedContents, { options, newContents } )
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
