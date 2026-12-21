import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execChangie } from './exec-changie.ts';
import { loadUnreleasedFragments } from './preview.ts';
import {
	getChangieProjects,
	loadChangieConfig,
	validateChangieProjects,
} from './config.ts';

export { attributeUnreleasedFragments } from './pr-attribution.ts';

/**
 * Find direct edits to generated changelogs, which a merge would discard.
 *
 * @param repoRoot Repository containing the project changelogs.
 * @return One error for each changelog that differs from its release files.
 */
export function findEditedChangelogs( repoRoot = process.cwd() ) {
	validateChangieProjects( repoRoot );
	const {
		projects,
		changesDir = '.changes',
		headerPath,
	} = loadChangieConfig( repoRoot );
	if ( ! projects.length ) {
		return [];
	}
	// A dry run prints the project changelogs in configuration order.
	const result = execChangie( [ 'merge', '--dry-run' ], repoRoot );
	if ( result.status !== 0 ) {
		throw new Error(
			`changie merge failed: ${ result.error?.message || result.stderr || result.stdout }`
		);
	}
	const committed = projects.map( ( { changelog } ) =>
		readFileSync( resolve( repoRoot, changelog ), 'utf8' )
	);
	// Each changelog starts with the shared header, so split on it to compare
	// each file. If that fails, compare them all at once and name every file.
	const header =
		typeof headerPath === 'string'
			? readFileSync(
					resolve( repoRoot, changesDir, headerPath ),
					'utf8'
				).trim()
			: '';
	const generated = header
		? result.stdout
				.split( header )
				.slice( 1 )
				.map( ( part ) => header + part )
		: [ result.stdout ];
	const split = generated.length === projects.length;
	if ( ! split && result.stdout === committed.join( '' ) ) {
		return [];
	}
	return projects
		.filter( ( _, i ) => ! split || generated[ i ] !== committed[ i ] )
		.map(
			( { key, changelog } ) =>
				`${ changelog }: This file is generated from ${ changesDir }/${ key }/, so the next release would overwrite this edit. Use npm run changelog:add for pending entries. To correct a released note, edit its file in ${ changesDir }/${ key }/ and run npm exec --workspace @wordpress/changelog-tools --no -- changie merge.`
		);
}

/**
 * Prevent a merge from discarding direct edits to a generated changelog.
 *
 * @param repoRoot Repository containing the project changelogs.
 */
export function checkGeneratedChangelogs( repoRoot = process.cwd() ) {
	const errors = findEditedChangelogs( repoRoot );
	if ( errors.length ) {
		throw new Error( errors.join( '\n' ) );
	}
}

/**
 * Batches an explicit release for an opted-in Changie package.
 *
 * @param packageName Target package directory name (e.g. 'components').
 * @param version     Explicit version to batch.
 * @param repoRoot    Path to the Gutenberg repo root.
 */
export function batchChangiePackage(
	packageName: string,
	version: string,
	repoRoot: string = process.cwd()
) {
	validateChangieProjects( repoRoot );
	const normalized = packageName
		.replace( /^@wordpress\//, '' )
		.replace( /^packages\//, '' );
	const res = execChangie(
		[ 'batch', version, '--project', normalized ],
		repoRoot
	);
	if ( res.status !== 0 ) {
		throw new Error(
			`changie batch failed for ${ normalized }: ${ res.stderr || res.stdout }`
		);
	}
}

/**
 * Merges all Changie release files into package CHANGELOG.md files.
 *
 * @param repoRoot Path to the Gutenberg repo root.
 */
export function mergeChangieChangelogs( repoRoot: string = process.cwd() ) {
	validateChangieProjects( repoRoot );
	const res = execChangie( [ 'merge' ], repoRoot );
	if ( res.status !== 0 ) {
		throw new Error(
			`changie merge failed: ${ res.stderr || res.stdout }`
		);
	}
}

/**
 * Pass only fragment kinds to Gutenberg's version calculation. The description
 * and the Markdown templates must never influence the version.
 *
 * @param repoRoot Path to the Gutenberg repo root.
 * @return Changelog lines for each configured package.
 */
export function getChangieUnreleasedLines( repoRoot = process.cwd() ) {
	const lines = new Map(
		getChangieProjects( repoRoot ).map( ( key ) => [
			key,
			[ '## Unreleased' ],
		] )
	);
	// Read all fragments once, including any backported to a manual branch.
	// Validation rejects a fragment if this branch doesn't know its project.
	for ( const { project, kind } of loadUnreleasedFragments( repoRoot ) ) {
		lines.get( project )?.push( `### ${ kind }` );
	}
	return lines;
}
