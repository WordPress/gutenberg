import { Project, ts } from 'ts-morph';

export function createJavaScriptProject( { resolveImports = false } = {} ) {
	return new Project( {
		compilerOptions: {
			allowJs: true,
			noLib: true,
			noResolve: ! resolveImports,
			...( resolveImports && {
				module: ts.ModuleKind.ESNext,
				moduleResolution: ts.ModuleResolutionKind.Bundler,
				noDtsResolution: true,
				types: [],
			} ),
		},
		skipFileDependencyResolution: true,
	} );
}
