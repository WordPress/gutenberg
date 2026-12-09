const { createProcessor, markGitHubAlerts } = require( './processor' );

/**
 * Returns a Markdown definition for every definition label in a document.
 *
 * @param {string} markdown Markdown document.
 * @return {string} One definition per line, each pointing at `#`.
 */
const getDefinitions = ( markdown ) => {
	const labels = [];
	const visit = ( node ) => {
		if ( node.type === 'definition' ) {
			// The identifier includes the escapes that distinguish reference labels.
			labels.push( `[${ node.identifier }]: #` );
		}
		( node.children || [] ).forEach( visit );
	};
	visit( createProcessor().parse( markdown ) );
	return labels.join( '\n' );
};

/**
 * Parses Markdown so that references to the given definitions are links.
 *
 * Markdown parses `[label]` as a reference only when the same document
 * defines `label`, so the definitions are parsed ahead of the Markdown and
 * removed from the result.
 *
 * @param {string} markdown    Markdown to parse.
 * @param {string} definitions Definitions from `getDefinitions()`.
 * @return {Object} The remark AST of `markdown`.
 */
const parseWithDefinitions = ( markdown, definitions ) => {
	const prefix = definitions ? `${ definitions }\n\n` : '';
	const source = prefix + ( markdown ?? '' );
	const tree = createProcessor().parse( source );
	tree.children = tree.children.filter(
		( node ) => node.position.start.offset >= prefix.length
	);
	markGitHubAlerts( tree, source );
	return tree;
};

module.exports = { getDefinitions, parseWithDefinitions };
