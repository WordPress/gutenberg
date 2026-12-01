import { Node, Project, VariableDeclarationKind } from 'ts-morph';
import type { Identifier, SourceFile } from 'ts-morph';
import { resolveJavaScriptFile } from './module-resolution.ts';

export type ResolveExport = (
	source: SourceFile,
	request: string,
	name: string
) => Node | undefined;

export function createJavaScriptProject() {
	return new Project( {
		compilerOptions: { allowJs: true, noLib: true, noResolve: true },
		skipFileDependencyResolution: true,
	} );
}

export function createExportBindingResolver( root: string, project: Project ) {
	function findExportedBinding(
		source: SourceFile,
		name: string,
		visited = new Set< SourceFile >()
	): Node | undefined {
		if ( visited.has( source ) ) {
			return undefined;
		}
		const path = new Set( visited ).add( source );
		const symbol = source
			.getExportSymbols()
			.find( ( item ) => item.getName() === name );
		let declaration: Node | undefined = symbol?.getDeclarations()[ 0 ];
		if ( Node.isExportSpecifier( declaration ) ) {
			const request = declaration
				.getExportDeclaration()
				.getModuleSpecifierValue();
			if ( request ) {
				return resolveExport(
					source,
					request,
					declaration.getName(),
					path
				);
			}
			declaration = declaration.getLocalTargetDeclarations()[ 0 ];
		}
		if ( Node.isImportSpecifier( declaration ) ) {
			return resolveExport(
				source,
				declaration.getImportDeclaration().getModuleSpecifierValue(),
				declaration.getName(),
				path
			);
		}
		if ( declaration ) {
			return declaration;
		}
		const wildcardBindings = new Set< Node >();
		for ( const reexport of source.getExportDeclarations() ) {
			const request = reexport.getModuleSpecifierValue();
			if ( ! reexport.compilerNode.exportClause && request ) {
				const binding = resolveExport( source, request, name, path );
				if ( binding ) {
					wildcardBindings.add( binding );
				}
			}
		}
		if ( wildcardBindings.size === 1 ) {
			return [ ...wildcardBindings ][ 0 ];
		}
		return undefined;
	}

	function resolveExport(
		source: SourceFile,
		request: string,
		name: string,
		path = new Set< SourceFile >()
	): Node | undefined {
		const target =
			request.startsWith( '.' ) &&
			resolveJavaScriptFile( root, source.getFilePath(), request );
		if ( target ) {
			return findExportedBinding(
				project.addSourceFileAtPath( target ),
				name,
				path
			);
		}
		return undefined;
	}

	return { findExportedBinding, resolveExport };
}

// Resolve a namespace identifier or a chain of simple const aliases to its import.
export function getNamespace( node: Node ): Identifier | undefined {
	while ( Node.isIdentifier( node ) ) {
		const [ declaration ] = node.getSymbol()?.getDeclarations() ?? [];
		if ( Node.isNamespaceImport( declaration ) ) {
			return declaration.getNameNode();
		}
		if (
			! Node.isVariableDeclaration( declaration ) ||
			declaration.getVariableStatement()?.getDeclarationKind() !==
				VariableDeclarationKind.Const
		) {
			break;
		}
		const initializer = declaration.getInitializer();
		// A const alias can only refer to a binding that has already initialized.
		if ( ! initializer || declaration.getStart() > node.getStart() ) {
			break;
		}
		node = initializer;
	}
	return undefined;
}
