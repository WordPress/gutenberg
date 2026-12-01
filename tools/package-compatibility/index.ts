import { error as writeError, log as writeLine } from 'node:console';
import { parseArgs } from 'node:util';
import semver from 'semver';
import { isWordPressPackageName } from './lib/analysis/module-resolution.ts';

const usage = `Usage: npm run package-compatibility -- --package <@wordpress/name@version> [--report <file>]
       npm run package-compatibility -- --all-bundled [--report-dir <directory>]

Optional: --cache <directory>`;

function parsePackage( input: string ) {
	const separator = input.lastIndexOf( '@' );
	const name = input.slice( 0, separator );
	const version = semver.valid( input.slice( separator + 1 ) );
	if ( separator < 1 || ! isWordPressPackageName( name ) || ! version ) {
		throw new Error(
			'Pass an @wordpress/ package name and an exact version with --package, such as @wordpress/dataviews@22.1.0.'
		);
	}
	return { name, version };
}

async function main() {
	const { values } = parseArgs( {
		options: {
			package: { type: 'string' },
			'all-bundled': { type: 'boolean', default: false },
			cache: { type: 'string' },
			report: { type: 'string' },
			'report-dir': { type: 'string' },
			help: { type: 'boolean', short: 'h' },
		},
	} );
	if ( values.help ) {
		writeLine( usage );
		return;
	}
	if ( values[ 'all-bundled' ] ) {
		if ( values.package !== undefined || values.report !== undefined ) {
			throw new Error( usage );
		}
		const { runBundledChecks } =
			await import( './lib/bundled-packages.ts' );
		process.exitCode = await runBundledChecks( {
			cache: values.cache,
			reportDirectory: values[ 'report-dir' ],
		} );
		return;
	}
	if (
		values.package === undefined ||
		values[ 'report-dir' ] !== undefined
	) {
		throw new Error( usage );
	}
	const { runPeerCheck } = await import( './lib/cli.ts' );
	process.exitCode = await runPeerCheck( {
		target: parsePackage( values.package ),
		cache: values.cache,
		reportPath: values.report,
	} );
}

try {
	await main();
} catch ( error ) {
	writeError( error instanceof Error ? error.message : String( error ) );
	process.exitCode = 2;
}
