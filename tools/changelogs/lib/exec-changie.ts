import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire( import.meta.url );
const changiePackage = require.resolve( 'changie/package.json' );
export const changieBin = path.resolve(
	path.dirname( changiePackage ),
	require( changiePackage ).bin.changie
);

/**
 * Executes a Changie command using the bundled binary.
 *
 * @param args     Arguments passed to Changie.
 * @param repoRoot Path to the Gutenberg repo root.
 * @return Execution result with stdout, stderr, and exit code.
 */
export function execChangie(
	args: string[],
	repoRoot: string = process.cwd()
) {
	return spawnSync( process.execPath, [ changieBin, ...args ], {
		cwd: repoRoot,
		encoding: 'utf8',
		// Release jobs also have npm credentials. Templates can read the environment.
		env: {
			PATH: process.env.PATH,
			HOME: process.env.HOME,
			SystemRoot: process.env.SystemRoot,
			TZ: process.env.TZ,
		},
		// A merge preview contains every project's complete history.
		maxBuffer: 16 * 1024 * 1024,
	} );
}
