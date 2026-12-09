const associationTypes = new Set( [
	'definition',
	'footnoteDefinition',
	'footnoteReference',
	'imageReference',
	'linkReference',
] );

const withRawIdentifiers = ( node ) => {
	const children = node.children?.map( withRawIdentifiers );
	if (
		associationTypes.has( node.type ) &&
		/[\\&]/.test( node.identifier )
	) {
		return {
			...node,
			...( children && { children } ),
			originalType: node.type,
			type: 'rawReferenceIdentifier',
		};
	}
	return children ? { ...node, children } : node;
};

const rawReferenceIdentifier = ( node, parent, state, info ) => {
	const { originalType, ...rawNode } = node;
	const reference = { ...rawNode, type: originalType };
	// Only the association label bypasses the serializer's escaping.
	const rawIdentifier = Symbol();
	const referenceState = {
		...state,
		associationId: ( association ) =>
			association === reference
				? rawIdentifier
				: state.associationId( association ),
		safe( value, context ) {
			return value === rawIdentifier
				? reference.identifier
				: state.safe.call( this, value, context );
		},
	};
	return state.handle( reference, parent, referenceState, info );
};

function preserveReferenceIdentifiers() {
	// Markdown matches raw labels before decoding escapes and entities.
	this.data( 'toMarkdownExtensions' ).push( {
		handlers: { rawReferenceIdentifier },
	} );
	const stringify = this.compiler;
	this.compiler = ( tree, file ) =>
		stringify( withRawIdentifiers( tree ), file );
}

module.exports = preserveReferenceIdentifiers;
