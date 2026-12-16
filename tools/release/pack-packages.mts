import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import {
	copyFile,
	mkdir,
	mkdtemp,
	readFile,
	readdir,
	rm,
	writeFile,
} from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, resolve, posix } from 'node:path';
import { releaseGitEnvironment } from './version-plan.mts';
const require = createRequire( import.meta.url );
const semver: {
	valid: ( version: string ) => string | null;
} = require( 'semver' );
const {
	resolve: resolveDependency,
}: {
	resolve: (
		name: string,
		spec: string,
		directory: string
	) => { type: string; fetchSpec: string | null };
} = require( 'npm-package-arg' );
const runNpm: (
	args: string[],
	options: {
		cwd: string;
		stdio?: 'pipe' | 'inherit';
		env?: NodeJS.ProcessEnv;
		signal?: AbortSignal;
	}
) => Promise< { stdout: string } > = require( './lib/run-npm.cts' );

type PackageVersion = { name: string; version: string };
export type PackedPackage = PackageVersion & {
	path: string;
	integrity: string;
	manifest: Manifest;
};

type Manifest = PackageVersion & {
	private?: boolean;
	exports?: unknown;
	imports?: unknown;
	gitHead?: string;
	scripts?: Record< string, string >;
	dependencies?: Record< string, string >;
	optionalDependencies?: Record< string, string >;
	peerDependencies?: Record< string, string >;
	peerDependenciesMeta?: Record< string, { optional?: boolean } >;
	bin?: string | Record< string, string >;
};

type Package = { directory: string; contents: Buffer; manifest: Manifest };
type PackResult = {
	name: string;
	version: string;
	filename: string;
	integrity: string;
	files: { path: string; mode: number }[];
};
type License = { name: string; contents: Buffer };

const beforePackHooks = [
	'prepublish',
	'prepare',
	'prepublishOnly',
	'prepack',
];
const interruptSignals = [ 'SIGINT', 'SIGTERM', 'SIGHUP', 'SIGQUIT' ] as const;
const listedChanges = 20;

function listChanges( status: string ) {
	const lines = status.trimEnd().split( '\n' );
	const more = lines.length - listedChanges;
	return [
		...lines.slice( 0, listedChanges ),
		...( more > 0 ? [ `and ${ more } more` ] : [] ),
	].join( '\n' );
}

async function findLicenses( directory: string ): Promise< License[] > {
	const entries = await readdir( directory, { withFileTypes: true } );
	const names = entries
		.filter(
			( entry ) =>
				entry.isFile() &&
				/^(?:licen[cs]e|copying)(?:\..*)?$/i.test( entry.name )
		)
		.map( ( entry ) => entry.name )
		.sort();
	return Promise.all(
		names.map( async ( name ) => ( {
			name,
			contents: await readFile( resolve( directory, name ) ),
		} ) )
	);
}

function prepareManifest(
	{ directory, manifest }: Package,
	byDirectory: ReadonlyMap< string, Package >,
	byName: ReadonlyMap< string, Package >,
	publishCommit: string
): Manifest {
	const prepared = structuredClone( manifest );
	for ( const field of [
		'dependencies',
		'optionalDependencies',
		'peerDependencies',
	] as const ) {
		for ( const [ name, specifier ] of Object.entries(
			prepared[ field ] ?? {}
		) ) {
			const { type, fetchSpec } = resolveDependency(
				name,
				specifier,
				directory
			);
			if ( type !== 'directory' && type !== 'file' ) {
				// A runtime dependency on a workspace package must name the prepared version.
				if ( field !== 'peerDependencies' && byName.has( name ) ) {
					throw new Error(
						`${ manifest.name } ${ field }: ${ name } (${ specifier }) must be a directory link to the workspace package.`
					);
				}
				continue;
			}
			const target =
				type === 'directory' && fetchSpec
					? byDirectory.get( fetchSpec )?.manifest
					: undefined;
			if (
				! target ||
				target.name !== name ||
				target.private ||
				! semver.valid( target.version )
			) {
				throw new Error(
					`${ manifest.name } ${ field }: ${ name } (${ specifier }) must point to a public package in the prepared checkout.`
				);
			}
			prepared[ field ]![ name ] = `^${ target.version }`;
		}
	}
	prepared.gitHead = publishCommit;
	return prepared;
}

async function runHooks(
	pkg: Package,
	hooks: readonly string[],
	options: { env: NodeJS.ProcessEnv; signal: AbortSignal }
) {
	for ( const hook of hooks ) {
		if ( pkg.manifest.scripts?.[ hook ] ) {
			const hasAdjacentScripts =
				pkg.manifest.scripts[ `pre${ hook }` ] ||
				pkg.manifest.scripts[ `post${ hook }` ];
			await runNpm(
				[
					'run',
					...( hasAdjacentScripts ? [ '--ignore-scripts' ] : [] ),
					hook,
				],
				{ cwd: pkg.directory, stdio: 'inherit', ...options }
			);
		}
	}
}

async function validateArchive(
	{ name, version }: PackageVersion,
	manifest: Manifest,
	licenses: License[],
	archive: PackResult,
	directory: string
): Promise< PackedPackage > {
	if (
		archive.name !== name ||
		archive.version !== version ||
		basename( archive.filename ) !== archive.filename ||
		! archive.filename.endsWith( '.tgz' )
	) {
		throw new Error(
			`npm pack returned an unexpected archive for ${ name }@${ version }.`
		);
	}
	const path = resolve( directory, archive.filename );
	const integrity =
		'sha512-' +
		createHash( 'sha512' )
			.update( await readFile( path ) )
			.digest( 'base64' );
	if ( integrity !== archive.integrity ) {
		throw new Error(
			`The archive for ${ name }@${ version } changed after npm packed it.`
		);
	}

	const files = new Map(
		archive.files.map( ( file ) => [ file.path, file.mode ] )
	);
	if (
		files.size !== archive.files.length ||
		! files.has( 'package.json' ) ||
		archive.files.some(
			( { path: file } ) =>
				posix.isAbsolute( file ) ||
				posix.normalize( file ) !== file ||
				file.split( '/' ).includes( '..' ) ||
				file.includes( '\\' )
		)
	) {
		throw new Error(
			`The archive for ${ name }@${ version } has an invalid file list.`
		);
	}

	const readEntry = ( file: string ) =>
		execFileSync( 'tar', [ '-xOf', path, `package/${ file }` ] );
	const packedManifest = JSON.parse( readEntry( 'package.json' ).toString() );
	// Key order is part of the manifest: Node matches `exports` and `imports`
	// conditions and TypeScript matches `typesVersions` ranges in key order.
	if ( JSON.stringify( packedManifest ) !== JSON.stringify( manifest ) ) {
		throw new Error(
			`The archive for ${ name }@${ version } has an unexpected package.json.`
		);
	}
	for ( const license of licenses ) {
		if (
			! files.has( license.name ) ||
			! readEntry( license.name ).equals( license.contents )
		) {
			throw new Error(
				`The archive for ${ name }@${ version } has a missing or changed ${ license.name }.`
			);
		}
	}
	const bins =
		typeof manifest.bin === 'string'
			? [ manifest.bin ]
			: Object.values( manifest.bin ?? {} );
	for ( const bin of bins ) {
		const mode = files.get( posix.normalize( bin ) );
		if (
			mode === undefined ||
			! /[1357]/.test( mode.toString( 8 ).slice( -3 ) )
		) {
			throw new Error(
				`The archive for ${ name }@${ version } needs an executable ${ bin }.`
			);
		}
	}
	return { name, version, path, integrity, manifest };
}

/**
 * Build and validate the archives for the prepared versions still missing from npm.
 *
 * @param checkout        Clean, installed publishing checkout.
 * @param publishCommit   Prepared commit at HEAD.
 * @param pending         Package versions to pack.
 * @param outputDirectory Directory for the validated archives.
 * @param options         Packing options.
 * @param options.signal  Aborts packing. Without it, SIGINT, SIGTERM, SIGHUP and SIGQUIT abort packing.
 * @return Archives in the order requested, with integrity over the packed bytes.
 */
export async function packPackages(
	checkout: string,
	publishCommit: string,
	pending: readonly PackageVersion[],
	outputDirectory: string,
	{ signal }: { signal?: AbortSignal } = {}
): Promise< PackedPackage[] > {
	if ( ! pending.length ) {
		return [];
	}

	const git = ( ...args: string[] ) =>
		execFileSync( 'git', [ '--no-optional-locks', ...args ], {
			cwd: checkout,
			encoding: 'utf8',
			maxBuffer: 16 * 1024 * 1024,
			env: releaseGitEnvironment(),
		} );
	checkout = git( 'rev-parse', '--show-toplevel' ).trimEnd();
	if ( git( 'rev-parse', 'HEAD' ).trim() !== publishCommit ) {
		throw new Error(
			`Check out the prepared commit ${ publishCommit } before packing.`
		);
	}
	const status = git( 'status', '--porcelain' );
	if ( status ) {
		throw new Error(
			'Use a clean publishing checkout when packing a release. Uncommitted changes:\n' +
				listChanges( status )
		);
	}

	const byDirectory = new Map< string, Package >();
	const byName = new Map< string, Package >();
	const files = git(
		'ls-files',
		'-z',
		'--',
		':(glob)packages/*/package.json'
	)
		.split( '\0' )
		.filter( ( file ) =>
			/^packages\/[^/.][^/]*\/package\.json$/.test( file )
		);
	const readPackage = async ( file: string ): Promise< Package > => {
		const path = resolve( checkout, file );
		const contents = await readFile( path );
		return {
			contents,
			directory: dirname( path ),
			manifest: JSON.parse( contents.toString() ),
		};
	};
	for ( const file of files ) {
		const pkg = await readPackage( file );
		if ( ! pkg.manifest.name || byName.has( pkg.manifest.name ) ) {
			throw new Error( `Expected a unique package name in ${ file }.` );
		}
		byDirectory.set( pkg.directory, pkg );
		byName.set( pkg.manifest.name, pkg );
	}

	const seen = new Set< string >();
	const root = await readPackage( 'package.json' );
	const [ rootLicense ] = await findLicenses( checkout );
	const targets = await Promise.all(
		pending.map( async ( { name, version } ) => {
			const pkg = byName.get( name );
			if (
				seen.has( name ) ||
				! pkg ||
				pkg.manifest.private ||
				pkg.manifest.version !== version ||
				! semver.valid( version )
			) {
				throw new Error(
					`Expected a unique public package ${ name }@${ version } in the prepared checkout.`
				);
			}
			seen.add( name );
			const manifest = prepareManifest(
				pkg,
				byDirectory,
				byName,
				publishCommit
			);
			const ownLicenses = await findLicenses( pkg.directory );
			if ( ! ownLicenses.length && ! rootLicense ) {
				throw new Error(
					`Add a license to ${ name } or the publishing checkout before packing.`
				);
			}
			return { pkg, manifest, ownLicenses };
		} )
	);

	const env = Object.fromEntries(
		Object.entries( process.env ).filter(
			( [ key ] ) =>
				! /^npm_config_(?:workspace|workspaces|include_workspace_root|local_prefix)$/i.test(
					key
				)
		)
	);
	await mkdir( outputDirectory, { recursive: true } );
	const staging = await mkdtemp( resolve( outputDirectory, 'pack-' ) );
	const restoreManifests: Package[] = [];
	const temporaryLicenses: string[] = [];
	const archives: PackResult[] = [];
	const controller = new AbortController();
	const options = { env, signal: controller.signal };
	const abort = () =>
		controller.abort(
			signal?.reason instanceof Error
				? signal.reason
				: new Error( 'Packing was aborted.', { cause: signal?.reason } )
		);
	const interrupt = ( name: NodeJS.Signals ) =>
		controller.abort(
			new Error( `Packing was interrupted by ${ name }.`, {
				cause: name,
			} )
		);
	if ( signal ) {
		signal.addEventListener( 'abort', abort );
		if ( signal.aborted ) {
			abort();
		}
	} else {
		for ( const name of interruptSignals ) {
			process.on( name, interrupt );
		}
	}
	try {
		try {
			for ( const { pkg, manifest, ownLicenses } of targets ) {
				controller.signal.throwIfAborted();
				restoreManifests.push( pkg );
				const formatted = pkg.contents.toString();
				const indent = /^([ \t]+)"/m.exec( formatted )?.[ 1 ] ?? '\t';
				await writeFile(
					resolve( pkg.directory, 'package.json' ),
					JSON.stringify( manifest, null, indent ) + '\n'
				);
				if ( ! ownLicenses.length && rootLicense ) {
					const path = resolve( pkg.directory, rootLicense.name );
					await copyFile(
						resolve( checkout, rootLicense.name ),
						path,
						constants.COPYFILE_EXCL
					);
					temporaryLicenses.push( path );
				}
			}

			await runHooks( root, beforePackHooks, options );
			for ( const { pkg } of targets ) {
				await runHooks( pkg, beforePackHooks, options );
				const { stdout } = await runNpm(
					[
						'pack',
						'--json',
						'--ignore-scripts',
						'--workspaces=false',
						'--no-dry-run',
						'--pack-destination',
						staging,
					],
					{ cwd: pkg.directory, ...options }
				);
				const result = JSON.parse( stdout ) as
					PackResult[] | Record< string, PackResult >;
				const [ archive, extra ] = Object.values( result );
				if ( ! archive || extra ) {
					throw new Error(
						`npm pack must produce one archive for ${ pkg.manifest.name }.`
					);
				}
				archives.push( archive );
				await runHooks( pkg, [ 'postpack' ], options );
			}
			for ( const path of temporaryLicenses ) {
				await rm( path, { force: true } );
			}
			await runHooks( root, [ 'postpack' ], options );
		} finally {
			await Promise.all( [
				...temporaryLicenses.map( ( path ) =>
					rm( path, { force: true } )
				),
				...restoreManifests.map( ( pkg ) =>
					writeFile(
						resolve( pkg.directory, 'package.json' ),
						pkg.contents
					)
				),
			] );
		}

		if ( git( 'rev-parse', 'HEAD' ).trim() !== publishCommit ) {
			throw new Error(
				'The publishing checkout changed commits during packing.'
			);
		}
		const changes = git( 'status', '--porcelain' );
		if ( changes ) {
			throw new Error(
				'A release hook changed the publishing checkout:\n' +
					listChanges( changes )
			);
		}
		const packed = await Promise.all(
			targets.map( ( { pkg, manifest, ownLicenses }, index ) =>
				validateArchive(
					pkg.manifest,
					manifest,
					ownLicenses.length ? ownLicenses : [ rootLicense! ],
					archives[ index ],
					staging
				)
			)
		);
		controller.signal.throwIfAborted();
		return packed;
	} catch ( error ) {
		await rm( staging, { recursive: true, force: true } );
		throw error;
	} finally {
		signal?.removeEventListener( 'abort', abort );
		for ( const name of interruptSignals ) {
			process.off( name, interrupt );
		}
	}
}
