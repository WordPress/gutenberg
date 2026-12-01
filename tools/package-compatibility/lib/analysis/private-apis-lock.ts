import { relative } from 'node:path';
import { Node, SyntaxKind } from 'ts-morph';
import { createJavaScriptProject } from './javascript-project.ts';
import { resolveJavaScriptFile } from './module-resolution.ts';
import { isPrivateOperation, staticName, unwrap } from './private-apis.ts';

export function readLockedMembers(
	root: string,
	entry: string
): Set< string > {
	const project = createJavaScriptProject( { resolveImports: true } );
	const files = new Set( [ entry ] );
	for ( const file of files ) {
		const source = project.addSourceFileAtPath( file );
		for ( const declaration of [
			...source.getImportDeclarations(),
			...source.getExportDeclarations(),
		] ) {
			const request = declaration.getModuleSpecifierValue();
			if (
				! request?.startsWith( '.' ) ||
				declaration.isTypeOnly() ||
				/\.(?:css|scss|json|svg|wasm)$/.test( request )
			) {
				continue;
			}
			const target = resolveJavaScriptFile( root, file, request );
			if ( ! target ) {
				throw new Error(
					`Could not resolve ${ request } in ${ relative( root, file ) }.`
				);
			}
			files.add( target );
		}
	}

	const [ registration, otherRegistration ] = project
		.getSourceFiles()
		.flatMap( ( source ) =>
			source
				.getDescendantsOfKind( SyntaxKind.CallExpression )
				.filter( ( call ) =>
					isPrivateOperation( call.getExpression(), 'lock' )
				)
		);
	if ( ! registration ) {
		throw new Error( 'Could not find a private API lock() call.' );
	}
	if ( otherRegistration ) {
		throw new Error( 'Found multiple private API lock() calls.' );
	}

	const argument = unwrap( registration.getArguments()[ 1 ] );
	const declaration = Node.isIdentifier( argument )
		? argument.getSymbol()?.getValueDeclaration()
		: undefined;
	const data = Node.isVariableDeclaration( declaration )
		? unwrap( declaration.getInitializer() )
		: argument;
	if ( ! Node.isObjectLiteralExpression( data ) ) {
		throw new Error(
			'Could not resolve the second argument of lock() to an object literal.'
		);
	}
	const names = new Set< string >();
	for ( const member of data.getProperties() ) {
		const name = staticName(
			Node.isSpreadAssignment( member ) ? undefined : member.getNameNode()
		);
		if ( name === undefined ) {
			throw new Error( 'Found a nonliteral private API name.' );
		}
		names.add( name );
	}
	return names;
}
