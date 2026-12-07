import { globSync, readdirSync } from 'node:fs';
import path from 'node:path';

export function globFiles(
	patterns: string | string[],
	cwd: string,
	exclude?: string[]
): string[] {
	return globSync( patterns, { cwd, exclude, withFileTypes: true } )
		.filter( ( entry ) => ! entry.isDirectory() )
		.map( ( entry ) =>
			path.relative( cwd, path.join( entry.parentPath, entry.name ) )
		);
}

// Native globbing skips hidden names unless the pattern names them explicitly.
export function* walkFiles(
	rootDir: string,
	excludeDirectory: ( name: string, relativePath: string ) => boolean,
	directory = ''
): Generator< string, void, unknown > {
	for ( const entry of readdirSync( path.join( rootDir, directory ), {
		withFileTypes: true,
	} ) ) {
		const relativePath = directory
			? `${ directory }/${ entry.name }`
			: entry.name;
		if ( entry.isDirectory() ) {
			if ( ! excludeDirectory( entry.name, relativePath ) ) {
				yield* walkFiles( rootDir, excludeDirectory, relativePath );
			}
		} else {
			yield relativePath;
		}
	}
}
