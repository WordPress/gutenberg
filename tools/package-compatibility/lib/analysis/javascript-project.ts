import { Project } from 'ts-morph';

export function createJavaScriptProject() {
	return new Project( {
		compilerOptions: { allowJs: true, noLib: true, noResolve: true },
		skipFileDependencyResolution: true,
	} );
}
