import { Node } from 'ts-morph';
import { isPrivateOperation, staticName, unwrap } from './private-apis.ts';

export function readUnlockedMembers( uses: Node[] ): Set< string > | undefined {
	const members = new Set< string >();
	for ( const use of uses ) {
		const call = use.getParent();
		if (
			! Node.isCallExpression( call ) ||
			call.getArguments()[ 0 ] !== use ||
			! isPrivateOperation( call.getExpression(), 'unlock' )
		) {
			return undefined;
		}

		const read = call.getParent();
		if (
			Node.isPropertyAccessExpression( read ) &&
			read.getExpression() === call
		) {
			members.add( read.getName() );
			continue;
		}
		if (
			Node.isElementAccessExpression( read ) &&
			read.getExpression() === call
		) {
			const key = unwrap( read.getArgumentExpression() );
			if (
				! Node.isStringLiteral( key ) &&
				! Node.isNumericLiteral( key )
			) {
				return undefined;
			}
			members.add( String( key.getLiteralValue() ) );
			continue;
		}

		const pattern =
			Node.isVariableDeclaration( read ) && read.getInitializer() === call
				? read.getNameNode()
				: undefined;
		if ( ! Node.isObjectBindingPattern( pattern ) ) {
			return undefined;
		}
		for ( const binding of pattern.getElements() ) {
			const name = staticName(
				binding.getPropertyNameNode() ?? binding.getNameNode()
			);
			if (
				name === undefined ||
				binding.getDotDotDotToken() ||
				binding.getInitializer()
			) {
				return undefined;
			}
			members.add( name );
		}
	}
	return members.size ? members : undefined;
}
