import { Node } from 'ts-morph';

const privateApiOptInName = '__dangerousOptInToUnstableAPIsOnlyForCoreModules';

export function unwrap( node: Node | undefined ): Node | undefined {
	while ( Node.isParenthesizedExpression( node ) ) {
		node = node.getExpression();
	}
	return node;
}

export function isPrivateOperation(
	node: Node,
	operation: 'lock' | 'unlock'
): boolean {
	const callee = unwrap( node );
	if ( ! Node.isIdentifier( callee ) ) {
		return false;
	}
	const symbol = callee.getSymbol();
	const binding = (
		symbol?.isAlias() ? symbol.getAliasedSymbol() : symbol
	)?.getDeclarations()[ 0 ];
	if ( ! Node.isBindingElement( binding ) ) {
		return false;
	}

	const pattern = binding.getParent();
	const declaration = pattern.getParent();
	if (
		! Node.isObjectBindingPattern( pattern ) ||
		! Node.isVariableDeclaration( declaration ) ||
		staticName( binding.getPropertyNameNode() ?? binding.getNameNode() ) !==
			operation
	) {
		return false;
	}
	const initializer = unwrap( declaration.getInitializer() );
	if ( ! Node.isCallExpression( initializer ) ) {
		return false;
	}

	const optIn = unwrap( initializer.getExpression() );
	const imported = Node.isIdentifier( optIn )
		? optIn.getSymbol()?.getDeclarations()[ 0 ]
		: undefined;
	return (
		Node.isImportSpecifier( imported ) &&
		imported.getName() === privateApiOptInName &&
		imported.getImportDeclaration().getModuleSpecifierValue() ===
			'@wordpress/private-apis'
	);
}

export function staticName( node: Node | undefined ): string | undefined {
	if ( Node.isIdentifier( node ) ) {
		return node.getText();
	}
	if ( Node.isStringLiteral( node ) || Node.isNumericLiteral( node ) ) {
		return String( node.getLiteralValue() );
	}
	return undefined;
}
