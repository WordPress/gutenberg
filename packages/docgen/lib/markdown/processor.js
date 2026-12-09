const { remark } = require( 'remark' );
const remarkGfm = require( 'remark-gfm' ).default;

const githubAlertMarker =
	/^>[ \t]*\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?=\r|\n|$)/i;

const markGitHubAlerts = ( tree, markdown ) => {
	for ( const node of tree.children ) {
		if (
			node.type !== 'blockquote' ||
			node.children[ 0 ]?.type !== 'paragraph'
		) {
			continue;
		}

		// An escaped marker has the same parsed text as an alert marker.
		const source = markdown.slice(
			node.position.start.offset,
			node.position.end.offset
		);
		const marker = githubAlertMarker.exec( source );
		if ( marker ) {
			node.type = 'githubAlert';
			node.marker = marker[ 0 ];
		}
	}
};

const settings = {
	// List items start with `-`.
	bullet: '-',
	// Emphasis uses `_`.
	emphasis: '_',
	// Code blocks are indented, not fenced.
	fences: false,
	// List item content starts at the tab stop after the marker.
	listItemIndent: 'tab',
	handlers: {
		githubAlert( node, parent, state, info ) {
			const quote = { ...node, type: 'blockquote' };
			return state
				.handle( quote, parent, state, info )
				.replace( /^[^\r\n]*/, () => node.marker );
		},
	},
};

/**
 * Creates a remark processor with GFM syntax and the stringify settings used
 * by docgen.
 *
 * @return {Object} Unfrozen remark processor.
 */
const createProcessor = () => remark().use( remarkGfm ).use( { settings } );

module.exports = { createProcessor, markGitHubAlerts };
