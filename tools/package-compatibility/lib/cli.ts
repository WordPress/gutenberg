import { error as writeError, log as writeLine } from 'node:console';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { getDepsToBundle } from './dependency-extraction.ts';
import { createArtifactStore } from './npm-artifacts.ts';
import { checkPeerRanges } from './peer-ranges.ts';
import type { PackageReport, PackageVersion } from './peer-ranges.ts';

export async function runPeerCheck( {
	target,
	cache,
	reportPath,
}: {
	target: PackageVersion;
	cache?: string;
	reportPath?: string;
} ): Promise< 0 | 1 | 2 > {
	// npm runs the workspace script from its own directory.
	const workingDirectory = process.env.INIT_CWD ?? process.cwd();
	const scratch = mkdtempSync(
		join( tmpdir(), 'wp-package-compatibility-' )
	);
	try {
		const store = createArtifactStore(
			cache
				? resolve( workingDirectory, cache )
				: join( scratch, 'cache' ),
			scratch
		);
		const bundledRequests = getDepsToBundle();
		const report = await checkPeerRanges( store, target, {
			bundledRequests,
		} );
		printPeerReport( report );
		if ( reportPath ) {
			writeFileSync(
				resolve( workingDirectory, reportPath ),
				JSON.stringify( report, null, '\t' ) + '\n'
			);
		}
		return getExitCode( report );
	} catch ( error ) {
		writeError(
			`Could not complete the compatibility scan for ${ target.name }@${ target.version }.`
		);
		writeError( error );
		return 2;
	} finally {
		rmSync( scratch, { recursive: true, force: true } );
	}
}

function printPeerReport( report: PackageReport ) {
	writeLine(
		report.version ? `${ report.name }@${ report.version }` : report.name
	);
	for ( const skipped of report.skippedPaths ?? [] ) {
		writeLine(
			`Skipped ${ skipped.package }/${ skipped.relativePath } in ${ skipped.file }. ${ skipped.reason }`
		);
	}
	for ( const entry of report.staleAllowlist ?? [] ) {
		const path = `${ entry.package }/${ entry.relativePath }`;
		const explanation =
			entry.status === 'unmatched'
				? 'No scanned file maps to this source.'
				: 'The scanner can check this source.';
		writeError(
			`Stale allowlist entry ${ path }. ${ explanation } Review allowlist.json.`
		);
	}
	for ( const dependency of report.dependencies ) {
		const details = dependency.minimumVerified
			? `oldest verified ${ dependency.minimumVerified }, suggested peer range ${ dependency.suggestedPeerRange }`
			: dependency.status;
		writeLine( `${ dependency.name }: ${ details }.` );
		if ( dependency.reason ) {
			writeLine( `  ${ dependency.reason }` );
		}
	}
}

function getExitCode( report: PackageReport ): 0 | 1 | 2 {
	if (
		report.staleAllowlist?.length ||
		report.dependencies.some( ( entry ) => entry.status === 'unverified' )
	) {
		return 2;
	}
	return report.dependencies.some(
		( entry ) => entry.status === 'incompatible'
	)
		? 1
		: 0;
}
