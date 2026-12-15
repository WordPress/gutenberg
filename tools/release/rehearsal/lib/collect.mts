/**
 * Collects the final Git and registry state of a scenario and checks it
 * against the release contract.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { run } from './exec.mts';
import { describeCommit, describeTag, diffRefs, git } from './git-remote.mts';
import { summarizePackageTarball } from './tarball.mts';

const UNKNOWN_BRANCH_COMMIT_LIMIT = 100;

/**
 * Collects scenario state.
 *
 * @param {Object} options             Options.
 * @param {string} options.remoteDir   Remote directory.
 * @param {Map}    options.before      Remote refs before the first step.
 * @param {Map}    options.after       Remote refs after the last step.
 * @param {Object} options.registry    Registry fixture.
 * @param {string} options.registryDir Registry state directory.
 * @param {string} options.scenarioDir Scenario output directory.
 * @param {Object} options.env         Environment.
 *
 * @return {Promise<Object>} State.
 */
export async function collectState( {
	remoteDir,
	before,
	after,
	registry,
	registryDir,
	scenarioDir,
	env,
} ) {
	const refChanges = diffRefs( before, after );
	const tags = [];
	for ( const change of refChanges.created ) {
		if ( change.ref.startsWith( 'refs/tags/' ) ) {
			tags.push( {
				tag: change.ref.slice( 'refs/tags/'.length ),
				commit: change.commit,
				...( await describeTag( remoteDir, change.ref, env ) ),
			} );
		}
	}
	const preparedCommits = [ ...new Set( tags.map( ( t ) => t.commit ) ) ];

	const branchCommits = Object.create( null );
	const truncatedBranches = [];
	for ( const change of [ ...refChanges.created, ...refChanges.updated ] ) {
		if ( ! change.ref.startsWith( 'refs/heads/' ) ) {
			continue;
		}
		const branch = change.ref.slice( 'refs/heads/'.length );
		const stagingBase = /^publish-npm-packages\/(wp\/\d+\.\d+)$/.exec(
			branch
		)?.[ 1 ];
		const base =
			change.from ??
			( stagingBase &&
				before.get( `refs/heads/${ stagingBase }` )?.object );
		const options = { cwd: remoteDir, env };
		const args = [ '--git-dir', remoteDir, 'rev-list', '--reverse' ];
		let revisions;
		if ( base ) {
			revisions = await git(
				[ ...args, `${ base }..${ change.object }` ],
				options
			);
		} else {
			const existingBranches = [ ...before ]
				.filter( ( [ ref ] ) => ref.startsWith( 'refs/heads/' ) )
				.map( ( [ , { object } ] ) => `^${ object }` );
			revisions = await git(
				[
					...args,
					`--max-count=${ UNKNOWN_BRANCH_COMMIT_LIMIT + 1 }`,
					'--stdin',
				],
				{
					...options,
					input:
						[ change.object, ...existingBranches ].join( '\n' ) +
						'\n',
				}
			);
		}
		const shas = revisions.split( '\n' ).filter( Boolean );
		if ( ! base && shas.length > UNKNOWN_BRANCH_COMMIT_LIMIT ) {
			truncatedBranches.push( branch );
			shas.shift();
		}
		branchCommits[ branch ] = [];
		for ( const sha of shas ) {
			branchCommits[ branch ].push(
				await describeCommit( remoteDir, sha, env )
			);
		}
	}

	const artifactsDir = path.join( scenarioDir, 'artifacts' );
	fs.mkdirSync( artifactsDir, { recursive: true } );
	const artifacts = registry.uploads.map( ( upload ) => {
		const summary = summarizePackageTarball(
			fs.readFileSync( path.join( registryDir, upload.tarball ) )
		);
		const file = path.join(
			artifactsDir,
			`${ encodeURIComponent( `${ upload.name }@${ upload.version }` ) }.json`
		);
		const json = JSON.stringify( summary, null, '\t' );
		fs.writeFileSync( file, json );
		return {
			name: upload.name,
			version: upload.version,
			files: summary.files.length,
			unpackedSize: summary.files.reduce( ( sum, f ) => sum + f.size, 0 ),
			digest: crypto
				.createHash( 'sha256' )
				.update( json )
				.digest( 'hex' ),
			summary: path.relative( scenarioDir, file ),
		};
	} );

	return {
		refChanges: {
			created: refChanges.created.filter(
				( { ref } ) => ! ref.startsWith( 'refs/tags/' )
			),
			createdTagCount: tags.length,
			updated: refChanges.updated,
			deleted: refChanges.deleted,
		},
		leftoverPreparedRefs: [ ...after.keys() ].filter( ( ref ) =>
			ref.startsWith( 'refs/npm-release/' )
		),
		tags: tags.sort( ( a, b ) => a.tag.localeCompare( b.tag ) ),
		preparedCommits,
		branchCommits,
		truncatedBranches,
		uploads: registry.uploads,
		artifacts,
		registryState: registry.localState(),
		registryRequests: summarizeRequests( registry.requests ),
		snapshotMisses: registry.snapshotMisses.length,
	};
}

/**
 * Counts registry requests by method, status and note.
 *
 * @param {Array<Object>} requests Request log.
 *
 * @return {Object<string, number>} Counts.
 */
function summarizeRequests( requests ) {
	const counts = {};
	for ( const { method, status, note, fault } of requests ) {
		const kind = note?.startsWith( 'publish ' )
			? 'publish'
			: note?.replace( / .*/, '' );
		const key = [ method, status, kind, fault ]
			.filter( Boolean )
			.join( ' ' );
		counts[ key ] = ( counts[ key ] ?? 0 ) + 1;
	}
	return counts;
}

/**
 * Checks a completed release against the release contract.
 *
 * @param {Object}  options                     Options.
 * @param {Object}  options.state               Collected state.
 * @param {Object}  options.release             Release route settings.
 * @param {string}  options.remoteDir           Remote directory.
 * @param {Object}  options.env                 Environment.
 * @param {?string} options.pluginReleaseBranch Plugin release branch for stable releases.
 *
 * @return {Promise<Array<{name: string, pass: boolean, detail?: string}>>} Results.
 */
export async function contractChecks( {
	state,
	release,
	remoteDir,
	env,
	pluginReleaseBranch,
} ) {
	const { tags, uploads, registryState, preparedCommits } = state;
	const tagSet = new Set( tags.map( ( { tag } ) => tag ) );
	const uploadSet = new Set(
		uploads.map( ( { name, version } ) => `${ name }@${ version }` )
	);
	const [ prepared ] = preparedCommits;
	const results = [];
	const add = ( name, pass, detail ) =>
		results.push( {
			name,
			pass: Boolean( pass ),
			...( detail && { detail } ),
		} );
	const list = ( items ) =>
		items.length > 5
			? `${ items.slice( 0, 5 ).join( ', ' ) } and ${ items.length - 5 } more`
			: items.join( ', ' );

	add(
		'all package tags point to one version commit',
		preparedCommits.length === 1,
		preparedCommits.length === 1
			? null
			: `${ preparedCommits.length } commits`
	);
	const untagged = [ ...uploadSet ].filter( ( id ) => ! tagSet.has( id ) );
	add(
		'every uploaded version has a pushed package tag',
		untagged.length === 0,
		untagged.length ? `untagged: ${ list( untagged ) }` : null
	);
	const missing = [ ...tagSet ].filter( ( id ) => ! uploadSet.has( id ) );
	add(
		'every pushed package tag has an uploaded version',
		missing.length === 0,
		missing.length ? `not uploaded: ${ list( missing ) }` : null
	);
	const wrongHead = uploads.filter( ( u ) => u.gitHead !== prepared );
	add(
		'every upload records the version commit as gitHead',
		wrongHead.length === 0,
		wrongHead.length
			? list(
					wrongHead.map(
						( u ) => `${ u.name }@${ u.version }=${ u.gitHead }`
					)
				)
			: null
	);
	const wrongTag = uploads.filter(
		( u ) =>
			registryState[ u.name ]?.distTags[ release.distTag ] !== u.version
	);
	add(
		`the ${ release.distTag } dist-tag points at every uploaded version`,
		wrongTag.length === 0,
		wrongTag.length
			? list( wrongTag.map( ( u ) => `${ u.name }@${ u.version }` ) )
			: null
	);
	add(
		`${ release.releaseBranch } contains the version commit`,
		prepared &&
			( await isAncestor(
				remoteDir,
				prepared,
				release.releaseBranch,
				env
			) )
	);
	add(
		'no prepared release refs remain',
		state.leftoverPreparedRefs.length === 0,
		state.leftoverPreparedRefs.length
			? list( state.leftoverPreparedRefs )
			: null
	);
	const backportBranches = {
		latest: [ 'trunk', pluginReleaseBranch ],
		bugfix: [ 'trunk' ],
	}[ release.route ];
	for ( const branch of backportBranches ?? [] ) {
		const received = ( state.branchCommits[ branch ] ?? [] ).some(
			( { message } ) => message.startsWith( 'chore(release): publish' )
		);
		add( `${ branch } received the version commit backport`, received );
	}
	return results;
}

/**
 * Reports whether a commit is an ancestor of a branch in a repository.
 *
 * @param {string} dir    Repository directory.
 * @param {string} commit Commit.
 * @param {string} branch Branch.
 * @param {Object} env    Environment.
 *
 * @return {Promise<boolean>} Whether the branch contains the commit.
 */
async function isAncestor( dir, commit, branch, env ) {
	const result = await run(
		'git',
		[
			'--git-dir',
			dir,
			'merge-base',
			'--is-ancestor',
			commit,
			`refs/heads/${ branch }`,
		],
		{ cwd: dir, env, check: false }
	);
	return result.code === 0;
}
