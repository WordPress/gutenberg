import { relative } from 'node:path';
import { Node, SyntaxKind, VariableDeclarationKind } from 'ts-morph';
import type {
	Identifier,
	PropertyAccessExpression,
	SourceFile,
} from 'ts-morph';
import type { Manifest } from '../npm-artifacts.ts';
import {
	createExportBindingResolver,
	createJavaScriptProject,
} from './javascript-project.ts';
import type { ResolveExport } from './javascript-project.ts';
import {
	dependencyName,
	resolveJavaScriptFile,
	resolvePackageEntry,
} from './module-resolution.ts';
import { readUnlockedMembers } from './private-apis.ts';

type Requirement = {
	names: Set< string >;
	privateMembers?: Set< string >;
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
	const { resolveExport } = createExportBindingResolver( root, project );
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
		readModuleImports( source, root, visitRequest, resolveExport );
	}

	visit( entry );
	return requirements;
}

/**
 * Records the named and default exports this file imports or re-exports.
 * Also records static namespace reads. Namespace escapes, wildcard re-exports,
 * and literal `import()` or `require()` calls mark the required exports as unknown.
 *
 * @param source        JavaScript file to scan.
 * @param root          Package directory used for relative paths in errors.
 * @param visitRequest  Follows local files and returns records for tracked external dependencies.
 * @param resolveExport Finds local bindings for imported functions.
 */
function readModuleImports(
	source: SourceFile,
	root: string,
	visitRequest: ( request: string ) => Requirement | undefined,
	resolveExport: ResolveExport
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
		const namespace = isImport
			? declaration.getNamespaceImport()
			: undefined;
		if ( namespace ) {
			readNamespace( namespace, result, resolveExport );
		}
		if ( ! isImport && ! specifiers.length ) {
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
				if ( name === 'privateApis' ) {
					readPrivateUse( result, specifier, resolveExport );
				}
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

// A namespace import doesn't list the exports it needs. Follow const aliases
// and collect static property reads. An if guard makes that property optional
// in its guarded branch. Computed keys and uses of the whole namespace leave
// the requirements unknown.
//
// import * as element from '@wordpress/element';
// const alias = element;
//
// export function mount( container ) {
//     const view = alias.createElement( 'p', null, 'Hello' );
//     if ( element.createRoot ) {
//         alias.createRoot( container ).render( view );
//     }
// }
//
// The checker requires createElement. The if condition and the guarded call
// both read createRoot on the same namespace, so createRoot is optional.
function readNamespace(
	namespace: Identifier,
	requirement: Requirement,
	resolveExport: ResolveExport
) {
	const bindings = new Set( [ namespace ] );
	const propertyReads = new Set< PropertyAccessExpression >();

	for ( const binding of bindings ) {
		for ( const reference of binding.findReferencesAsNodes() ) {
			if ( reference === binding ) {
				continue;
			}
			const parent = reference.getParent();
			if (
				Node.isPropertyAccessExpression( parent ) &&
				parent.getExpression() === reference
			) {
				propertyReads.add( parent );
				continue;
			}
			if (
				Node.isElementAccessExpression( parent ) &&
				parent.getExpression() === reference
			) {
				const argument = parent.getArgumentExpression();
				if ( Node.isStringLiteral( argument ) ) {
					recordRead( argument.getLiteralValue(), parent );
					continue;
				}
			}
			if (
				Node.isVariableDeclaration( parent ) &&
				parent.getInitializer() === reference
			) {
				const alias = parent.getNameNode();
				const statement = parent.getVariableStatement();
				if (
					Node.isIdentifier( alias ) &&
					statement?.getDeclarationKind() ===
						VariableDeclarationKind.Const &&
					! statement.isExported()
				) {
					bindings.add( alias );
					continue;
				}
				if (
					Node.isObjectBindingPattern( alias ) &&
					alias.getElements().length
				) {
					for ( const element of alias.getElements() ) {
						const key =
							element.getPropertyNameNode() ??
							element.getNameNode();
						const name = Node.isStringLiteral( key )
							? key.getLiteralValue()
							: Node.isIdentifier( key ) && key.getText();
						if (
							name === 'privateApis' &&
							! element.getInitializer() &&
							! element.getDotDotDotToken()
						) {
							recordRead( name, element );
						} else {
							requirement.unknown = true;
						}
					}
					continue;
				}
			}
			requirement.unknown = true;
		}
	}

	// A guard can use a different alias for the same namespace.
	for ( const read of propertyReads ) {
		if ( ! isGuardedRead( read, propertyReads ) ) {
			recordRead( read.getName(), read );
		}
	}

	function recordRead( name: string, node: Node ) {
		requirement.names.add( name );
		if ( name === 'privateApis' ) {
			readPrivateUse( requirement, node, resolveExport );
		}
	}
}

function readPrivateUse(
	result: Requirement,
	node: Node,
	resolveExport: ResolveExport
) {
	let binding;
	if ( Node.isImportSpecifier( node ) ) {
		binding = node.getAliasNode() ?? node.getNameNode();
	} else if ( Node.isBindingElement( node ) ) {
		binding = node.getNameNode();
	}
	const names = readUnlockedMembers(
		Node.isIdentifier( binding )
			? binding
					.findReferencesAsNodes()
					.filter( ( use ) => use !== binding )
			: [ node ],
		resolveExport
	);
	if ( ! names ) {
		result.unknown = true;
		return;
	}
	const members = ( result.privateMembers ??= new Set() );
	for ( const name of names ) {
		members.add( name );
	}
}

function isGuardedRead(
	access: PropertyAccessExpression,
	propertyReads: ReadonlySet< PropertyAccessExpression >
): boolean {
	const ancestors = access.getAncestors();
	return ancestors.some( ( parent ) => {
		if ( ! Node.isIfStatement( parent ) ) {
			return false;
		}
		const condition = parent.getExpression();
		return (
			Node.isPropertyAccessExpression( condition ) &&
			propertyReads.has( condition ) &&
			condition.getName() === access.getName() &&
			( condition === access ||
				ancestors.includes( parent.getThenStatement() ) )
		);
	} );
}
