const { remark } = require( 'remark' );
const remarkGfm = require( 'remark-gfm' ).default;

function remarkEscapedUrls() {
	const escapes = [];
	this.data( 'fromMarkdownExtensions' ).unshift( {
		exit: {
			characterEscapeValue( token ) {
				const text = this.stack.at( -1 );
				this.config.exit.data.call( this, token );
				const { type, children } = this.stack.at( -1 );
				if ( type === 'fragment' || ! /https?:$/i.test( text.value ) ) {
					return;
				}
				text.value = text.value.slice( 0, -1 );
				const url = { type: 'text', value: ':' };
				this.enter( url, token );
				this.exit( token );
				escapes.push( { children, url } );
			},
		},
		transforms: [
			() => {
				// GFM scans decoded text for links. Exclude only the escaped URL.
				for ( const { children, url } of escapes ) {
					const match = /^:\/\/\S+/.exec( url.value );
					if ( ! match ) {
						continue;
					}
					const rest = url.value.slice( match[ 0 ].length );
					url.type = 'escapedUrl';
					url.value = match[ 0 ];
					if ( rest ) {
						children.splice( children.indexOf( url ) + 1, 0, {
							type: 'text',
							value: rest,
						} );
					}
				}
				escapes.length = 0;
			},
		],
	} );
}

const githubAlertMarker =
	/^>[ \t]*\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?=\r|\n|$)/i;

const remarkGitHubAlerts = () => ( tree, file ) => {
	// Remark positions exclude the leading BOM.
	const source = String( file ).replace( /^\uFEFF/, '' );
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

const settings = {
	bullet: '-',
	emphasis: '_',
	// Code blocks are indented, not fenced.
	fences: false,
	// List item content starts at the tab stop after the marker.
	listItemIndent: 'tab',
	handlers: {
		escapedUrl( node, parent, state, info ) {
			return state.handlers.text( node, parent, state, info );
		},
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
	remark()
		.use( remarkGfm )
		.use( remarkEscapedUrls )
		.use( remarkGitHubAlerts )
		.use( { settings } );

module.exports = { createProcessor };
