const fs = require( 'fs' );
const inject = require( 'mdast-util-inject' );
const formatter = require( './formatter' );
const embed = require( './embed' );
const createProcessor = require( './processor' );
const { getDefinitions, parseWithDefinitions } = require( './definitions' );

/**
 * Writes headings deeper than level six as `#` runs, which Markdown parses as
 * paragraphs, so the next run still ends the section at the next heading.
 *
 * @param {Object} tree Remark AST, changed in place.
 */
const writeDeepHeadingsAsText = ( tree ) => {
	tree.children = tree.children.map( ( node ) => {
		if ( node.type !== 'heading' || node.depth <= 6 ) {
			return node;
		}
		const text = createProcessor()
			.stringify( { type: 'paragraph', children: node.children } )
			.trim();
		return {
			type: 'html',
			value: `${ '#'.repeat( node.depth ) } ${ text }`,
		};
	} );
};

const appendOrEmbedContents = ( { options, newContents } ) => {
	return function transform( targetAst, file, next ) {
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
		writeDeepHeadingsAsText( targetAst );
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
