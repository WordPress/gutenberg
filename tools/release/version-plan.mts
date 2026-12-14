import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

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

const semver: {
	inc: ( version: string, bump: Bump, preid: string ) => string | null;
	prerelease: ( version: string ) => ( string | number )[] | null;
	satisfies: ( version: string, range: string ) => boolean;
} = createRequire( import.meta.url )( 'semver' );

type Manifest = {
	name: string;
	version?: string;
	private?: boolean;
	dependencies?: Record< string, string >;
	devDependencies?: Record< string, string >;
	optionalDependencies?: Record< string, string >;
};

type Package = Manifest & { directory: string };

type VersionPlan = {
	commit: string;
	baselineTag: string | null;
	packages: {
		name: string;
		currentVersion: string;
		version: string;
		tag: string;
	}[];
};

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
	const directory = /^(?:file:|link:)(.*)$/.exec( spec )?.[ 1 ];
	if ( directory !== undefined ) {
		return (
			resolve(
				root,
				source.directory,
				decodeURIComponent( directory )
			) === resolve( root, target.directory )
		);
	}
	return !! target.version && semver.satisfies( target.version, spec );
}

/**
 * Predict the independent package versions for a prepared publishing checkout.
 *
 * @param repository Path to the publishing checkout.
 * @param increment  The SemVer increment supplied to versioning.
 * @param preid      The prerelease identifier supplied to versioning.
 * @return The input commit, baseline tag and proposed package versions.
 */
export function planPackageVersions(
	repository: string,
	increment: string,
	preid?: string
): VersionPlan {
	const bump = bumps.find( ( candidate ) => candidate === increment );
	if ( ! bump ) {
		throw new Error(
			`Invalid version increment "${ increment }". Expected one of ${ bumps.join( ', ' ) }.`
		);
	}

	const git = ( ...args: string[] ) =>
		execFileSync( 'git', [ '--no-optional-locks', ...args ], {
			cwd: repository,
			encoding: 'utf8',
			env: { ...process.env, GIT_NO_LAZY_FETCH: '1' },
			maxBuffer: 16 * 1024 * 1024,
		} );
	repository = git( 'rev-parse', '--show-toplevel' ).replace( /\r?\n$/, '' );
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

	const description = git(
		'describe',
		'--always',
		'--long',
		'--first-parent',
		commit
	).trim();
	const [ , baselineTag = null, distance ] =
		/^(.*)-(\d+)-g[0-9a-f]+$/.exec( description ) ?? [];
	const plan: VersionPlan = { commit, baselineTag, packages: [] };
	if ( distance === '0' ) {
		return plan;
	}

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
		packages.set( manifest.name, { ...manifest, directory } );
	}

	const selected = new Set< string >( packages.keys() );
	if ( baselineTag ) {
		const baseline = git(
			'rev-parse',
			`refs/tags/${ baselineTag }^{commit}`
		).trim();
		const changedDirectories = getChangedDirectories(
			git,
			baseline,
			commit,
			config.ignoreChanges ?? []
		);
		selected.clear();
		const dependents = new Map< string, string[] >();
		for ( const pkg of packages.values() ) {
			const stagedPrerelease =
				pkg.version && semver.prerelease( pkg.version )?.[ 0 ];
			if (
				changedDirectories.has( pkg.directory ) ||
				( ! bump.startsWith( 'pre' ) && stagedPrerelease )
			) {
				selected.add( pkg.name );
			}
			const dependencies = {
				...pkg.optionalDependencies,
				...pkg.devDependencies,
				...pkg.dependencies,
			};
			for ( const [ name, spec ] of Object.entries( dependencies ) ) {
				const target = packages.get( name );
				if (
					target &&
					isLocalDependency( repository, pkg, target, spec )
				) {
					const consumers = dependents.get( name ) ?? [];
					consumers.push( pkg.name );
					dependents.set( name, consumers );
				}
			}
		}

		for ( const name of selected ) {
			for ( const dependent of dependents.get( name ) ?? [] ) {
				selected.add( dependent );
			}
		}
	}

	for ( const name of [ ...selected ].sort() ) {
		const pkg = packages.get( name )!;
		if ( pkg.private ) {
			continue;
		}
		const currentVersion = pkg.version;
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

if ( import.meta.main ) {
	const [ repository, increment, preid, ...extra ] = process.argv.slice( 2 );
	const usage =
		'Usage: node tools/release/version-plan.mts <checkout> <increment> [<preid>]';
	if ( repository === '--help' ) {
		process.stdout.write( usage + '\n' );
	} else if ( ! repository || ! increment || extra.length ) {
		process.stderr.write( usage + '\n' );
		process.exitCode = 1;
	} else {
		try {
			const plan = planPackageVersions( repository, increment, preid );
			process.stdout.write( JSON.stringify( plan, null, 2 ) + '\n' );
		} catch ( error ) {
			process.stderr.write(
				( error instanceof Error ? error.message : String( error ) ) +
					'\n'
			);
			process.exitCode = 1;
		}
	}
}
