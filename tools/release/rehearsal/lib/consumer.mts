/**
 * Installs released packages into empty projects and loads their entry points.
 */
import fs from 'node:fs';
import path from 'node:path';
import { run } from './exec.mts';

export const CONSUMER_PACKAGES = [
	'@wordpress/escape-html',
	'@wordpress/hooks',
	'@wordpress/i18n',
	'@wordpress/element',
];

const PROBE = `
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const name = process.argv[ 1 ];
const root = path.join( process.cwd(), 'node_modules', name );
const manifest = JSON.parse( fs.readFileSync( path.join( root, 'package.json' ), 'utf8' ) );
const result = { version: manifest.version, gitHead: manifest.gitHead ?? null };
try {
	result.requireKeys = Object.keys( require( name ) ).length;
} catch ( error ) {
	result.requireError = error.message.split( '\\n' )[ 0 ];
}
import( name ).then(
	( namespace ) => { result.importKeys = Object.keys( namespace ).length; },
	( error ) => { result.importError = error.message.split( '\\n' )[ 0 ]; }
).then( () => {
	const types = manifest.types ?? manifest.typings;
	result.types = types ?? null;
	result.typesExist = types ? fs.existsSync( path.join( root, types ) ) : null;
	const dependencies = manifest.dependencies ?? {};
	result.localLinks = Object.entries( dependencies )
		.filter( ( [ , spec ] ) => /^(file|link|workspace):/.test( spec ) )
		.map( ( [ dependency, spec ] ) => dependency + '@' + spec );
	process.stdout.write( JSON.stringify( result ) );
} );
`;

/**
 * Installs one released version into an empty project and probes it.
 *
 * @param {Object} options          Options.
 * @param {string} options.dir      Consumer directory.
 * @param {string} options.name     Package name.
 * @param {string} options.version  Version.
 * @param {string} options.nodePath Node.js binary.
 * @param {Object} options.env      Environment.
 * @param {string} options.logFile  Log file.
 *
 * @return {Promise<Object>} Result with `pass`.
 */
export async function checkConsumer( {
	dir,
	name,
	version,
	nodePath,
	env,
	logFile,
} ) {
	fs.mkdirSync( dir, { recursive: true } );
	fs.writeFileSync(
		path.join( dir, 'package.json' ),
		JSON.stringify( { name: 'rehearsal-consumer', private: true } )
	);
	const install = await run(
		'npm',
		[ 'install', '--no-audit', '--no-fund', `${ name }@${ version }` ],
		{ cwd: dir, env, logFile, check: false }
	);
	if ( install.code !== 0 ) {
		return {
			name,
			version,
			pass: false,
			error: `npm install exited with ${ install.code }`,
		};
	}
	const probe = await run( nodePath, [ '-e', PROBE, name ], {
		cwd: dir,
		env,
		logFile,
		check: false,
	} );
	let result;
	try {
		result = JSON.parse( probe.stdout );
	} catch {
		return {
			name,
			version,
			pass: false,
			error: probe.stderr.trim().split( '\n' ).pop(),
		};
	}
	const pass =
		result.version === version &&
		( result.requireKeys > 0 || result.importKeys > 0 ) &&
		result.typesExist !== false &&
		result.localLinks.length === 0;
	return { name, version, pass, ...result };
}
