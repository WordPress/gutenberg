import { ts } from 'ts-morph';
import type { Manifest } from '../npm-artifacts.ts';
import { createJavaScriptProject } from './javascript-project.ts';
import { resolvePackageEntry } from './module-resolution.ts';

export function readPackageExports(
	root: string,
	manifest: Manifest
): Set< string > | undefined {
	const entry = resolvePackageEntry( root, manifest );
	if ( ! entry ) {
		return undefined;
	}
	const source = createJavaScriptProject().addSourceFileAtPath( entry );
	if ( ! ts.isExternalModule( source.compilerNode ) ) {
		throw new Error(
			'The entrypoint has no statically recognizable ES module exports.'
		);
	}
	if (
		source
			.getExportDeclarations()
			.some(
				( declaration ) =>
					! declaration.compilerNode.exportClause &&
					declaration.getModuleSpecifierValue()
			)
	) {
		throw new Error( 'Could not verify wildcard re-exports.' );
	}
	return new Set(
		source.getExportSymbols().map( ( symbol ) => symbol.getName() )
	);
}
