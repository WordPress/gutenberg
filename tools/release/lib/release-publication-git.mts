import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { planPackageVersions } from '../version-plan.mts';
import { packageSpec } from './release-publication-registry.mts';
import type { Package } from './release-publication-registry.mts';
const require = createRequire( import.meta.url );
const {
	valid,
	parse,
}: {
	valid: ( version: string ) => string | null;
	parse: ( version: string ) => { major: number; minor: number } | null;
} = require( 'semver' );
const hash = /^[0-9a-f]{40}$/;
const releaseName = /^(?:@[a-z0-9_.-]+\/)?[a-z0-9][a-z0-9_.-]*$/;
const versionSubject = 'chore(release): publish';
const changelogSubject = 'Update changelog files';
export const routes = [ 'next', 'latest', 'bugfix', 'wp' ] as const;
type Route = ( typeof routes )[ number ];
export type Config = { route: Route; branch: string; distTag: string };
type Tags = Map< string, string >;
type InstallFlag = 'default' | 'legacy-peer-deps';
export type Release = {
	commit: string;
	changelog: string | null;
	pluginBranch: string | null;
	packages: Package[];
	allPackages: Package[];
	tags: Tags;
	install: InstallFlag;
	legacy: boolean;
};

export function gitIn( cwd: string ) {
	const env = { ...process.env };
	for ( const key of [
		'GIT_DIR',
		'GIT_COMMON_DIR',
		'GIT_WORK_TREE',
		'GIT_INDEX_FILE',
		'GIT_OBJECT_DIRECTORY',
		'GIT_ALTERNATE_OBJECT_DIRECTORIES',
		'GIT_SHALLOW_FILE',
		'GIT_NAMESPACE',
	] ) {
		delete env[ key ];
	}
	return ( args: string[], acceptable = [ 0 ] ) => {
		const result = spawnSync( 'git', args, {
			cwd,
			env,
			encoding: 'utf8',
			maxBuffer: 16 * 1024 * 1024,
		} );
		if ( result.error ) {
			throw result.error;
		}
		if (
			result.status === null ||
			! acceptable.includes( result.status )
		) {
			throw new Error(
				`git ${ args[ 0 ] } failed.\n${ result.stderr.trim() }\n${ result.stdout.trim() }`.trim()
			);
		}
		return { output: result.stdout.trimEnd(), ok: result.status === 0 };
	};
}
export type Git = ReturnType< typeof gitIn >;

function lines( value: string ) {
	return value ? value.split( '\n' ) : [];
}

export function scratchNamespace( { branch }: Config ) {
	return `refs/npm-release/${ branch.replace( '/', '-' ) }`;
}

export function remoteRefs( git: Git, patterns: string[], peel = false ) {
	return new Map(
		lines(
			git( [
				'ls-remote',
				...( peel ? [] : [ '--refs' ] ),
				'origin',
				...patterns,
			] ).output
		).map( ( line ) => {
			const [ oid, ref ] = line.split( '\t' );
			return [ ref, oid ];
		} )
	);
}

export function publishablePackages( git: Git, commit: string ) {
	const entries = git( [
		'ls-tree',
		'-rz',
		'--name-only',
		commit,
		'--',
		'packages',
	] ).output.split( '\0' );
	const packages = new Map< string, Package >();
	for ( const path of entries.filter( ( file ) =>
		/^packages\/[^/]+\/package\.json$/.test( file )
	) ) {
		const {
			name,
			version,
			private: isPrivate,
			publishConfig,
		} = JSON.parse( git( [ 'show', `${ commit }:${ path }` ] ).output );
		if ( isPrivate === true ) {
			continue;
		}
		if (
			typeof name !== 'string' ||
			! releaseName.test( name ) ||
			typeof version !== 'string' ||
			valid( version ) !== version ||
			packages.has( name )
		) {
			throw new Error(
				`Invalid public package manifest ${ path } at ${ commit }.`
			);
		}
		packages.set( name, {
			name,
			version,
			directory: path.slice( 0, -'/package.json'.length ),
			registry: publishConfig?.registry,
		} );
	}
	return [ ...packages.values() ];
}

function verifyPluginBranch( route: Route, pluginBranch: string | null ) {
	if (
		route === 'latest'
			? typeof pluginBranch !== 'string' ||
				! /^release\/\d+\.\d+$/.test( pluginBranch )
			: pluginBranch !== ( route === 'next' ? 'trunk' : null )
	) {
		throw new Error(
			`Invalid source branch ${ pluginBranch ?? '(missing)' } for ${ route }.`
		);
	}
}

function commitRelease( git: Git, commit: string ) {
	if ( ! hash.test( commit ) ) {
		throw new Error( `Invalid prepared commit ${ commit }.` );
	}
	const [ subject, blank, ...bullets ] = lines(
		git( [ 'show', '-s', '--format=%B', commit ] ).output
	);
	if (
		subject !== versionSubject ||
		blank !== '' ||
		! bullets.length ||
		bullets.some( ( line ) => ! /^ - \S+$/.test( line ) )
	) {
		throw new Error(
			`Prepared version commit ${ commit } has no verified package list.`
		);
	}
	const allPackages = publishablePackages( git, commit );
	const versions = new Map(
		allPackages.map( ( pkg ) => [ packageSpec( pkg ), pkg ] )
	);
	const packages = bullets.map( ( line ) => {
		const spec = line.slice( 3 );
		const pkg = versions.get( spec );
		if ( ! pkg ) {
			throw new Error(
				`Prepared version commit ${ commit } lists unknown or repeated package ${ spec }.`
			);
		}
		versions.delete( spec );
		return pkg;
	} );
	const [ parent, parentSubject ] = git( [
		'show',
		'-s',
		'--format=%H%n%s',
		`${ commit }^`,
	] ).output.split( '\n' );
	return {
		packages,
		allPackages,
		changelog: parentSubject === changelogSubject ? parent : null,
		parent,
	};
}

function validateTags(
	git: Git,
	commit: string,
	packages: Package[],
	tags: Tags
) {
	const missing = packages
		.map( packageSpec )
		.filter( ( tag ) => ! tags.has( tag ) );
	const extras = [ ...tags.keys() ].filter(
		( tag ) => ! packages.some( ( pkg ) => packageSpec( pkg ) === tag )
	);
	if ( missing.length || extras.length ) {
		throw new Error(
			`Prepared tags differ from the package list in ${ commit }. Missing: ${ missing.join( ', ' ) || '(none)' }. Extra: ${ extras.join( ', ' ) || '(none)' }.`
		);
	}
	for ( const [ tag, oid ] of tags ) {
		const headers = git( [ 'cat-file', 'tag', oid ] ).output.split( '\n' );
		if (
			headers[ 0 ] !== `object ${ commit }` ||
			headers[ 1 ] !== 'type commit' ||
			headers[ 2 ] !== `tag ${ tag }`
		) {
			throw new Error(
				`Prepared tag ${ tag } (${ oid }) does not annotate ${ commit }.`
			);
		}
	}
}

function installFlag( args: unknown, route: Route ): InstallFlag {
	if ( args === undefined ) {
		return route === 'next' ? 'legacy-peer-deps' : 'default';
	}
	if ( Array.isArray( args ) && args.length === 0 ) {
		return 'default';
	}
	if (
		Array.isArray( args ) &&
		args.length === 1 &&
		args[ 0 ] === '--legacy-peer-deps'
	) {
		return 'legacy-peer-deps';
	}
	throw new Error( 'Unsupported npm install flags in the prepared record.' );
}

export function readLocalRelease(
	git: Git,
	checkout: string,
	config: Config,
	file: string,
	savedTags?: Tags
): Release | null {
	const record = JSON.parse( readFileSync( file, 'utf8' ) );
	if (
		record.releaseType !== config.route ||
		record.npmReleaseBranch !== config.branch ||
		record.distTag !== config.distTag ||
		! hash.test( record.inputCommit ) ||
		! Array.isArray( record.packages )
	) {
		throw new Error(
			`Prepared record ${ file } does not describe the requested release.`
		);
	}
	const {
		publishCommit: commit,
		pluginReleaseBranch: pluginBranch,
		changelogCommit: recordedChangelog,
	} = record;
	verifyPluginBranch( config.route, pluginBranch );
	if (
		commit === null &&
		record.packages.length === 0 &&
		record.publishTree === null
	) {
		const head = recordedChangelog ?? record.inputCommit;
		if (
			! hash.test( head ) ||
			git( [ 'rev-parse', 'HEAD' ] ).output !== head ||
			( recordedChangelog !== null &&
				( git( [ 'rev-parse', `${ head }^` ] ).output !==
					record.inputCommit ||
					git( [ 'show', '-s', '--format=%s', head ] ).output !==
						changelogSubject ||
					git( [ 'rev-parse', `${ head }^{tree}` ] ).output !==
						record.changelogTree ) )
		) {
			throw new Error(
				`Empty prepared record ${ file } does not match the checkout.`
			);
		}
		const plan = planPackageVersions(
			checkout,
			config.route === 'next' ? 'prepatch' : 'patch'
		);
		if (
			plan.packages.length ||
			plan.baselineCommit !== record.baselineCommit ||
			plan.baselineTag !== record.baselineTag
		) {
			throw new Error(
				`Empty prepared record ${ file } disagrees with version selection at ${ head }.`
			);
		}
		return null;
	}
	if ( ! savedTags && git( [ 'rev-parse', 'HEAD' ] ).output !== commit ) {
		throw new Error(
			`Check out prepared commit ${ commit } to publish record ${ file }.`
		);
	}
	const { packages, allPackages, changelog, parent } = commitRelease(
		git,
		commit
	);
	if (
		! (
			( recordedChangelog === null && record.inputCommit === parent ) ||
			( recordedChangelog === changelog &&
				git( [ 'rev-parse', `${ parent }^` ] ).output ===
					record.inputCommit &&
				git( [ 'rev-parse', `${ parent }^{tree}` ] ).output ===
					record.changelogTree )
		) ||
		git( [ 'rev-parse', `${ commit }^{tree}` ] ).output !==
			record.publishTree ||
		record.packages.length !== packages.length ||
		record.packages.some(
			(
				entry: { name: string; version: string; tag: string },
				index: number
			) =>
				entry.tag !== packageSpec( packages[ index ] ) ||
				packageSpec( entry ) !== entry.tag
		)
	) {
		throw new Error(
			`Prepared record ${ file } disagrees with version commit ${ commit }.`
		);
	}
	const tags =
		savedTags ??
		new Map(
			packages.map( ( pkg ) => {
				const tag = packageSpec( pkg );
				return [
					tag,
					git( [ 'rev-parse', '--verify', `refs/tags/${ tag }` ] )
						.output,
				];
			} )
		);
	validateTags( git, commit, packages, tags );
	return {
		commit,
		changelog: recordedChangelog,
		pluginBranch,
		packages,
		allPackages,
		tags,
		install: installFlag( record.installArgs, config.route ),
		legacy: false,
	};
}

export function readRemoteRelease(
	git: Git,
	config: Config,
	saved: Tags
): Release {
	const base = scratchNamespace( config );
	const commit = saved.get( `${ base }/commit` );
	if (
		! commit ||
		! hash.test( commit ) ||
		saved.get( `${ base }/release-type/${ config.route }` ) !== commit
	) {
		throw new Error(
			`Incomplete or different release route in ${ base }.`
		);
	}
	const pluginPrefix = `${ base }/plugin-release-branch/`;
	const branches = [ ...saved.keys() ].filter( ( ref ) =>
		ref.startsWith( pluginPrefix )
	);
	const pluginBranch = branches[ 0 ]?.slice( pluginPrefix.length ) ?? null;
	verifyPluginBranch( config.route, pluginBranch );
	const modePrefix = `${ base }/replacement/`;
	const modes = [ ...saved.keys() ].filter( ( ref ) =>
		ref.startsWith( modePrefix )
	);
	const legacy = modes.length === 0;
	const install = legacy
		? installFlag( undefined, config.route )
		: modes[ 0 ].slice( modePrefix.length );
	if ( install !== 'default' && install !== 'legacy-peer-deps' ) {
		throw new Error( `Unknown npm install policy in ${ base }.` );
	}
	const tagPrefix = `${ base }/tags/`;
	const tags = new Map(
		[ ...saved ]
			.filter( ( [ ref ] ) => ref.startsWith( tagPrefix ) )
			.map( ( [ ref, oid ] ) => [ ref.slice( tagPrefix.length ), oid ] )
	);
	const changelogRef = `${ base }/changelog`;
	const savedChangelog = saved.get( changelogRef );
	if ( ! legacy && ! savedChangelog ) {
		throw new Error(
			`Prepared changelog ref ${ changelogRef } is missing.`
		);
	}
	const recordedChangelog =
		savedChangelog === commit ? null : ( savedChangelog ?? null );
	const permitted = new Set( [
		`${ base }/commit`,
		`${ base }/release-type/${ config.route }`,
		...branches,
		...modes,
	] );
	if (
		branches.length > 1 ||
		modes.length > 1 ||
		[ ...saved ].some(
			( [ ref, oid ] ) =>
				! ref.startsWith( tagPrefix ) &&
				( ref === changelogRef && ! legacy
					? ! hash.test( oid )
					: ! permitted.has( ref ) || oid !== commit )
		)
	) {
		throw new Error( `Conflicting prepared refs in ${ base }.` );
	}
	git( [
		'fetch',
		'--no-tags',
		'origin',
		`${ base }/commit`,
		...[ ...tags.keys() ].map( ( tag ) => tagPrefix + tag ),
	] );
	if (
		git( [ 'rev-parse', '--is-shallow-repository' ] ).output === 'true' &&
		! git(
			[ 'rev-parse', '--verify', '--quiet', `${ commit }^^` ],
			[ 0, 1 ]
		).ok
	) {
		git( [
			'fetch',
			'--no-tags',
			'--deepen=2',
			'origin',
			`${ base }/commit`,
		] );
	}
	const { packages, allPackages, changelog } = commitRelease( git, commit );
	validateTags( git, commit, packages, tags );
	if ( ! legacy && recordedChangelog && recordedChangelog !== changelog ) {
		throw new Error(
			`Prepared changelog ref ${ changelogRef } disagrees with ${ commit }.`
		);
	}
	if ( legacy && config.route === 'latest' ) {
		const { version } = JSON.parse(
			git( [ 'show', `${ commit }:package.json` ] ).output
		);
		const root = typeof version === 'string' ? parse( version ) : null;
		if (
			! root ||
			pluginBranch !== `release/${ root.major }.${ root.minor }`
		) {
			throw new Error(
				`Prepared source branch ${ pluginBranch } disagrees with the plugin version at ${ commit }.`
			);
		}
	}
	return {
		commit,
		changelog: legacy ? changelog : recordedChangelog,
		pluginBranch,
		packages,
		allPackages,
		tags,
		install,
		legacy,
	};
}

function isAbandonedWordPressVersion( git: Git, tip: string, commit: string ) {
	const { parent, packages } = commitRelease( git, tip );
	if (
		git( [ 'show', '-s', '--format=%P', tip ] ).output !== parent ||
		parent === commit ||
		! isAncestor( git, parent, commit )
	) {
		return false;
	}
	// WordPress versions change only the selected manifests and lockfiles.
	const changes = new Set(
		lines(
			git( [ 'diff', '--name-only', '--no-renames', parent, tip ] ).output
		)
	);
	changes.delete( 'package-lock.json' );
	for ( const pkg of packages ) {
		if ( ! changes.delete( `${ pkg.directory }/package.json` ) ) {
			return false;
		}
		changes.delete( `${ pkg.directory }/package-lock.json` );
	}
	const tags = packages.map( ( pkg ) => `refs/tags/${ packageSpec( pkg ) }` );
	return ! changes.size && ! remoteRefs( git, tags ).size;
}

export function saveRemoteRelease(
	git: Git,
	config: Config,
	release: Release
) {
	const { commit, changelog, pluginBranch, tags, install } = release;
	const base = scratchNamespace( config );
	const saved = new Map( [
		[ `${ base }/commit`, commit ],
		[ `${ base }/release-type/${ config.route }`, commit ],
		[ `${ base }/replacement/${ install }`, commit ],
		...Array.from(
			tags,
			( [ tag, oid ] ) => [ `${ base }/tags/${ tag }`, oid ] as const
		),
	] );
	if ( pluginBranch ) {
		saved.set(
			`${ base }/plugin-release-branch/${ pluginBranch }`,
			commit
		);
	}
	saved.set( `${ base }/changelog`, changelog ?? commit );
	if ( config.route === 'wp' ) {
		const branch = `publish-npm-packages/${ config.branch }`;
		const ref = `refs/heads/${ branch }`;
		const existing = remoteRefs( git, [ ref ] ).get( ref );
		if ( existing !== commit ) {
			const before = new Map< string, string >();
			if ( existing ) {
				const tip = branchTip( git, branch, true );
				if (
					tip !== existing ||
					( ! isAncestor( git, tip, commit ) &&
						! isAbandonedWordPressVersion( git, tip, commit ) )
				) {
					throw new Error(
						`WordPress staging branch origin/${ branch } at ${ tip } cannot advance to ${ commit }.`
					);
				}
				before.set( ref, tip );
			}
			if ( remoteRefs( git, [ `${ base }/*` ] ).size ) {
				throw new Error(
					`Prepared refs already exist in ${ base }. Resume the saved release.`
				);
			}
			// GitHub validates the staging branch separately from the prepared refs.
			pushChecked( git, before, new Map( [ [ ref, commit ] ] ) );
		}
	}
	pushChecked( git, new Map(), saved );
	return saved;
}

function pushChecked( git: Git, before: Tags, after: Tags ) {
	const refs = new Set( [ ...before.keys(), ...after.keys() ] );
	if ( ! refs.size ) {
		return;
	}
	git( [
		'push',
		'--atomic',
		'--no-follow-tags',
		...Array.from(
			refs,
			( ref ) =>
				`--force-with-lease=${ ref }:${ before.get( ref ) ?? '' }`
		),
		'origin',
		...Array.from(
			refs,
			( ref ) => `${ after.get( ref ) ?? '' }:${ ref }`
		),
	] );
}

export function clearRemoteRelease( git: Git, saved: Tags ) {
	try {
		pushChecked( git, saved, new Map() );
	} catch ( error ) {
		if ( remoteRefs( git, [ ...saved.keys() ] ).size ) {
			throw error;
		}
	}
}

function isAncestor( git: Git, a: string, b: string ) {
	return git( [ 'merge-base', '--is-ancestor', a, b ], [ 0, 1 ] ).ok;
}

function branchTip( git: Git, branch: string, full = false ) {
	const ref = `refs/heads/${ branch }`;
	const unshallow =
		full &&
		git( [ 'rev-parse', '--is-shallow-repository' ] ).output === 'true';
	git( [
		'fetch',
		'--no-tags',
		...( unshallow ? [ '--unshallow' ] : [] ),
		'origin',
		ref,
	] );
	return git( [ 'rev-parse', 'FETCH_HEAD' ] ).output;
}

export function publicState( git: Git, config: Config, release: Release ) {
	const { commit, tags } = release;
	let tip = branchTip( git, config.branch );
	let contains = isAncestor( git, commit, tip );
	if ( ! contains && ! isAncestor( git, tip, commit ) ) {
		tip = branchTip( git, config.branch, true );
		contains = isAncestor( git, commit, tip );
		if ( ! contains && ! isAncestor( git, tip, commit ) ) {
			throw new Error(
				`Publishing branch origin/${ config.branch } at ${ tip } diverged from ${ commit }.`
			);
		}
	}
	const refs = [ ...tags.keys() ].map( ( tag ) => `refs/tags/${ tag }` );
	const remote = remoteRefs(
		git,
		[ ...refs, ...refs.map( ( ref ) => `${ ref }^{}` ) ],
		true
	);
	const missing = new Map< string, string >();
	for ( const [ tag, oid ] of tags ) {
		const ref = `refs/tags/${ tag }`;
		const existing = remote.get( ref );
		if ( ! existing ) {
			missing.set( ref, oid );
		} else if ( ( remote.get( `${ ref }^{}` ) ?? existing ) !== commit ) {
			throw new Error(
				`Public tag ${ ref } points to ${ remote.get( `${ ref }^{}` ) ?? existing }, expected ${ commit }.`
			);
		}
	}
	return { tip, contains, missing };
}

export function publishGit( git: Git, config: Config, release: Release ) {
	const { tip, contains, missing } = publicState( git, config, release );
	if ( ! contains ) {
		const branch = `refs/heads/${ config.branch }`;
		pushChecked(
			git,
			new Map( [ [ branch, tip ] ] ),
			new Map( [ [ branch, release.commit ] ] )
		);
	}
	const tags = [ ...missing ];
	for ( let index = 0; index < tags.length; index += 25 ) {
		pushChecked(
			git,
			new Map(),
			new Map( tags.slice( index, index + 25 ) )
		);
	}
	const after = publicState( git, config, release );
	if ( ! after.contains || after.missing.size ) {
		throw new Error(
			`Unable to verify Git metadata for ${ release.commit } on origin/${ config.branch }.`
		);
	}
}

function verifyBackport(
	git: Git,
	branch: string,
	tip: string,
	release: Release
) {
	// Git history includes backports that the destination later reverted.
	const changed = new Set(
		lines(
			git( [
				'diff',
				'--name-only',
				'--no-renames',
				release.commit,
				tip,
				'--',
				':(glob)packages/*/package.json',
			] ).output
		)
	);
	for ( const pkg of release.packages ) {
		const path = `${ pkg.directory }/package.json`;
		if ( ! changed.has( path ) ) {
			continue;
		}
		const file = git( [ 'show', `${ tip }:${ path }` ], [ 0, 128 ] );
		const actual = file.ok ? JSON.parse( file.output ) : null;
		if ( actual?.name !== pkg.name || actual.version !== pkg.version ) {
			throw new Error(
				`Backport to ${ branch } expected ${ packageSpec( pkg ) } at ${ tip } but found ${ actual ? packageSpec( actual ) : 'no manifest' }.`
			);
		}
	}
}

export function backport( git: Git, config: Config, release: Release ) {
	if ( config.route !== 'latest' && config.route !== 'bugfix' ) {
		return;
	}
	const targets = release.pluginBranch
		? [ 'trunk', release.pluginBranch ]
		: [ 'trunk' ];
	const commits = [ release.changelog, release.commit ].filter(
		( commit ) => commit !== null
	);
	for ( const branch of targets ) {
		const ref = `refs/heads/${ branch }`;
		const tip = branchTip( git, branch, true );
		git( [ 'checkout', '--detach', tip ] );
		for ( const commit of commits ) {
			const marked = git( [
				'log',
				'-1',
				'--format=%H',
				'--extended-regexp',
				`--grep=^\\(cherry picked from commit ${ commit }\\)$`,
				'HEAD',
			] ).output;
			if (
				marked ||
				! git( [
					'cherry',
					'HEAD',
					commit,
					`${ commit }^`,
				] ).output.startsWith( '+' )
			) {
				continue;
			}
			try {
				git( [ 'cherry-pick', '-x', commit ] );
			} catch ( error ) {
				const empty =
					git(
						[
							'rev-parse',
							'--verify',
							'--quiet',
							'CHERRY_PICK_HEAD',
						],
						[ 0, 1 ]
					).ok &&
					! git( [ 'diff', '--name-only', '--diff-filter=U' ] )
						.output &&
					! git( [ 'diff', '--cached', '--name-only' ] ).output;
				if ( ! empty ) {
					throw new Error(
						`Backport ${ commit } to ${ branch } failed. Resolve the conflict before resuming.`,
						{ cause: error }
					);
				}
				git( [ 'cherry-pick', '--skip' ] );
			}
		}
		const applied = git( [ 'rev-parse', 'HEAD' ] ).output;
		verifyBackport( git, branch, applied, release );
		if ( applied !== tip ) {
			pushChecked(
				git,
				new Map( [ [ ref, tip ] ] ),
				new Map( [ [ ref, applied ] ] )
			);
		}
		if ( ! isAncestor( git, applied, branchTip( git, branch ) ) ) {
			throw new Error(
				`Origin ${ branch } does not include backport tip ${ applied }.`
			);
		}
	}
	git( [ 'checkout', '--detach', release.commit ] );
}
