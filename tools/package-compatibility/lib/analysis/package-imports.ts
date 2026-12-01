import { relative } from 'node:path';
import { Node, SyntaxKind } from 'ts-morph';
import type { SourceFile } from 'ts-morph';
import type { Manifest } from '../npm-artifacts.ts';
import { createJavaScriptProject } from './javascript-project.ts';
import {
	dependencyName,
	resolveJavaScriptFile,
	resolvePackageEntry,
} from './module-resolution.ts';

type Requirement = {
	names: Set< string >;
	unknown: boolean;
};

export function readPackageImports(
	root: string,
	manifest: Manifest,
	dependencies: ReadonlySet< string >,
	bundledRequests: ReadonlySet< string >
): Map< string, Requirement > {
	const entry = resolvePackageEntry( root, manifest );
	if ( ! entry ) {
		throw new Error(
			'The bundled package has no resolvable browser JavaScript entry.'
		);
	}
	const project = createJavaScriptProject();
	const visited = new Set< string >();
	const requirements: Map< string, Requirement > = new Map();

	function visit( file: string ) {
		if ( visited.has( file ) ) {
			return;
		}
		visited.add( file );
		const source = project.addSourceFileAtPath( file );

		function visitRequest( request: string ): Requirement | undefined {
			if ( request.startsWith( '.' ) ) {
				if ( ! /\.(?:css|scss|json|svg|wasm)$/.test( request ) ) {
					const target = resolveJavaScriptFile( root, file, request );
					if ( ! target ) {
						throw new Error(
							`Could not resolve ${ request } in ${ relative( root, file ) }.`
						);
					}
					visit( target );
				}
				return undefined;
			}
			const name = dependencyName( request );
			if (
				! name ||
				! dependencies.has( name ) ||
				bundledRequests.has( request )
			) {
				return undefined;
			}
			const result = requirements.get( request ) ?? {
				names: new Set(),
				unknown: false,
			};
			requirements.set( request, result );
			return result;
		}
		readModuleImports( source, root, visitRequest );
	}

	visit( entry );
	return requirements;
}

/**
 * Records the named and default exports this file imports or re-exports.
 * Namespace imports, wildcard re-exports, and literal `import()` or `require()`
 * calls mark the required exports as unknown.
 *
 * @param source       JavaScript file to scan.
 * @param root         Package directory used for relative paths in errors.
 * @param visitRequest Follows local files and returns records for tracked external dependencies.
 */
function readModuleImports(
	source: SourceFile,
	root: string,
	visitRequest: ( request: string ) => Requirement | undefined
) {
	for ( const declaration of [
		...source.getImportDeclarations(),
		...source.getExportDeclarations(),
	] ) {
		const request = declaration.getModuleSpecifierValue();
		if ( ! request || declaration.isTypeOnly() ) {
			continue;
		}
		const result = visitRequest( request );
		if ( ! result ) {
			continue;
		}
		const isImport = Node.isImportDeclaration( declaration );
		const specifiers = isImport
			? declaration.getNamedImports()
			: declaration.getNamedExports();
		if (
			( isImport && declaration.getNamespaceImport() ) ||
			( ! isImport && ! specifiers.length )
		) {
			result.unknown = true;
		}
		if (
			( isImport && declaration.getDefaultImport() ) ||
			specifiers.some( ( item ) => item.getName() === 'default' )
		) {
			result.names.add( 'default' );
		}
		for ( const specifier of specifiers ) {
			const name = specifier.getName();
			if ( ! specifier.isTypeOnly() && name !== 'default' ) {
				result.names.add( name );
			}
		}
	}
	for ( const call of source.getDescendantsOfKind(
		SyntaxKind.CallExpression
	) ) {
		const callee = call.getExpression();
		if (
			callee.getKind() !== SyntaxKind.ImportKeyword &&
			( ! Node.isIdentifier( callee ) || callee.getText() !== 'require' )
		) {
			continue;
		}
		const [ argument ] = call.getArguments();
		if ( ! Node.isStringLiteral( argument ) ) {
			throw new Error(
				`Found a computed module request in ${ relative( root, source.getFilePath() ) }.`
			);
		}
		const request = argument.getLiteralValue();
		if (
			request.startsWith( '.' ) &&
			Node.isIdentifier( callee ) &&
			callee
				.getSymbol()
				?.getDeclarations()
				.some( Node.isParameterDeclaration )
		) {
			// A vendored module can resolve relative requests through its own loader.
			continue;
		}
		const result = visitRequest( request );
		if ( result ) {
			result.unknown = true;
		}
	}
}
