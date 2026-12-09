const openType = 'unresolvedReferenceOpen';
const closeType = 'unresolvedReferenceClose';
const rawType = 'unresolvedReference';
const rightBracket = ']'.charCodeAt( 0 );

const closeReference = {
	name: closeType,
	add: 'after',
	tokenize( effects, ok, nok ) {
		const start = this.events.findLastIndex(
			( [ event, token ] ) =>
				event === 'enter' &&
				( token.type === 'labelLink' || token.type === 'labelImage' )
		);
		const opening = this.events[ start ]?.[ 1 ];
		// The normal parser has tried and left this opener unresolved.
		if ( ! opening?._balanced || opening._inactive ) {
			return nok;
		}
		const label = this.sliceSerialize( {
			start: opening.end,
			end: this.now(),
		} )
			.replace( /[\t\n\r ]+/g, ' ' )
			.replace( /^ | $/g, '' )
			.toLowerCase()
			.toUpperCase();
		const isDefined = this.parser.defined.includes( label );
		return ( code ) => {
			effects.enter( closeType, {
				openingIndex: start,
				opening,
				isDefined,
			} );
			effects.consume( code );
			effects.exit( closeType );
			return ok;
		};
	},
	resolveTo( events, context ) {
		const closing = events.at( -1 )[ 1 ];
		const { openingIndex: start, opening, isDefined } = closing;
		let end = start + 1;
		while ( events[ end ][ 1 ] !== opening ) {
			end++;
		}
		const open = {
			type: openType,
			start: opening.start,
			end: opening.end,
			value: context.sliceSerialize( opening ),
			isDefined,
			raw: context.sliceSerialize( {
				start: opening.start,
				end: closing.end,
			} ),
		};
		// Retain the intervening tokens so they can resolve across the brackets.
		closing.id = opening.start.offset;
		events.splice(
			start,
			end - start + 1,
			[ 'enter', open, context ],
			[ 'exit', open, context ]
		);
		return events;
	},
};

const asText = ( node ) => ( {
	type: 'text',
	value: node.value,
	position: node.position,
} );

const linkTypes = new Set( [ 'link', 'linkReference', 'footnoteReference' ] );

function getReferencePairs( children ) {
	const ends = new Map();
	const pairs = new Map();
	for ( let index = children.length - 1; index >= 0; index-- ) {
		const child = children[ index ];
		if ( child.type === closeType ) {
			ends.set( child.id, index );
		} else if ( child.type === openType && ends.has( child.id ) ) {
			const end = ends.get( child.id );
			const next = children[ end + 1 ];
			// A defined shortcut must retain the label that prevents it from resolving.
			if (
				! child.isDefined ||
				( next?.position?.start.offset ===
					children[ end ].position.end.offset &&
					( pairs.has( end + 1 ) || linkTypes.has( next.type ) ) )
			) {
				pairs.set( index, end );
			}
		}
	}
	return pairs;
}

function preserveReferencePairs( node ) {
	if ( ! node.children ) {
		return;
	}
	// A pair belongs to one inline span only when both markers are siblings.
	const pairs = getReferencePairs( node.children );
	const children = [];
	for ( let index = 0; index < node.children.length; index++ ) {
		const child = node.children[ index ];
		const end = pairs.get( index );
		if ( end !== undefined ) {
			children.push( {
				type: rawType,
				raw: child.raw,
				children: node.children
					.slice( index, end + 1 )
					.map( ( content ) =>
						content.type === openType || content.type === closeType
							? asText( content )
							: content
					),
				position: {
					start: child.position.start,
					end: node.children[ end ].position.end,
				},
			} );
			index = end;
		} else if ( child.type === openType || child.type === closeType ) {
			children.push( asText( child ) );
		} else {
			preserveReferencePairs( child );
			children.push( child );
		}
	}
	node.children = children;
}

const writeRawReference = ( node ) => node.raw;
writeRawReference.peek = ( node ) => node.raw[ 0 ];

module.exports = function preserveUnresolvedReferences() {
	this.data( 'micromarkExtensions' ).push( {
		text: { [ rightBracket ]: closeReference },
	} );
	this.data( 'fromMarkdownExtensions' ).push( {
		enter: {
			[ openType ]( token ) {
				this.enter(
					{
						type: openType,
						value: token.value,
						raw: token.raw,
						isDefined: token.isDefined,
						id: token.start.offset,
					},
					token
				);
			},
			[ closeType ]( token ) {
				this.enter(
					{ type: closeType, value: ']', id: token.id },
					token
				);
			},
		},
		exit: {
			[ openType ]( token ) {
				this.exit( token );
			},
			[ closeType ]( token ) {
				this.exit( token );
			},
		},
		transforms: [ preserveReferencePairs ],
	} );
	this.data( 'toMarkdownExtensions' ).push( {
		handlers: { [ rawType ]: writeRawReference },
	} );
};
