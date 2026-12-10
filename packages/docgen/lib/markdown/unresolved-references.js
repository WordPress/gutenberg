const openType = 'unresolvedReferenceOpen';
const closeType = 'unresolvedReferenceClose';
const rawType = 'unresolvedReference';
const leftBracket = '['.charCodeAt( 0 );
const rightBracket = ']'.charCodeAt( 0 );

function resolveLabel( events, start, end, context ) {
	let span = events.slice( start, end );
	for ( const construct of context.parser.constructs.insideSpan.null ) {
		if ( construct.resolveAll ) {
			span = construct.resolveAll( span, context );
		}
	}
	const tail = events.slice( end );
	events.length = start;
	for ( const event of span.concat( tail ) ) {
		events.push( event );
	}
}

function isReferenceIdentifier( raw ) {
	const identifier = raw.slice( 1, -1 );
	return (
		identifier.length <= 999 &&
		/[^ \t\r\n]/.test( identifier ) &&
		/^(?:\\[\s\S]|[^\\[\]])*$/.test( identifier )
	);
}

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
		return ( code ) => {
			const closing = effects.enter( closeType, {
				openingIndex: start,
				opening,
			} );
			effects.consume( code );
			effects.exit( closeType );
			return ( next ) => {
				closing.followedByBracket = next === leftBracket;
				return ok( next );
			};
		};
	},
	resolveTo( events, context ) {
		const closing = events.at( -1 )[ 1 ];
		const { openingIndex: start, opening } = closing;
		let end = start + 1;
		while ( events[ end ][ 1 ] !== opening ) {
			end++;
		}
		const open = {
			type: openType,
			start: opening.start,
			end: opening.end,
			value: context.sliceSerialize( opening ),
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
		const previous = events[ start - 1 ]?.[ 1 ];
		if (
			previous?.type === closeType &&
			! previous.isIdentifier &&
			previous.end.offset === opening.start.offset &&
			opening.type === 'labelLink' &&
			isReferenceIdentifier( open.raw )
		) {
			const label = events[ previous.openingIndex ][ 1 ];
			label.isLinkText = true;
			closing.isIdentifier = true;
			// Each label resolves its own inline formatting.
			resolveLabel( events, start + 2, events.length - 2, context );
			resolveLabel(
				events,
				previous.openingIndex + 2,
				start - 2,
				context
			);
		}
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
			const closing = children[ end ];
			const next = children[ end + 1 ];
			// A reference identifier is complete even if another bracket follows it.
			if (
				closing.isIdentifier ||
				! closing.followedByBracket ||
				( next?.position?.start.offset ===
					closing.position.end.offset &&
					( pairs.has( end + 1 ) || linkTypes.has( next.type ) ) )
			) {
				pairs.set( index, end );
			}
		}
	}
	return pairs;
}

function preserveReferencePairs( node, inLinkText = false ) {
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
			const reference = {
				type: rawType,
				raw: child.raw,
				isLinkText: child.isLinkText,
				children: node.children.slice( index + 1, end ),
				position: {
					start: child.position.start,
					end: node.children[ end ].position.end,
				},
			};
			if ( reference.isLinkText ) {
				preserveReferencePairs( reference, true );
			} else {
				reference.children = reference.children.map( ( content ) =>
					content.type === openType || content.type === closeType
						? asText( content )
						: content
				);
			}
			reference.children.unshift( asText( child ) );
			reference.children.push( asText( node.children[ end ] ) );
			children.push( reference );
			index = end;
		} else if ( child.type === openType || child.type === closeType ) {
			children.push( asText( child ) );
		} else if ( inLinkText && child.type === 'link' && ! child.position ) {
			// GFM generates positionless autolinks outside a resolved link label.
			children.push( ...child.children );
		} else {
			preserveReferencePairs( child, inLinkText );
			children.push( child );
		}
	}
	node.children = children;
}

const writeRawReference = ( node, parent, state, info ) => {
	if ( ! node.isLinkText ) {
		return node.raw;
	}
	const children = node.children.slice( 1, -1 );
	const tracker = state.createTracker( info );
	const opening = tracker.move( node.children[ 0 ].value );
	const exit = state.enter( 'label' );
	const label = state.containerPhrasing(
		{ children },
		{
			...tracker.current(),
			before: opening,
			after: ']',
		}
	);
	exit();
	return opening + label + ']';
};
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
						isLinkText: token.isLinkText,
						id: token.start.offset,
					},
					token
				);
			},
			[ closeType ]( token ) {
				this.enter(
					{
						type: closeType,
						value: ']',
						id: token.id,
						followedByBracket: token.followedByBracket,
						isIdentifier: token.isIdentifier,
					},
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
