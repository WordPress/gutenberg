const {
	chmod,
	chown,
	mkdtemp,
	readFile,
	realpath,
	rename,
	rm,
	stat,
	writeFile,
} = require( 'node:fs/promises' );
const { dirname, join } = require( 'node:path' );
const { command } = require( 'execa' );
const npmPackageArg = require( 'npm-package-arg' );
const { info, error } = require( './log' );

const dependencyFields = [
	'dependencies',
	'devDependencies',
	'optionalDependencies',
	'peerDependencies',
];

async function writePackageJSON( rootDirectory, manifest ) {
	for ( const field of dependencyFields ) {
		if ( ! Object.hasOwn( manifest, field ) ) {
			continue;
		}

		const names = Object.keys( manifest[ field ] ).sort();
		if ( names.length ) {
			manifest[ field ] = Object.fromEntries(
				names.map( ( name ) => [ name, manifest[ field ][ name ] ] )
			);
		} else {
			delete manifest[ field ];
		}
	}

	const manifestPath = join( rootDirectory, 'package.json' );
	const destination = await realpath( manifestPath ).catch(
		() => manifestPath
	);
	const [ existing, metadata ] = await Promise.all( [
		readFile( destination, 'utf8' ).catch( () => null ),
		stat( destination ).catch( () => null ),
	] );
	const indent = existing
		? ( existing.match( /^([\t ]+)"[^\n]*":/m )?.[ 1 ] ?? '' )
		: '\t';

	const temporaryDirectory = await mkdtemp(
		join( dirname( destination ), '.package-json-' )
	);
	const temporaryFile = join( temporaryDirectory, 'package.json' );
	try {
		await writeFile(
			temporaryFile,
			JSON.stringify( manifest, null, indent ) + '\n',
			{ flush: true }
		);
		if ( metadata ) {
			if ( process.getuid ) {
				await chown( temporaryFile, metadata.uid, metadata.gid );
			}
			await chmod( temporaryFile, metadata.mode );
		}
		await rename( temporaryFile, destination );
	} finally {
		await rm( temporaryDirectory, { recursive: true, force: true } );
	}
}

module.exports = async ( {
	author,
	description,
	license,
	pluginURI,
	slug,
	version,
	wpEnv,
	wpScripts,
	typescript,
	npmDependencies,
	npmDevDependencies,
	customScripts,
	isDynamicVariant,
	customPackageJSON,
	rootDirectory,
} ) => {
	info( '' );
	info( 'Creating a "package.json" file.' );

	/**
	 * Helper to determine if we can install this package.
	 *
	 * @param {string} packageArg The package to install.
	 */
	function checkDependency( packageArg ) {
		const { type } = npmPackageArg( packageArg );
		if (
			! [ 'git', 'tag', 'version', 'range', 'remote', 'alias' ].includes(
				type
			)
		) {
			throw new Error(
				`Provided package type "${ type }" is not supported.`
			);
		}
	}
	const dependencies = {};
	const devDependencies = {};

	if ( npmDependencies && npmDependencies.length ) {
		for ( const packageArg of npmDependencies ) {
			try {
				checkDependency( packageArg );
				const parsed = npmPackageArg( packageArg );
				dependencies[ parsed.name ] =
					parsed.saveSpec || parsed.rawSpec || 'latest';
			} catch ( { message } ) {
				info( '' );
				info( `Skipping "${ packageArg }" npm dependency. Reason:` );
				error( message );
			}
		}
	}

	if ( npmDevDependencies && npmDevDependencies.length ) {
		for ( const packageArg of npmDevDependencies ) {
			try {
				checkDependency( packageArg );
				const parsed = npmPackageArg( packageArg );
				devDependencies[ parsed.name ] =
					parsed.saveSpec || parsed.rawSpec || 'latest';
			} catch ( { message } ) {
				info( '' );
				info(
					`Skipping "${ packageArg }" npm dev dependency. Reason:`
				);
				error( message );
			}
		}
	}

	await writePackageJSON(
		rootDirectory,
		Object.fromEntries(
			Object.entries( {
				name: slug,
				version,
				description,
				author,
				license,
				homepage: pluginURI,
				main: wpScripts && 'build/index.js',
				scripts: {
					...( wpScripts && {
						build:
							( isDynamicVariant
								? 'wp-scripts build --webpack-copy-php'
								: 'wp-scripts build' ) + ' --blocks-manifest',
						format: 'wp-scripts format',
						'lint:css': 'wp-scripts lint-style',
						'lint:js': 'wp-scripts lint-js',
						'packages-update': 'wp-scripts packages-update',
						'plugin-zip': 'wp-scripts plugin-zip',
						start:
							( isDynamicVariant
								? 'wp-scripts start --webpack-copy-php'
								: 'wp-scripts start' ) + ' --blocks-manifest',
					} ),
					...( typescript && { typecheck: 'tsc' } ),
					...( wpEnv && { env: 'wp-env' } ),
					...customScripts,
				},
				dependencies:
					Object.keys( dependencies ).length > 0
						? dependencies
						: undefined,
				devDependencies:
					Object.keys( devDependencies ).length > 0
						? devDependencies
						: undefined,
				...customPackageJSON,
			} ).filter( ( [ , value ] ) => !! value )
		)
	);

	if ( wpScripts ) {
		if (
			Object.keys( dependencies ).length > 0 ||
			Object.keys( devDependencies ).length > 0
		) {
			info( '' );
			info(
				'Installing npm dependencies. It might take a couple of minutes...'
			);

			try {
				await command( 'npm install', {
					cwd: rootDirectory,
				} );

				info( '' );
				info(
					'Successfully installed dependencies and ran lifecycle scripts.'
				);
			} catch ( { message } ) {
				info( '' );
				info( 'Warning: Failed to install dependencies:' );
				error( message );
			}
		}
	}
};
