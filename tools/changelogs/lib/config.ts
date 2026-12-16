import fs from 'node:fs';
import path from 'node:path';
import { load } from 'js-yaml';

export interface ChangieProject {
	label: string;
	key: string;
	changelog: string;
}

export interface ChangieConfig {
	changesDir?: string;
	unreleasedDir?: string;
	projects: ChangieProject[];
	kinds?: Array< { label: string } >;
	[ key: string ]: unknown;
}

/**
 * Reads and parses the root `.changie.yaml` configuration.
 *
 * @param repoRoot Path to Gutenberg repository root.
 * @return Parsed Changie configuration.
 */
export function loadChangieConfig(
	repoRoot: string = process.cwd()
): ChangieConfig {
	const configPath = path.resolve( repoRoot, '.changie.yaml' );
	if ( ! fs.existsSync( configPath ) ) {
		return { projects: [] };
	}
	return parseChangieConfig( fs.readFileSync( configPath, 'utf8' ) );
}

/**
 * Read the project list from a checkout or another branch's configuration.
 *
 * @param content Contents of .changie.yaml.
 * @return Parsed Changie configuration.
 */
export function parseChangieConfig( content: string ): ChangieConfig {
	const parsed = ( load( content ) as Partial< ChangieConfig > ) || {};
	return {
		...parsed,
		projects: Array.isArray( parsed.projects ) ? parsed.projects : [],
	};
}

/**
 * Checks all project destinations before compiling or modifying release files.
 *
 * @param repoRoot Repository containing the project changelogs.
 */
export function validateChangieProjects( repoRoot = process.cwd() ): void {
	const config = loadChangieConfig( repoRoot );
	for ( const project of config.projects ) {
		const expected = `packages/${ project.key }/CHANGELOG.md`;
		if (
			typeof project.changelog !== 'string' ||
			! project.changelog.trim() ||
			path.resolve( repoRoot, project.changelog ) !==
				path.resolve( repoRoot, expected )
		) {
			throw new Error(
				`.changie.yaml: project '${ project.key }' must set 'changelog' to '${ expected }'.`
			);
		}
		const destination = path.resolve( repoRoot, project.changelog );
		if (
			! fs.existsSync( destination ) ||
			! fs.statSync( destination ).isFile()
		) {
			throw new Error(
				`.changie.yaml: changelog destination '${ project.changelog }' for project '${ project.key }' is not an existing file. Create the package changelog before releasing.`
			);
		}
	}
}

/**
 * Returns the list of package names opted into Changie based on `.changie.yaml`.
 *
 * @param repoRoot Path to Gutenberg repository root.
 * @return Array of package directory names (e.g. ['components', 'ui']).
 */
export function getChangieProjects(
	repoRoot: string = process.cwd()
): string[] {
	const config = loadChangieConfig( repoRoot );
	return ( config.projects || [] ).map( ( project ) => project.key );
}
