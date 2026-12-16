import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadChangieConfig } from './config.ts';
import { readFragments } from './validate.ts';
import { execChangie } from './exec-changie.ts';

/**
 * Loads all unreleased fragments from `.changes/unreleased`.
 *
 * @param repoRoot Path to Gutenberg repository root.
 * @param project  Optional project to load.
 * @return Array of parsed fragments.
 */
export function loadUnreleasedFragments(
	repoRoot: string = process.cwd(),
	project?: string
) {
	const { fragments, errors } = readFragments( repoRoot, project );
	if ( errors.length ) {
		throw new Error( errors.join( '\n' ) );
	}

	return fragments;
}

/**
 * Generates Markdown preview for pending unreleased fragments of a package
 * using Changie's native batch dry-run.
 *
 * @param packageName Package directory name (e.g. 'components' or 'ui').
 * @param repoRoot    Path to Gutenberg repository root.
 * @return Formatted Markdown section.
 */
export function previewUnreleasedFragments(
	packageName: string,
	repoRoot: string = process.cwd()
): string {
	const normalized = packageName
		.replace( /^@wordpress\//, '' )
		.replace( /^packages\//, '' );
	const projectFragments = loadUnreleasedFragments( repoRoot, normalized );

	if ( projectFragments.length === 0 ) {
		return `## Unreleased\n\n_No unreleased fragments found for @wordpress/${ normalized }._\n`;
	}

	// Changie decodes every file before applying --project. Give the compiler
	// just this project's files so a bad timestamp elsewhere cannot block it.
	const root = fs.mkdtempSync( path.join( tmpdir(), 'changie-preview-' ) );
	try {
		const config = loadChangieConfig( repoRoot );
		const directory = path.join( root, '.changes', 'unreleased' );
		fs.mkdirSync( directory, { recursive: true } );
		fs.writeFileSync(
			path.join( root, '.changie.yaml' ),
			JSON.stringify( {
				...config,
				changesDir: '.changes',
				unreleasedDir: 'unreleased',
			} )
		);
		for ( const { filePath } of projectFragments ) {
			fs.copyFileSync(
				filePath,
				path.join( directory, path.basename( filePath ) )
			);
		}
		const res = execChangie(
			[ 'batch', '0-unreleased', '--dry-run', '--project', normalized ],
			root
		);
		if ( res.status !== 0 ) {
			throw new Error(
				`Failed to preview unreleased fragments for ${ normalized }: ${ res.error?.message || res.stderr || res.stdout }`
			);
		}
		return res.stdout.trim() + '\n';
	} finally {
		fs.rmSync( root, { recursive: true, force: true } );
	}
}
