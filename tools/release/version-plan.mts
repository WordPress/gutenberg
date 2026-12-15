import { execFileSync } from 'node:child_process';
import {
	closeSync,
	existsSync,
	openSync,
	readFileSync,
	unlinkSync,
	writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
const require = createRequire( import.meta.url );
const semver: {
	inc: ( version: string, bump: Bump, preid: string ) => string | null;
	prerelease: ( version: string ) => ( string | number )[] | null;
	satisfies: ( version: string, range: string ) => boolean;
	valid: ( version: string ) => string | null;
} = require( 'semver' );
const runNpm: (
	args: string[],
	options: { cwd: string; env: NodeJS.ProcessEnv; signal?: AbortSignal }
) => Promise< unknown > = require( './lib/run-npm.cts' );

const bumps = [
	'major',
	'minor',
	'patch',
	'premajor',
	'preminor',
	'prepatch',
	'prerelease',
] as const;

type Bump = ( typeof bumps )[ number ];
type Git = ( ...args: string[] ) => string;

type Manifest = {
	name: string;
	version?: string;
	private?: boolean;
	dependencies?: Record< string, string >;
	devDependencies?: Record< string, string >;
	optionalDependencies?: Record< string, string >;
	peerDependencies?: Record< string, string >;
};

type Package = { manifest: Manifest; directory: string };

const dependencyFields = [
	'dependencies',
	'optionalDependencies',
	'devDependencies',
	'peerDependencies',
] as const;

type VersionPlan = {
	commit: string;
	baselineTag: string | null;
	baselineCommit: string | null;
	packages: {
		name: string;
		currentVersion: string;
		version: string;
		tag: string;
	}[];
};

/**
 * Create the environment for local release preparation commands.
 *
 * @return Environment that uses the checkout selected by the caller.
 */
export function releaseGitEnvironment(): NodeJS.ProcessEnv {
	return {
		...Object.fromEntries(
			Object.entries( process.env ).filter(
				( [ key ] ) =>
					! key.toUpperCase().startsWith( 'GIT_' ) ||
					/^GIT_(?:AUTHOR|COMMITTER)_(?:NAME|EMAIL)$/.test( key )
			)
		),
		GIT_NO_LAZY_FETCH: '1',
		GIT_ALLOW_PROTOCOL: 'file',
		GIT_CONFIG_COUNT: '2',
		GIT_CONFIG_KEY_0: 'core.hooksPath',
		GIT_CONFIG_VALUE_0: process.platform === 'win32' ? 'NUL' : '/dev/null',
		GIT_CONFIG_KEY_1: 'core.fsmonitor',
		GIT_CONFIG_VALUE_1: 'false',
	};
}

function repositoryGit( repository: string ): Git {
	return ( ...args ) =>
		execFileSync( 'git', [ '--no-optional-locks', ...args ], {
			cwd: repository,
			encoding: 'utf8',
			env: releaseGitEnvironment(),
			maxBuffer: 16 * 1024 * 1024,
		} );
}

function checkoutRoot( directory: string ) {
	return repositoryGit( directory )( 'rev-parse', '--show-toplevel' ).replace(
		/\r?\n$/,
		''
	);
}

function describeCommit( git: Git, commit: string ) {
	const description = git(
		'describe',
		'--always',
		'--long',
		'--first-parent',
		commit
	).trim();
	const [ , baselineTag = null, distance ] =
		/^(.*)-(\d+)-g[0-9a-f]+$/.exec( description ) ?? [];
	const baselineCommit = baselineTag
		? git( 'rev-parse', `refs/tags/${ baselineTag }^{commit}` ).trim()
		: null;
	return { baselineTag, baselineCommit, distance };
}

/**
 * Check that the checkout still has the input commit and release baseline.
 *
 * @param git         Runs Git in the publishing checkout.
 * @param inputCommit Commit used to select packages.
 * @param plan        Baseline used to select packages.
 */
export function checkVersionPlan(
	git: Git,
	inputCommit: string,
	plan: Pick< VersionPlan, 'baselineTag' | 'baselineCommit' >
) {
	const commit = git( 'rev-parse', 'HEAD' ).trim();
	const { baselineTag, baselineCommit } = describeCommit( git, commit );
	if (
		inputCommit !== commit ||
		plan.baselineTag !== baselineTag ||
		plan.baselineCommit !== baselineCommit
	) {
		throw new Error( 'The version plan is stale. Calculate a new plan.' );
	}
}

function readPackages( git: Git, commit: string ) {
	const manifests = git(
		'ls-tree',
		'-r',
		'--name-only',
		'-z',
		commit,
		'--',
		'packages'
	)
		.split( '\0' )
		.filter( ( file ) =>
			/^packages\/[^/.][^/]*\/package\.json$/.test( file )
		);
	const packages = new Map< string, Package >();
	for ( const file of manifests ) {
		const manifest = JSON.parse(
			git( 'show', `${ commit }:${ file }` )
		) as Manifest;
		const directory = file.slice( 0, -'/package.json'.length );
		if ( ! manifest.name || packages.has( manifest.name ) ) {
			throw new Error( `Expected a unique package name in ${ file }.` );
		}
		packages.set( manifest.name, { manifest, directory } );
	}
	return packages;
}

/**
 * Load the publishing branch's path exclusions as Git glob pathspecs.
 *
 * @param patterns The branch's ignoreChanges patterns.
 * @return Git pathspecs that exclude matching paths.
 */
function excludeChanges( patterns: string[] ): string[] {
	return patterns.flatMap( ( pattern ) => {
		const alternatives = /^(.*?)\{([^{}]+)\}(.*)$/.exec( pattern );
		if ( alternatives ) {
			const [ , prefix, choices, suffix ] = alternatives;
			return excludeChanges(
				choices
					.split( ',' )
					.map( ( choice ) => prefix + choice + suffix )
			);
		}
		const glob = pattern.includes( '/' ) ? pattern : `**/${ pattern }`;
		return [ `:(glob,exclude)${ glob }` ];
	} );
}

/**
 * Find package diffs that include a path outside the branch's exclusions.
 *
 * @param git            Runs Git in the publishing checkout.
 * @param baseline       The previous release commit.
 * @param commit         The input commit.
 * @param ignorePatterns The branch's path exclusions.
 * @return Directories with changes.
 */
function getChangedDirectories(
	git: Git,
	baseline: string,
	commit: string,
	ignorePatterns: string[]
) {
	const diff = [ 'diff', '--name-only', '--no-ext-diff', '-z' ];
	const range = [ baseline, commit, '--' ];
	const eligiblePaths = new Set(
		git(
			...diff,
			'--no-renames',
			...range,
			'packages',
			...excludeChanges( ignorePatterns )
		)
			.split( '\0' )
			.filter( Boolean )
	);
	const candidates = new Set(
		[ ...eligiblePaths ].map( ( file ) =>
			file.split( '/' ).slice( 0, 2 ).join( '/' )
		)
	);

	// Detect renames within each package before filtering their destinations.
	return new Set(
		[ ...candidates ].filter( ( directory ) =>
			git( ...diff, ...range, `:(literal)${ directory }` )
				.split( '\0' )
				.some( ( file ) => eligiblePaths.has( file ) )
		)
	);
}

function dependencyDirectory( spec: string ) {
	if ( spec.startsWith( './' ) || spec.startsWith( '../' ) ) {
		return spec;
	}
	return /^(?:file:|link:)(.*)$/.exec( spec )?.[ 1 ];
}

/**
 * Check whether a dependency resolves to another release package.
 *
 * @param root   The checkout root.
 * @param source The package declaring the dependency.
 * @param target The dependency with the matching name.
 * @param spec   The dependency specifier.
 * @return Whether the dependency is local.
 */
function isLocalDependency(
	root: string,
	source: Package,
	target: Package,
	spec: string
) {
	if ( spec.startsWith( 'workspace:' ) ) {
		return true;
	}
	const directory = dependencyDirectory( spec );
	if ( directory !== undefined ) {
		return (
			resolve(
				root,
				source.directory,
				decodeURIComponent( directory )
			) === resolve( root, target.directory )
		);
	}
	return (
		!! target.manifest.version &&
		semver.satisfies( target.manifest.version, spec )
	);
}

function dependencySpecs( manifest: Manifest ) {
	return {
		...Object.fromEntries(
			Object.entries( manifest.peerDependencies ?? {} ).filter(
				( [ , spec ] ) => spec.startsWith( 'workspace:' )
			)
		),
		...manifest.optionalDependencies,
		...manifest.devDependencies,
		...manifest.dependencies,
	};
}

/**
 * Predict the independent package versions for a prepared publishing checkout.
 *
 * @param repository               Path to the publishing checkout.
 * @param increment                The SemVer increment supplied to versioning.
 * @param preid                    The prerelease identifier supplied to versioning.
 * @param options                  Package ordering for the release.
 * @param options.orderByDirectory Use Lerna's version commit order.
 * @return The input commit, baseline tag and proposed package versions.
 */
export function planPackageVersions(
	repository: string,
	increment: string,
	preid?: string,
	{ orderByDirectory = false }: { orderByDirectory?: boolean } = {}
): VersionPlan {
	const bump = bumps.find( ( candidate ) => candidate === increment );
	if ( ! bump ) {
		throw new Error(
			`Invalid version increment "${ increment }". Expected one of ${ bumps.join( ', ' ) }.`
		);
	}

	repository = checkoutRoot( repository );
	const git = repositoryGit( repository );
	const commit = git( 'rev-parse', 'HEAD' ).trim();
	const config = JSON.parse( git( 'show', `${ commit }:lerna.json` ) ) as {
		version?: string;
		packages?: string[];
		ignoreChanges?: string[];
	};
	if (
		config.version !== 'independent' ||
		config.packages?.length !== 1 ||
		config.packages[ 0 ] !== 'packages/*'
	) {
		throw new Error(
			'Expected independent versioning for packages/* in lerna.json.'
		);
	}

	const { baselineTag, baselineCommit, distance } = describeCommit(
		git,
		commit
	);
	const plan: VersionPlan = {
		commit,
		baselineTag,
		baselineCommit,
		packages: [],
	};
	if ( distance === '0' ) {
		return plan;
	}

	const packages = readPackages( git, commit );

	const selected = new Set< string >( packages.keys() );
	if ( baselineCommit ) {
		const changedDirectories = getChangedDirectories(
			git,
			baselineCommit,
			commit,
			config.ignoreChanges ?? []
		);
		selected.clear();
		const dependents = new Map< string, string[] >();
		for ( const pkg of packages.values() ) {
			const { name, version } = pkg.manifest;
			const stagedPrerelease =
				version && semver.prerelease( version )?.[ 0 ];
			if (
				changedDirectories.has( pkg.directory ) ||
				( ! bump.startsWith( 'pre' ) && stagedPrerelease )
			) {
				selected.add( name );
			}
			for ( const [ dependency, spec ] of Object.entries(
				dependencySpecs( pkg.manifest )
			) ) {
				const target = packages.get( dependency );
				if (
					target &&
					isLocalDependency( repository, pkg, target, spec )
				) {
					const consumers = dependents.get( dependency ) ?? [];
					consumers.push( name );
					dependents.set( dependency, consumers );
				}
			}
		}

		for ( const name of selected ) {
			for ( const dependent of dependents.get( name ) ?? [] ) {
				selected.add( dependent );
			}
		}
	}

	const names = [ ...selected ];
	if ( orderByDirectory ) {
		names.sort( ( a, b ) =>
			packages
				.get( a )!
				.directory.localeCompare( packages.get( b )!.directory )
		);
	} else {
		names.sort();
	}
	for ( const name of names ) {
		const pkg = packages.get( name )!;
		if ( pkg.manifest.private ) {
			continue;
		}
		const currentVersion = pkg.manifest.version;
		const version =
			currentVersion &&
			semver.inc(
				currentVersion,
				bump,
				preid ||
					String(
						semver.prerelease( currentVersion )?.[ 0 ] || 'alpha'
					)
			);
		if ( ! currentVersion || ! version ) {
			throw new Error(
				`Invalid version for ${ name } in ${ pkg.directory }/package.json.`
			);
		}
		plan.packages.push( {
			name,
			currentVersion,
			version,
			tag: `${ name }@${ version }`,
		} );
	}

	return plan;
}

function updateManifest(
	repository: string,
	packages: Map< string, Package >,
	versions: Map< string, string >,
	pkg: Package,
	version: string,
	indent: string
) {
	const manifest: Manifest = { ...pkg.manifest, version };
	for ( const field of dependencyFields ) {
		const dependencies = manifest[ field ];
		if ( dependencies ) {
			manifest[ field ] = Object.fromEntries(
				Object.keys( dependencies )
					.sort()
					.map( ( name ) => [ name, dependencies[ name ] ] )
			);
		}
	}
	for ( const [ name, spec ] of Object.entries(
		dependencySpecs( pkg.manifest )
	) ) {
		const target = packages.get( name );
		const targetVersion = versions.get( name );
		if (
			! target ||
			! targetVersion ||
			! isLocalDependency( repository, pkg, target, spec )
		) {
			continue;
		}
		if (
			dependencyDirectory( spec ) !== undefined ||
			/^workspace:[*^~]$/.test( spec )
		) {
			continue;
		}
		const prefix = /^workspace:[*~^]?/.exec( spec )?.[ 0 ] ?? '^';
		const field = dependencyFields.find(
			( key ) => manifest[ key ]?.[ name ] !== undefined
		)!;
		manifest[ field ]![ name ] = prefix + targetVersion;
	}
	return {
		manifest,
		contents: JSON.stringify( manifest, null, indent ) + '\n',
	};
}

function updatePackageLock( contents: string, manifest: Manifest ) {
	const lock = JSON.parse( contents ) as {
		version?: string;
		packages?: Record<
			string,
			{
				version?: string;
				dependencies?: Record< string, string | undefined >;
				devDependencies?: Record< string, string | undefined >;
			}
		>;
	};
	lock.version = manifest.version;
	const root = lock.packages?.[ '' ];
	if ( root ) {
		root.version = manifest.version;
		for ( const field of [ 'dependencies', 'devDependencies' ] as const ) {
			if ( root[ field ] ) {
				root[ field ] = Object.fromEntries(
					Object.keys( root[ field ] ).map( ( name ) => [
						name,
						manifest[ field ]?.[ name ],
					] )
				);
			}
		}
	}
	return JSON.stringify( lock, null, 2 );
}

/**
 * Prepare the planned versions in a clean, disposable checkout.
 *
 * @param repository             Path to the publishing checkout.
 * @param plan                   Package versions calculated for the checkout.
 * @param options                Lockfile options for the release route.
 * @param options.legacyPeerDeps Pass --legacy-peer-deps for development releases.
 * @param options.signal         Cancel the lockfile update and restore the original files.
 */
export async function applyVersionPlan(
	repository: string,
	plan: VersionPlan,
	{
		legacyPeerDeps = false,
		signal,
	}: { legacyPeerDeps?: boolean; signal?: AbortSignal } = {}
): Promise< void > {
	const root = checkoutRoot( repository );
	const git = repositoryGit( root );
	const lockPath = git(
		'rev-parse',
		'--path-format=absolute',
		'--git-path',
		'version-plan.lock'
	).replace( /\r?\n$/, '' );
	closeSync( openSync( lockPath, 'wx' ) );
	try {
		checkVersionPlan( git, plan.commit, plan );
		if ( git( 'status', '--porcelain=v1', '--untracked-files=all' ) ) {
			throw new Error(
				'Applying a version plan requires a clean checkout.'
			);
		}
		if ( ! plan.packages.length ) {
			return;
		}

		const packages = readPackages( git, plan.commit );
		const versions = new Map(
			plan.packages.map( ( { name, version } ) => [ name, version ] )
		);
		const updates = new Map< string, string >();
		if ( versions.size !== plan.packages.length ) {
			throw new Error(
				'The version plan contains duplicate package names.'
			);
		}
		for ( const { name, currentVersion, version, tag } of plan.packages ) {
			const pkg = packages.get( name );
			if (
				! pkg ||
				pkg.manifest.private ||
				pkg.manifest.version !== currentVersion ||
				! semver.valid( version ) ||
				tag !== `${ name }@${ version }`
			) {
				throw new Error( `Invalid version plan entry for ${ name }.` );
			}

			const file = resolve( root, pkg.directory, 'package.json' );
			const original = readFileSync( file, 'utf8' );
			const indent = original.match( /^[ \t]+/m )?.[ 0 ] ?? '  ';
			const { manifest, contents } = updateManifest(
				root,
				packages,
				versions,
				pkg,
				version,
				indent
			);
			updates.set( file, contents );
			const packageLock = resolve(
				root,
				pkg.directory,
				'package-lock.json'
			);
			if ( existsSync( packageLock ) ) {
				updates.set(
					packageLock,
					updatePackageLock(
						readFileSync( packageLock, 'utf8' ),
						manifest
					)
				);
			}
		}

		const originals = new Map< string, string >();
		const rootLock = resolve( root, 'package-lock.json' );
		try {
			for ( const [ file, contents ] of updates ) {
				originals.set( file, readFileSync( file, 'utf8' ) );
				writeFileSync( file, contents );
			}
			if ( existsSync( rootLock ) ) {
				originals.set( rootLock, readFileSync( rootLock, 'utf8' ) );
				await runNpm(
					[
						'install',
						'--package-lock-only',
						'--ignore-scripts',
						'--no-audit',
						...( legacyPeerDeps ? [ '--legacy-peer-deps' ] : [] ),
					],
					{ cwd: root, env: releaseGitEnvironment(), signal }
				);
			}
		} catch ( error ) {
			const restoreErrors: unknown[] = [];
			for ( const [ file, contents ] of originals ) {
				try {
					writeFileSync( file, contents );
				} catch ( restoreError ) {
					restoreErrors.push( restoreError );
				}
			}
			if ( restoreErrors.length ) {
				throw new AggregateError(
					[ error, ...restoreErrors ],
					'Could not restore the checkout after versioning failed.'
				);
			}
			throw error;
		}
	} finally {
		unlinkSync( lockPath );
	}
}

if ( import.meta.main ) {
	const usage =
		'Usage: node tools/release/version-plan.mts <checkout> <increment> [<preid>] [--apply [--legacy-peer-deps]]';
	try {
		const { positionals, values } = parseArgs( {
			allowPositionals: true,
			options: {
				help: { type: 'boolean' },
				apply: { type: 'boolean' },
				'legacy-peer-deps': { type: 'boolean' },
			},
		} );
		const [ repository, increment, preid, ...extra ] = positionals;
		if ( values.help ) {
			process.stdout.write( usage + '\n' );
		} else if (
			! repository ||
			! increment ||
			extra.length ||
			( values[ 'legacy-peer-deps' ] && ! values.apply )
		) {
			throw new Error( usage );
		} else {
			const plan = planPackageVersions( repository, increment, preid );
			if ( values.apply ) {
				const controller = new AbortController();
				const interrupt = ( signal: NodeJS.Signals ) =>
					controller.abort( signal );
				process.on( 'SIGINT', interrupt );
				process.on( 'SIGTERM', interrupt );
				try {
					await applyVersionPlan( repository, plan, {
						legacyPeerDeps: values[ 'legacy-peer-deps' ],
						signal: controller.signal,
					} );
				} finally {
					process.off( 'SIGINT', interrupt );
					process.off( 'SIGTERM', interrupt );
					if ( controller.signal.aborted ) {
						process.kill( process.pid, controller.signal.reason );
					}
				}
			}
			process.stdout.write( JSON.stringify( plan, null, 2 ) + '\n' );
		}
	} catch ( error ) {
		process.stderr.write(
			( error instanceof Error ? error.message : String( error ) ) + '\n'
		);
		process.exitCode = 1;
	}
}
