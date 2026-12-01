import { error as writeError, log as writeLine } from 'node:console';
import { parseArgs } from 'node:util';
import semver from 'semver';
import { isWordPressPackageName } from './lib/analysis/module-resolution.ts';

const usage = `Usage: npm run package-compatibility -- --package <@wordpress/name@version>

Optional: --report <report.json>, --cache <directory>`;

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
			cache: { type: 'string' },
			report: { type: 'string' },
			help: { type: 'boolean', short: 'h' },
		},
	} );
	if ( values.help ) {
		writeLine( usage );
		return;
	}
	if ( values.package === undefined ) {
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
