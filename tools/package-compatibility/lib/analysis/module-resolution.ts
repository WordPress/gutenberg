import { statSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { ts } from 'ts-morph';
import type { Manifest } from '../npm-artifacts.ts';

const packageEntryOptions: ts.CompilerOptions = {
	allowJs: true,
	module: ts.ModuleKind.ESNext,
	moduleResolution: ts.ModuleResolutionKind.Bundler,
	customConditions: [ 'module', 'browser', 'production', 'webpack' ],
	// This internal TypeScript option skips declarations and the types condition.
	noDtsResolution: true,
};

function isJavaScriptFile( file: string ): boolean {
	return (
		/\.[cm]?jsx?$/.test( file ) &&
		statSync( file, { throwIfNoEntry: false } )?.isFile() === true
	);
}

export function resolveJavaScriptFile(
	root: string,
	from: string,
	name: string
): string | undefined {
	const path = resolve( dirname( from ), name );
	const location = relative( root, path );
	if ( /^(?:\.\.(?:[/\\]|$))/.test( location ) ) {
		throw new Error( `The import ${ name } points outside the package.` );
	}
	return [
		path,
		path + '.js',
		path + '.mjs',
		resolve( path, 'index.js' ),
		resolve( path, 'index.mjs' ),
	].find( isJavaScriptFile );
}

export function resolvePackageEntry(
	root: string,
	manifest: Manifest,
	request = manifest.name
): string | undefined {
	const { name, exports } = manifest;
	if ( exports === undefined ) {
		throw new Error(
			'The package.json file is missing the exports field required for compatibility checks.'
		);
	}
	// Resolve a self-reference using only the extracted package's exports.
	const manifestPath = resolve( root, 'package.json' );
	const manifestSource = JSON.stringify( { name, exports } );
	const { resolvedModule } = ts.resolveModuleName(
		request,
		manifestPath,
		packageEntryOptions,
		{
			fileExists( file ) {
				if ( resolve( file ) === manifestPath ) {
					return true;
				}
				const location = relative( root, file );
				return (
					! isAbsolute( location ) &&
					! /^(?:\.\.(?:[/\\]|$))/.test( location ) &&
					! location.split( sep ).includes( 'node_modules' ) &&
					isJavaScriptFile( file )
				);
			},
			readFile( file ) {
				return resolve( file ) === manifestPath
					? manifestSource
					: undefined;
			},
		}
	);
	return resolvedModule?.resolvedFileName;
}

export function dependencyName( specifier: string ): string | undefined {
	return /^((?:@[^/]+\/)?[^/]+)/.exec( specifier )?.[ 1 ];
}

export function isWordPressPackageName( name: string ): boolean {
	return /^@wordpress\/[a-z0-9._-]+$/.test( name );
}
