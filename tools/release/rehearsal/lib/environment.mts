/**
 * Toolchain installation and the isolated environment for child processes.
 *
 * Nothing here reads or writes the host's npm, Git or Node.js configuration:
 * children get a fresh HOME, a test-only npm user config and Node.js and npm
 * installed under the harness root.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { run } from './exec.mts';
import { compare } from './semver.mts';

const NODE_DIST = 'https://nodejs.org/dist';

/**
 * Finds an executable on the host PATH.
 *
 * @param {string} name Executable name.
 *
 * @return {string} Absolute path.
 */
export function findExecutable( name ) {
	for ( const dir of ( process.env.PATH ?? '' ).split( path.delimiter ) ) {
		const candidate = path.join( dir, name );
		try {
			fs.accessSync( candidate, fs.constants.X_OK );
			return fs.realpathSync( candidate );
		} catch {}
	}
	throw new Error( `${ name } is not on PATH.` );
}

/**
 * Builds the environment for every child process.
 *
 * @param {Object}   options            Options.
 * @param {string}   options.root       Harness run root.
 * @param {string[]} options.binDirs    Directories placed first on PATH.
 * @param {string}   options.userconfig npm user config, as setup-node writes it.
 * @param {string}   options.token      Test auth token.
 * @param {Object}   [options.extra]    Additional variables.
 *
 * @return {Object} Environment.
 */
export function isolatedEnv( {
	root,
	binDirs,
	userconfig,
	token,
	extra = {},
} ) {
	const home = path.join( root, 'home' );
	const tmp = path.join( root, 'tmp' );
	fs.mkdirSync( home, { recursive: true } );
	fs.mkdirSync( tmp, { recursive: true } );
	const gitDir = path.dirname( findExecutable( 'git' ) );
	return {
		PATH: [
			...binDirs,
			gitDir,
			'/usr/bin',
			'/bin',
			'/usr/sbin',
			'/sbin',
		].join( path.delimiter ),
		HOME: home,
		TMPDIR: tmp,
		TZ: 'UTC',
		LANG: 'C',
		CI: 'true',
		GIT_CONFIG_NOSYSTEM: '1',
		GIT_TERMINAL_PROMPT: '0',
		NPM_CONFIG_USERCONFIG: userconfig,
		NODE_AUTH_TOKEN: token,
		...extra,
	};
}

/**
 * Writes the npm user config that actions/setup-node writes for a registry.
 *
 * @param {string} file        Config path.
 * @param {string} registryUrl Registry URL with a trailing slash.
 */
export function writeSetupNodeUserconfig( file, registryUrl ) {
	const { host } = new URL( registryUrl );
	fs.mkdirSync( path.dirname( file ), { recursive: true } );
	fs.writeFileSync(
		file,
		[
			`//${ host }/:_authToken=\${NODE_AUTH_TOKEN}`,
			`registry=${ registryUrl }`,
			'update-notifier=false',
			'',
		].join( '\n' )
	);
}

/**
 * Writes the Git global config for the isolated HOME.
 *
 * @param {string} home HOME directory.
 */
export function writeGitConfig( home ) {
	fs.writeFileSync(
		path.join( home, '.gitconfig' ),
		[
			'[advice]',
			'\tdetachedHead = false',
			'[init]',
			'\tdefaultBranch = trunk',
			'[gc]',
			'\tauto = 0',
			'',
		].join( '\n' )
	);
}

/**
 * Downloads the newest Node.js release in an `.nvmrc` series that existed at
 * the fixed time, as actions/setup-node does with `check-latest`.
 *
 * @param {Object} options           Options.
 * @param {string} options.series    `.nvmrc` value, such as `24.20`.
 * @param {string} options.fixedTime ISO time.
 * @param {string} options.cacheDir  Toolchain cache directory.
 * @param {Object} options.env       Environment for tar.
 *
 * @return {Promise<{version: string, binDir: string, archive: string, sha256: string}>} Installed Node.js.
 */
export async function installNode( { series, fixedTime, cacheDir, env } ) {
	const index = await ( await fetch( `${ NODE_DIST }/index.json` ) ).json();
	const prefix = `v${ series.trim().replace( /^v/, '' ) }`;
	const fixedDate = fixedTime.slice( 0, 10 );
	const release = index
		.filter(
			( { version, date } ) =>
				( version === prefix ||
					version.startsWith( `${ prefix }.` ) ) &&
				date <= fixedDate
		)
		.sort( ( a, b ) => compare( a.version, b.version ) )
		.at( -1 );
	if ( ! release ) {
		throw new Error( `No Node.js release matches ${ series }.` );
	}
	const platform = { darwin: 'darwin', linux: 'linux' }[ process.platform ];
	const arch = { arm64: 'arm64', x64: 'x64' }[ process.arch ];
	if ( ! platform || ! arch ) {
		throw new Error(
			`Unsupported platform ${ process.platform }-${ process.arch }.`
		);
	}
	const name = `node-${ release.version }-${ platform }-${ arch }`;
	const archive = `${ name }.tar.gz`;
	const installDir = path.join( cacheDir, name );
	const binDir = path.join( installDir, 'bin' );
	const shasums = await (
		await fetch( `${ NODE_DIST }/${ release.version }/SHASUMS256.txt` )
	).text();
	const expected = shasums
		.split( '\n' )
		.map( ( line ) => line.trim().split( /\s+/ ) )
		.find( ( [ , file ] ) => file === archive )?.[ 0 ];
	if ( ! expected ) {
		throw new Error( `SHASUMS256.txt has no entry for ${ archive }.` );
	}
	if ( ! fs.existsSync( path.join( binDir, 'node' ) ) ) {
		fs.mkdirSync( cacheDir, { recursive: true } );
		const data = Buffer.from(
			await (
				await fetch(
					`${ NODE_DIST }/${ release.version }/${ archive }`
				)
			).arrayBuffer()
		);
		const actual = crypto
			.createHash( 'sha256' )
			.update( data )
			.digest( 'hex' );
		if ( actual !== expected ) {
			throw new Error(
				`${ archive } has SHA-256 ${ actual }, expected ${ expected }.`
			);
		}
		const archivePath = path.join( cacheDir, archive );
		fs.writeFileSync( archivePath, data );
		await run( 'tar', [ '-xzf', archivePath, '-C', cacheDir ], {
			cwd: cacheDir,
			env,
		} );
		fs.rmSync( archivePath );
	}
	return { version: release.version, binDir, archive, sha256: expected };
}

/**
 * Installs npm into a prefix the way `.github/setup-npm` does: it reads
 * `devEngines.packageManager.version` and replaces `>=` with `^`.
 *
 * @param {Object} options             Options.
 * @param {string} options.packageJson Path to the CLI checkout's package.json.
 * @param {string} options.nodeBinDir  Node.js bin directory.
 * @param {string} options.prefix      Install prefix.
 * @param {string} options.cwd         Empty working directory.
 * @param {Object} options.env         Environment.
 * @param {string} options.logFile     Log file.
 * @param {Array}  options.transcript  Command transcript.
 *
 * @return {Promise<{spec: string, version: string, binDir: string}>} Installed npm.
 */
export async function installNpm( {
	packageJson,
	nodeBinDir,
	prefix,
	cwd,
	env,
	logFile,
	transcript,
} ) {
	const { devEngines } = JSON.parse( fs.readFileSync( packageJson, 'utf8' ) );
	const required = devEngines?.packageManager?.version;
	if ( ! required ) {
		return {
			spec: 'bundled',
			version: (
				await run( path.join( nodeBinDir, 'npm' ), [ '--version' ], {
					cwd,
					env,
				} )
			).stdout.trim(),
			binDir: nodeBinDir,
		};
	}
	const spec = `npm@${ required.replace( />=/, '^' ) }`;
	const binDir = path.join( prefix, 'bin' );
	fs.mkdirSync( cwd, { recursive: true } );
	await run(
		path.join( nodeBinDir, 'npm' ),
		[ 'install', '--global', '--prefix', prefix, spec ],
		{ cwd, env, logFile, transcript }
	);
	const version = (
		await run( path.join( binDir, 'npm' ), [ '--version' ], {
			cwd,
			env: {
				...env,
				PATH: `${ binDir }${ path.delimiter }${ env.PATH }`,
			},
		} )
	).stdout.trim();
	return { spec, version, binDir };
}
