import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
	closeSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	openSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
	applyVersionPlan,
	checkVersionPlan,
	planPackageVersions,
	releaseGitEnvironment,
} from './version-plan.mts';
const require = createRequire( import.meta.url );
const onExit: (
	callback: () => void,
	options: { alwaysLast: boolean }
) => () => void = require( 'signal-exit' );
const {
	parse: parseVersion,
}: {
	parse: ( version: string ) => { major: number; minor: number } | null;
} = require( 'semver' );
const releaseTypes = [ 'next', 'latest', 'bugfix', 'wp' ] as const;
const increments = [ 'major', 'minor', 'patch' ] as const;
type ReleaseType = ( typeof releaseTypes )[ number ];
type Increment = ( typeof increments )[ number ];
type PreparationOptions = {
	releaseType: ReleaseType;
	increment: Increment;
	wpVersion?: string;
	pluginBranch?: string;
	time: Date;
};
type PreparedRelease = Pick<
	ReturnType< typeof planPackageVersions >,
	'baselineTag' | 'baselineCommit' | 'packages'
> & {
	releaseType: ReleaseType;
	npmReleaseBranch: string;
	distTag: string;
	installArgs: string[];
	pluginReleaseBranch: string | null;
	inputCommit: string;
	changelogCommit: string | null;
	changelogTree: string | null;
	publishCommit: string | null;
	publishTree: string | null;
};
type Git = ReturnType< typeof gitIn >;
const {
	getConfig,
	updatePackageChangelogs,
}: {
	getConfig: (
		releaseType: ReleaseType,
		options: {
			ci: boolean;
			repositoryPath: string;
			semver: Increment;
			wpVersion?: string;
		}
	) => {
		distTag: string;
		npmReleaseBranch: string;
		gitWorkingDirectoryPath: string;
		minimumVersionBump: Increment;
		releaseType: ReleaseType;
	};
	updatePackageChangelogs: (
		config: ReturnType< typeof getConfig >,
		time: Date,
		report: ( message: string ) => void
	) => Promise< boolean >;
} = require( './commands/packages.js' );

function gitIn( cwd: string, env = releaseGitEnvironment() ) {
	return ( args: string[], input?: string ) =>
		execFileSync( 'git', [ '--no-optional-locks', ...args ], {
			cwd,
			env,
			input,
			encoding: 'utf8',
			maxBuffer: 16 * 1024 * 1024,
		} ).replace( /\r?\n$/, '' );
}

function checkClean( git: Git ) {
	if ( git( [ 'status', '--porcelain=v1', '--untracked-files=all' ] ) ) {
		throw new Error( 'Preparing versions requires a clean checkout.' );
	}
}

function gitIdentity( git: Git, time: Date ) {
	const env: NodeJS.ProcessEnv = releaseGitEnvironment();
	for ( const role of [ 'AUTHOR', 'COMMITTER' ] ) {
		const identity = git( [ 'var', `GIT_${ role }_IDENT` ] );
		const match = /^(.+) <([^>]+)> \d+ [+-]\d+$/.exec( identity );
		if ( ! match ) {
			throw new Error(
				`Git could not determine the ${ role.toLowerCase() } identity.`
			);
		}
		const [ , name, email ] = match;
		env[ `GIT_${ role }_NAME` ] = name;
		env[ `GIT_${ role }_EMAIL` ] = email;
		env[ `GIT_${ role }_DATE` ] = time.toISOString();
	}
	return env;
}

function inferPluginBranch(
	git: Git,
	releaseType: ReleaseType,
	override?: string
) {
	if ( releaseType === 'next' ) {
		return 'trunk';
	}
	if ( releaseType !== 'latest' ) {
		return null;
	}
	if ( override ) {
		return override;
	}

	const { version } = JSON.parse( git( [ 'show', 'HEAD:package.json' ] ) );
	const parsed = parseVersion( version );
	if ( ! parsed ) {
		throw new Error(
			'Pass --plugin-release-branch or use a synced checkout with a valid plugin version.'
		);
	}
	return `release/${ parsed.major }.${ parsed.minor }`;
}

async function prepareInClone(
	checkout: string,
	scratch: string,
	options: PreparationOptions
) {
	const { releaseType, increment, wpVersion, pluginBranch, time } = options;
	const source = gitIn( checkout );
	const inputRef = source( [ 'rev-parse', '--symbolic-full-name', 'HEAD' ] );
	const inputCommit = source( [ 'rev-parse', 'HEAD' ] );
	source( [
		'clone',
		'--quiet',
		'--shared',
		'--template=',
		'--no-checkout',
		'--',
		checkout,
		scratch,
	] );
	const git = gitIn( scratch );
	git( [ 'checkout', '--quiet', '--detach', inputCommit ] );
	const config = getConfig( releaseType, {
		ci: true,
		repositoryPath: scratch,
		semver: increment,
		wpVersion,
	} );
	const pluginReleaseBranch = inferPluginBranch(
		git,
		releaseType,
		pluginBranch
	);

	let changelogCommit = null;
	let changelogTree = null;
	const commit = ( message: string ) => {
		gitIn( scratch, gitIdentity( source, time ) )(
			[
				'commit',
				'--quiet',
				'--no-gpg-sign',
				'--no-signoff',
				'--cleanup=strip',
				'-F',
				'-',
			],
			message + '\n'
		);
		return git( [ 'rev-parse', 'HEAD' ] );
	};
	if ( await updatePackageChangelogs( config, time, () => {} ) ) {
		git( [ 'add', '--', 'packages' ] );
		if ( git( [ 'diff', '--cached', '--name-only' ] ) ) {
			changelogCommit = commit( 'Update changelog files' );
			changelogTree = git( [ 'rev-parse', 'HEAD^{tree}' ] );
		}
	}

	const next = releaseType === 'next';
	const preid = next
		? 'next.v.' + time.toISOString().slice( 0, 16 ).replace( /[-:T]/g, '' )
		: undefined;
	const plan = planPackageVersions(
		scratch,
		next ? `pre${ increment }` : increment,
		preid,
		{ orderByDirectory: true }
	);
	const { baselineTag, baselineCommit, packages } = plan;
	const tagRefs = packages.map( ( { tag } ) => `refs/tags/${ tag }` );
	const existingTags = new Set(
		git( [ 'for-each-ref', '--format=%(refname)', 'refs/tags' ] ).split(
			'\n'
		)
	);
	const collisions = tagRefs.filter( ( ref ) => existingTags.has( ref ) );
	if ( collisions.length ) {
		throw new Error(
			`Release tags already exist: ${ collisions.join( ', ' ) }.`
		);
	}

	let publishCommit = null;
	let publishTree = null;
	if ( packages.length ) {
		await applyVersionPlan( scratch, plan, { legacyPeerDeps: next } );
		git( [ 'add', '--', '.' ] );
		publishCommit = commit(
			[
				'chore(release): publish',
				'',
				...packages.map( ( { tag } ) => ` - ${ tag }` ),
			].join( '\n' )
		);
		publishTree = git( [ 'rev-parse', 'HEAD^{tree}' ] );
		const tagGit = gitIn( scratch, gitIdentity( source, time ) );
		for ( const { tag } of packages ) {
			tagGit( [
				'tag',
				'--annotate',
				'--no-sign',
				'--message',
				tag,
				'--',
				tag,
				publishCommit,
			] );
		}
	}

	const prepared: PreparedRelease = {
		releaseType,
		npmReleaseBranch: config.npmReleaseBranch,
		distTag: config.distTag,
		installArgs: next ? [ '--legacy-peer-deps' ] : [],
		pluginReleaseBranch,
		inputCommit,
		changelogCommit,
		changelogTree,
		publishCommit,
		publishTree,
		baselineTag,
		baselineCommit,
		packages,
	};
	return { prepared, tagRefs, inputRef };
}

function installPreparedRelease(
	source: Git,
	scratch: string,
	{
		prepared,
		tagRefs,
		inputRef,
	}: Awaited< ReturnType< typeof prepareInClone > >
) {
	const { inputCommit, changelogCommit, publishCommit } = prepared;
	const head = publishCommit ?? changelogCommit;
	const tags: string[] = [];
	if ( head ) {
		source( [
			'fetch',
			'--no-tags',
			'--no-write-fetch-head',
			'--no-auto-maintenance',
			'--no-recurse-submodules',
			'--',
			scratch,
			'HEAD',
			...tagRefs,
		] );
		const git = gitIn( scratch );
		for ( const ref of tagRefs ) {
			tags.push( `create ${ ref } ${ git( [ 'rev-parse', ref ] ) }` );
		}
	}

	checkClean( source );
	if (
		source( [ 'rev-parse', '--symbolic-full-name', 'HEAD' ] ) !== inputRef
	) {
		throw new Error(
			'The checkout changed while versions were being prepared.'
		);
	}
	checkVersionPlan( ( ...args ) => source( args ), inputCommit, prepared );
	if ( ! head ) {
		return;
	}
	source( [ 'read-tree', '-m', '-u', inputCommit, head ] );
	try {
		source(
			[
				'update-ref',
				'-m',
				'Prepare npm release',
				'--no-deref',
				'--stdin',
			],
			[
				`update ${ inputRef } ${ head } ${ inputCommit }`,
				...tags,
				'',
			].join( '\n' )
		);
	} catch ( error ) {
		source( [ 'read-tree', '-m', '-u', head, inputCommit ] );
		throw error;
	}
}

function saveRelease(
	source: Git,
	scratch: string,
	release: Awaited< ReturnType< typeof prepareInClone > >,
	json: string
) {
	const directory = source( [
		'rev-parse',
		'--path-format=absolute',
		'--git-path',
		'prepare-versions',
	] );
	const digest = createHash( 'sha256' ).update( json ).digest( 'hex' );
	const record = join( directory, digest + '.json' );
	const pending = directory + '.lock';
	mkdirSync( directory, { recursive: true } );
	const fd = openSync( pending, 'wx' );
	try {
		try {
			writeFileSync( fd, json );
		} finally {
			closeSync( fd );
		}
		const saved = existsSync( record );
		if ( saved && readFileSync( record, 'utf8' ) !== json ) {
			throw new Error( `Conflicting release record at ${ record }.` );
		}
		installPreparedRelease( source, scratch, release );
		if ( saved ) {
			rmSync( pending );
			return record;
		}
	} catch ( error ) {
		rmSync( pending, { force: true } );
		throw error;
	}
	// Keep the pending record if the final rename fails after the refs changed.
	renameSync( pending, record );
	return record;
}

async function main() {
	const usage =
		'Usage: node tools/release/prepare-versions.mts <checkout> <next|latest|bugfix|wp> [--semver major|minor|patch] [--wp-version X.Y] [--plugin-release-branch release/X.Y] [--time <ISO-timestamp>] [--dry-run]';
	const { positionals, values } = parseArgs( {
		allowPositionals: true,
		options: {
			help: { type: 'boolean' },
			semver: { type: 'string', default: 'patch' },
			'wp-version': { type: 'string' },
			'plugin-release-branch': { type: 'string' },
			time: { type: 'string' },
			'dry-run': { type: 'boolean' },
		},
	} );
	if ( values.help ) {
		process.stdout.write( usage + '\n' );
		return;
	}
	const [ directory, route, ...extra ] = positionals;
	const releaseType = releaseTypes.find( ( type ) => type === route );
	const increment = increments.find( ( bump ) => bump === values.semver );
	if ( ! directory || ! releaseType || ! increment || extra.length ) {
		throw new Error( usage );
	}
	const wpVersion = values[ 'wp-version' ];
	const pluginBranch = values[ 'plugin-release-branch' ];
	if (
		releaseType === 'wp'
			? ! /^\d+\.\d+$/.test( wpVersion ?? '' )
			: wpVersion !== undefined
	) {
		throw new Error( 'Pass --wp-version X.Y only for a wp release.' );
	}
	if (
		pluginBranch !== undefined &&
		( releaseType !== 'latest' ||
			! /^release\/\d+\.\d+$/.test( pluginBranch ) )
	) {
		throw new Error(
			'Pass --plugin-release-branch release/X.Y only for a latest release.'
		);
	}
	const time =
		values.time === undefined ? new Date() : new Date( values.time );
	if (
		values.time !== undefined &&
		( ! /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(
			values.time
		) ||
			Number.isNaN( time.getTime() ) )
	) {
		throw new Error( 'Pass an ISO timestamp with a timezone to --time.' );
	}

	const checkout = gitIn( resolve( directory ) )( [
		'rev-parse',
		'--show-toplevel',
	] );
	const { json } = await prepareVersions(
		checkout,
		{ releaseType, increment, wpVersion, pluginBranch, time },
		values[ 'dry-run' ]
	);
	process.stdout.write( json );
}

export async function prepareVersions(
	checkout: string,
	options: PreparationOptions,
	dryRun = false
) {
	const source = gitIn( checkout );
	if ( ! dryRun ) {
		checkClean( source );
	}
	const scratch = mkdtempSync( join( tmpdir(), 'prepare-versions-' ) );
	const cleanup = () => rmSync( scratch, { recursive: true, force: true } );
	const removeExitListener = onExit( cleanup, { alwaysLast: true } );
	let result;
	try {
		const release = await prepareInClone( checkout, scratch, options );
		const json = JSON.stringify( release.prepared, null, 2 ) + '\n';
		const record = dryRun
			? undefined
			: saveRelease( source, scratch, release, json );
		result = { json, record };
	} finally {
		removeExitListener();
		cleanup();
	}
	return result;
}

if ( import.meta.main ) {
	try {
		await main();
	} catch ( error ) {
		process.stderr.write(
			( error instanceof Error ? error.message : String( error ) ) + '\n'
		);
		process.exitCode = 1;
	}
}
