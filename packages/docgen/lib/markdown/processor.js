const { remark } = require( 'remark' );
const remarkGfm = require( 'remark-gfm' ).default;

const githubAlertMarker =
	/^>[ \t]*\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?=\r|\n|$)/i;

const markGitHubAlerts = ( tree, markdown ) => {
	// Remark positions exclude the leading BOM.
	const source = markdown.replace( /^\uFEFF/, '' );
	for ( const node of tree.children ) {
		if (
			node.type !== 'blockquote' ||
			node.children[ 0 ]?.type !== 'paragraph'
		) {
			continue;
		}

		// An escaped marker has the same parsed text as an alert marker.
		const quote = source.slice(
			node.position.start.offset,
			node.position.end.offset
		);
		const marker = githubAlertMarker.exec( quote );
		if ( marker ) {
			node.type = 'githubAlert';
			node.marker = marker[ 0 ];
		}
	}
};

const remarkGitHubAlerts = () => ( tree, file ) =>
	markGitHubAlerts( tree, String( file ) );

const settings = {
	bullet: '-',
	emphasis: '_',
	// Code blocks are indented, not fenced.
	fences: false,
	// List item content starts at the tab stop after the marker.
	listItemIndent: 'tab',
	handlers: {
		githubAlert( node, parent, state, info ) {
			return state.handlers
				.blockquote( node, parent, state, info )
				.replace( /^[^\r\n]*/, node.marker );
		},
		// Preserve headings deeper than six as runs of hashes.
		deepHeading( node, parent, state, info ) {
			return (
				'#'.repeat( node.depth - 6 ) +
				state.handlers.heading( node, parent, state, info )
			);
		},
	},
};

/**
 * Creates a remark processor with GFM syntax, GitHub alert marking and the
 * stringify settings used by docgen.
 *
 * @return {Object} Unfrozen remark processor.
 */
const createProcessor = () =>
	remark().use( remarkGfm ).use( remarkGitHubAlerts ).use( { settings } );

module.exports = { createProcessor };
