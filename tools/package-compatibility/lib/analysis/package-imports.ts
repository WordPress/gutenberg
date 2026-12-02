import { relative, sep } from 'node:path';
import { Node, SyntaxKind, VariableDeclarationKind } from 'ts-morph';
import type {
	Identifier,
	PropertyAccessExpression,
	SourceFile,
} from 'ts-morph';
import type { SkippedPath } from '../allowlist.ts';
import { readAllowlist, readSourcePath } from '../allowlist.ts';
import type { Manifest } from '../npm-artifacts.ts';
import { createJavaScriptProject } from './javascript-project.ts';
import {
	dependencyName,
	resolveJavaScriptFile,
	resolvePackageEntry,
} from './module-resolution.ts';
import { readUnlockedMembers } from './private-apis-unlock.ts';

type Requirement = {
	names: Set< string >;
	privateMembers?: Set< string >;
	unknown: boolean;
};

export function readPackageImports(
	root: string,
	manifest: Manifest,
	dependencies: ReadonlySet< string >,
	bundledRequests: ReadonlySet< string >,
	allowlist = readAllowlist()
) {
	const entry = resolvePackageEntry( root, manifest );
	if ( ! entry ) {
		throw new Error(
			'The bundled package has no resolvable browser JavaScript entry.'
		);
	}
	const project = createJavaScriptProject( { resolveImports: true } );
	const visited = new Set< string >();
	const requirements: Map< string, Requirement > = new Map();
	const skippedPaths: SkippedPath[] = [];
	const allowlistedSources = allowlist.get( manifest.name );

	function visit( file: string ) {
		if ( visited.has( file ) ) {
			return;
		}
		visited.add( file );
		if ( allowlistedSources ) {
			const relativePath = readSourcePath( root, file );
			const reason = relativePath
				? allowlistedSources.get( relativePath )
				: undefined;
			if ( relativePath && reason !== undefined ) {
				skippedPaths.push( {
					package: manifest.name,
					relativePath,
					reason,
					file: relative( root, file ).split( sep ).join( '/' ),
				} );
				return;
			}
		}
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
	return { requirements, skippedPaths };
}

/**
 * Records the named and default exports this file imports or re-exports.
 * Also records static namespace reads. Namespace escapes, wildcard re-exports,
 * and literal `import()` or `require()` calls mark the required exports as unknown.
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
		const namespace = isImport
			? declaration.getNamespaceImport()
			: undefined;
		if ( namespace ) {
			readNamespace( namespace, result );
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
			if ( specifier.isTypeOnly() || name === 'default' ) {
				continue;
			}
			if ( name !== 'privateApis' ) {
				result.names.add( name );
				continue;
			}
			const identifier = Node.isImportSpecifier( specifier )
				? ( specifier.getAliasNode() ?? specifier.getNameNode() )
				: undefined;
			recordPrivateUses(
				result,
				Node.isIdentifier( identifier )
					? identifier
							.findReferencesAsNodes()
							.filter( ( use ) => use !== identifier )
					: []
			);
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
function readNamespace( namespace: Identifier, requirement: Requirement ) {
	const bindings = new Set( [ namespace ] );
	const propertyReads = new Set< PropertyAccessExpression >();
	const privateReads: Node[] = [];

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
					if ( argument.getLiteralValue() === 'privateApis' ) {
						privateReads.push( parent );
					} else {
						requirement.names.add( argument.getLiteralValue() );
					}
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
			}
			requirement.unknown = true;
		}
	}

	// A guard can use a different alias for the same namespace.
	for ( const read of propertyReads ) {
		if ( read.getName() === 'privateApis' ) {
			privateReads.push( read );
		} else if ( ! isGuardedRead( read, propertyReads ) ) {
			requirement.names.add( read.getName() );
		}
	}
	if ( privateReads.some( isConditionalRead ) ) {
		requirement.unknown = true;
	} else if ( privateReads.length ) {
		recordPrivateUses( requirement, privateReads );
	}
}

function recordPrivateUses( requirement: Requirement, uses: Node[] ) {
	const members = readUnlockedMembers( uses );
	if ( ! members ) {
		requirement.unknown = true;
		return;
	}
	const privateMembers = ( requirement.privateMembers ??= new Set() );
	for ( const member of members ) {
		privateMembers.add( member );
	}
}

function isConditionalRead( read: Node ): boolean {
	return read.getAncestors().some( ( ancestor ) => {
		if (
			Node.isIfStatement( ancestor ) ||
			Node.isConditionalExpression( ancestor ) ||
			Node.isCaseClause( ancestor ) ||
			Node.isDefaultClause( ancestor )
		) {
			return true;
		}
		if ( ! Node.isBinaryExpression( ancestor ) ) {
			return false;
		}
		const operator = ancestor.getOperatorToken().getKind();
		return (
			operator === SyntaxKind.AmpersandAmpersandToken ||
			operator === SyntaxKind.BarBarToken ||
			operator === SyntaxKind.QuestionQuestionToken
		);
	} );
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
