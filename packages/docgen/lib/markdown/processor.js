const { remark } = require( 'remark' );
const remarkGfm = require( 'remark-gfm' ).default;

const settings = {
	// List items start with `-`.
	bullet: '-',
	// Emphasis uses `_`.
	emphasis: '_',
	// Code blocks are indented, not fenced.
	fences: false,
	// List item content starts at the tab stop after the marker.
	listItemIndent: 'tab',
};

/**
 * Creates a remark processor with GFM syntax and the stringify settings used
 * by docgen.
 *
 * @return {Object} Unfrozen remark processor.
 */
module.exports = () => remark().use( remarkGfm ).use( { settings } );
