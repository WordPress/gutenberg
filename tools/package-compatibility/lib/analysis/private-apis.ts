import { Node, SyntaxKind, VariableDeclarationKind } from 'ts-morph';
import type { Identifier } from 'ts-morph';
import { getNamespace } from './javascript-project.ts';
import type { ResolveExport } from './javascript-project.ts';

export const privateApiOptInName =
	'__dangerousOptInToUnstableAPIsOnlyForCoreModules';

function unwrap( node: Node | undefined ): Node | undefined {
	while ( Node.isParenthesizedExpression( node ) ) {
		node = node.getExpression();
	}
	return node;
}

function constDeclaration( node: Node | undefined ) {
	if (
		Node.isVariableDeclaration( node ) &&
		node.getVariableStatement()?.getDeclarationKind() ===
			VariableDeclarationKind.Const
	) {
		return node;
	}
	return undefined;
}

function localBinding( node: Node ) {
	return node.getSymbol()?.getDeclarations()[ 0 ];
}

function namespaceRequest( node: Node ) {
	return getNamespace( node )
		?.getFirstAncestorByKind( SyntaxKind.ImportDeclaration )
		?.getModuleSpecifierValue();
}

function isPrivateOperation(
	node: Node | undefined,
	operation: 'lock' | 'unlock',
	resolveExport: ResolveExport
): boolean {
	node = unwrap( node );
	if (
		Node.isBinaryExpression( node ) &&
		node.getOperatorToken().getKind() === SyntaxKind.CommaToken
	) {
		node = unwrap( node.getRight() );
	}
	let binding: Node | undefined;
	if ( Node.isIdentifier( node ) ) {
		binding = localBinding( node );
	} else if ( Node.isPropertyAccessExpression( node ) ) {
		const request = namespaceRequest( node.getExpression() );
		if ( request ) {
			binding = resolveExport(
				node.getSourceFile(),
				request,
				node.getName()
			);
		}
	}
	const visited = new Set< Node >();
	while ( binding && ! visited.has( binding ) ) {
		visited.add( binding );
		if ( Node.isImportSpecifier( binding ) ) {
			binding = resolveExport(
				binding.getSourceFile(),
				binding.getImportDeclaration().getModuleSpecifierValue(),
				binding.getName()
			);
		} else {
			const initializer = unwrap(
				constDeclaration( binding )?.getInitializer()
			);
			if ( ! Node.isIdentifier( initializer ) ) {
				break;
			}
			binding = localBinding( initializer );
		}
	}
	if ( ! Node.isBindingElement( binding ) ) {
		return false;
	}
	const property = staticName(
		binding.getPropertyNameNode() ?? binding.getNameNode()
	);
	const initializer = binding
		.getFirstAncestorByKind( SyntaxKind.VariableDeclaration )
		?.getInitializer();
	if ( property !== operation || ! Node.isCallExpression( initializer ) ) {
		return false;
	}
	let callee = unwrap( initializer.getExpression() );
	if (
		Node.isBinaryExpression( callee ) &&
		callee.getOperatorToken().getKind() === SyntaxKind.CommaToken
	) {
		callee = unwrap( callee.getRight() );
	}
	if ( Node.isIdentifier( callee ) ) {
		const imported = localBinding( callee );
		return (
			Node.isImportSpecifier( imported ) &&
			imported.getName() === privateApiOptInName &&
			imported.getImportDeclaration().getModuleSpecifierValue() ===
				'@wordpress/private-apis'
		);
	}
	return (
		Node.isPropertyAccessExpression( callee ) &&
		callee.getName() === privateApiOptInName &&
		namespaceRequest( callee.getExpression() ) === '@wordpress/private-apis'
	);
}

function staticName( node: Node | undefined ): string | undefined {
	if ( Node.isIdentifier( node ) ) {
		return node.getText();
	}
	if ( Node.isStringLiteral( node ) || Node.isNumericLiteral( node ) ) {
		return String( node.getLiteralValue() );
	}
	return undefined;
}

export function readUnlockedMembers(
	uses: Node[],
	resolveExport: ResolveExport
): string[] | undefined {
	const members = new Set< string >();

	function followReads(
		value: Node,
		read: ( value: Node, parent: Node | undefined ) => boolean
	): boolean {
		let parent = value.getParent();
		while ( Node.isParenthesizedExpression( parent ) ) {
			value = parent;
			parent = value.getParent();
		}
		const declaration = constDeclaration( parent );
		const name = declaration?.getNameNode();
		if (
			Node.isIdentifier( name ) &&
			declaration?.getInitializer() === value
		) {
			return name
				.findReferencesAsNodes()
				.every( ( use ) => use === name || followReads( use, read ) );
		}
		return read( value, parent );
	}

	function addMember( name: string | undefined ): boolean {
		if ( name === undefined ) {
			return false;
		}
		members.add( name );
		return true;
	}

	function readMember( value: Node, parent: Node | undefined ): boolean {
		if (
			Node.isPropertyAccessExpression( parent ) &&
			parent.getExpression() === value
		) {
			return addMember( parent.getName() );
		}
		if (
			Node.isElementAccessExpression( parent ) &&
			parent.getExpression() === value
		) {
			const key = unwrap( parent.getArgumentExpression() );
			return ! Node.isIdentifier( key ) && addMember( staticName( key ) );
		}
		if (
			Node.isVariableDeclaration( parent ) &&
			parent.getInitializer() === value
		) {
			const names = parent.getNameNode();
			return (
				Node.isObjectBindingPattern( names ) &&
				names
					.getElements()
					.every(
						( binding ) =>
							! binding.getDotDotDotToken() &&
							! binding.getInitializer() &&
							addMember(
								staticName(
									binding.getPropertyNameNode() ??
										binding.getNameNode()
								)
							)
					)
			);
		}
		return false;
	}

	const resolved = uses.every( ( use ) =>
		followReads(
			use,
			( value, parent ) =>
				Node.isCallExpression( parent ) &&
				parent.getArguments()[ 0 ] === value &&
				isPrivateOperation(
					parent.getExpression(),
					'unlock',
					resolveExport
				) &&
				followReads( parent, readMember )
		)
	);
	return resolved && members.size ? [ ...members ].sort() : undefined;
}

function getPrivateData( node: Node | undefined ): Node | undefined {
	if ( Node.isIdentifier( node ) ) {
		const declaration = node.getSymbol()?.getValueDeclaration();
		if ( Node.isVariableDeclaration( declaration ) ) {
			return unwrap( declaration.getInitializer() );
		}
	}
	return node;
}

export function readLockedMembers(
	target: Identifier,
	resolveExport: ResolveExport
): string[] {
	const binding = target.getSymbol();
	if ( ! binding ) {
		throw new Error( 'Could not resolve the exported privateApis object.' );
	}
	const locks = target
		.getSourceFile()
		.getDescendantsOfKind( SyntaxKind.CallExpression )
		.filter( ( call ) => {
			const object = unwrap( call.getArguments()[ 0 ] );
			return (
				Node.isIdentifier( object ) &&
				object.getSymbol() === binding &&
				isPrivateOperation(
					call.getExpression(),
					'lock',
					resolveExport
				)
			);
		} );
	if ( locks.length !== 1 ) {
		throw new Error(
			'Could not identify a single lock registration for privateApis.'
		);
	}
	const data = getPrivateData( unwrap( locks[ 0 ].getArguments()[ 1 ] ) );
	if ( ! Node.isObjectLiteralExpression( data ) ) {
		throw new Error(
			'Could not resolve the privateApis lock data to an object literal.'
		);
	}
	const names = data
		.getProperties()
		.map( ( member ) =>
			staticName(
				'getNameNode' in member ? member.getNameNode() : undefined
			)
		);
	if ( names.some( ( name ) => name === undefined ) ) {
		throw new Error( 'Found a nonliteral private API name.' );
	}
	return [
		...new Set( names.filter( ( name ) => name !== undefined ) ),
	].sort();
}
