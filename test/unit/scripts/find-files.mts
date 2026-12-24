import { globSync } from 'node:fs';
import path from 'node:path';

export function globFiles(
	patterns: string | string[],
	cwd: string,
	exclude?: string[]
): string[] {
	return globSync( patterns, { cwd, exclude, withFileTypes: true } )
		.filter( ( entry ) => ! entry.isDirectory() )
		.map( ( entry ) =>
			path
				.relative( cwd, path.join( entry.parentPath, entry.name ) )
				.split( path.sep )
				.join( '/' )
		);
}
