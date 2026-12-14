/**
 * The bare Git remote and checkouts used by a rehearsal.
 *
 * The remote borrows objects from the source repository through Git
 * alternates, so seeding it copies no objects and never writes to the source.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from './exec.mts';

const HOOK_SCRIPT = fileURLToPath(
	new URL( './pre-receive.mts', import.meta.url )
);

export const RELEASE_IDENTITY = {
	name: 'Gutenberg Repository Automation',
	email: 'gutenberg@wordpress.org',
};

/**
 * Runs Git and returns trimmed stdout.
 *
 * @param {string[]} args    Arguments.
 * @param {Object}   options Options passed to `run`.
 *
 * @return {Promise<string>} Output.
 */
export async function git( args, options ) {
	return ( await run( 'git', args, options ) ).stdout.trim();
}

/**
 * Creates the bare remote and seeds its refs.
 *
 * @param {Object}                 options             Options.
 * @param {string}                 options.dir         Remote directory.
 * @param {string}                 options.sourceRepo  Source repository working directory.
 * @param {Object<string, string>} options.branches    Branch name to commit.
 * @param {boolean}                options.includeTags Copy the source repository's tags created at or before `asOf`.
 * @param {string}                 options.asOf        ISO time.
 * @param {string}                 options.nodePath    Node.js binary for the pre-receive hook.
 * @param {Object}                 options.env         Environment.
 */
export async function createRemote( {
	dir,
	sourceRepo,
	branches,
	includeTags,
	asOf,
	nodePath,
	env,
} ) {
	const options = { cwd: sourceRepo, env };
	const commonDir = path.resolve(
		sourceRepo,
		await git( [ 'rev-parse', '--git-common-dir' ], options )
	);
	await git( [ 'init', '--bare', '--initial-branch=trunk', dir ], options );
	fs.writeFileSync(
		path.join( dir, 'objects', 'info', 'alternates' ),
		path.join( commonDir, 'objects' ) + '\n'
	);
	const updates = Object.entries( branches ).map(
		( [ name, sha ] ) => `create refs/heads/${ name } ${ sha }`
	);
	if ( includeTags ) {
		const asOfSeconds = Date.parse( asOf ) / 1000;
		const tags = await git(
			[
				'for-each-ref',
				'--format=%(objectname) %(refname) %(creatordate:unix)',
				'refs/tags',
			],
			options
		);
		for ( const line of tags.split( '\n' ).filter( Boolean ) ) {
			const [ sha, ref, created ] = line.split( ' ' );
			if ( Number( created ) <= asOfSeconds ) {
				updates.push( `create ${ ref } ${ sha }` );
			}
		}
	}
	await run( 'git', [ '--git-dir', dir, 'update-ref', '--stdin' ], {
		...options,
		input: updates.join( '\n' ) + '\n',
	} );
	fs.writeFileSync(
		path.join( dir, 'hooks', 'pre-receive' ),
		`#!/bin/sh\nexec "${ nodePath }" "${ HOOK_SCRIPT }"\n`,
		{ mode: 0o755 }
	);
	setPushRules( dir, [] );
}

/**
 * Replaces the remote's push rejection rules.
 *
 * @param {string}        dir   Remote directory.
 * @param {Array<Object>} rules Rules, as `pre-receive.mts` describes.
 */
export function setPushRules( dir, rules ) {
	fs.writeFileSync(
		path.join( dir, 'rehearsal-push-rules.json' ),
		JSON.stringify( rules, null, '\t' )
	);
}

/**
 * Reads the remote's push log.
 *
 * @param {string} dir Remote directory.
 *
 * @return {Array<Object>} Ref updates in push order.
 */
export function readPushLog( dir ) {
	const file = path.join( dir, 'rehearsal-pushes.jsonl' );
	return fs.existsSync( file )
		? fs
				.readFileSync( file, 'utf8' )
				.split( '\n' )
				.filter( Boolean )
				.map( ( line ) => JSON.parse( line ) )
		: [];
}

/**
 * Lists refs with their object and, for annotated tags, peeled commit.
 *
 * @param {string} dir Repository directory.
 * @param {Object} env Environment.
 *
 * @return {Promise<Map<string, {object: string, commit: string, type: string}>>} Refs.
 */
export async function listRefs( dir, env ) {
	const output = await git(
		[
			'--git-dir',
			dir,
			'for-each-ref',
			'--format=%(refname) %(objectname) %(objecttype) %(*objectname)',
		],
		{ cwd: dir, env }
	);
	const refs = new Map();
	for ( const line of output.split( '\n' ).filter( Boolean ) ) {
		const [ ref, object, type, peeled ] = line.split( ' ' );
		refs.set( ref, { object, type, commit: peeled || object } );
	}
	return refs;
}

/**
 * Lists the public package names on a publishing branch before versioning.
 *
 * @param {string} dir    Repository directory.
 * @param {string} commit Starting commit.
 * @param {Object} env    Environment.
 *
 * @return {Promise<string[]>} Public package names.
 */
export async function listPublicPackageNames( dir, commit, env ) {
	const options = { cwd: dir, env: { ...env, GIT_DIR: dir } };
	const manifests = await git(
		[ 'ls-tree', '-r', '-z', '--name-only', commit, '--', 'packages' ],
		options
	);
	const names = [];
	for ( const file of manifests.split( '\0' ) ) {
		if ( ! /^packages\/[^/]+\/package\.json$/.test( file ) ) {
			continue;
		}
		const manifest = JSON.parse(
			await git(
				[ 'cat-file', 'blob', `${ commit }:${ file }` ],
				options
			)
		);
		if ( manifest.private !== true ) {
			names.push( manifest.name );
		}
	}
	return names;
}

/**
 * Compares two ref listings.
 *
 * @param {Map} before Refs before.
 * @param {Map} after  Refs after.
 *
 * @return {{created: Array, updated: Array, deleted: Array}} Differences, sorted by ref.
 */
export function diffRefs( before, after ) {
	const created = [];
	const updated = [];
	const deleted = [];
	for ( const [ ref, value ] of after ) {
		const previous = before.get( ref );
		if ( ! previous ) {
			created.push( { ref, ...value } );
		} else if ( previous.object !== value.object ) {
			updated.push( { ref, from: previous.object, ...value } );
		}
	}
	for ( const [ ref, value ] of before ) {
		if ( ! after.has( ref ) ) {
			deleted.push( { ref, ...value } );
		}
	}
	const byRef = ( a, b ) => a.ref.localeCompare( b.ref );
	return {
		created: created.sort( byRef ),
		updated: updated.sort( byRef ),
		deleted: deleted.sort( byRef ),
	};
}

/**
 * Commits file edits to a remote branch without a working tree.
 *
 * @param {Object}                                                        options         Options.
 * @param {string}                                                        options.dir     Remote directory.
 * @param {string}                                                        options.branch  Branch name.
 * @param {Array<{path: string, transform: (content: string) => string}>} options.edits   Edits; `transform` maps old content to new content.
 * @param {string}                                                        options.message Commit message.
 * @param {string}                                                        options.date    Author and committer date.
 * @param {Object}                                                        options.env     Environment.
 * @param {string}                                                        options.tmpDir  Scratch directory for the index.
 *
 * @return {Promise<string>} Commit SHA.
 */
export async function commitToRemoteBranch( {
	dir,
	branch,
	edits,
	message,
	date,
	env,
	tmpDir,
} ) {
	const index = path.join( tmpDir, `index-${ process.pid }-${ Date.now() }` );
	const options = {
		cwd: dir,
		env: {
			...env,
			GIT_DIR: dir,
			GIT_INDEX_FILE: index,
			GIT_AUTHOR_NAME: 'Release Rehearsal',
			GIT_AUTHOR_EMAIL: 'rehearsal@example.invalid',
			GIT_AUTHOR_DATE: date,
			GIT_COMMITTER_NAME: 'Release Rehearsal',
			GIT_COMMITTER_EMAIL: 'rehearsal@example.invalid',
			GIT_COMMITTER_DATE: date,
		},
	};
	const parent = await git(
		[ 'rev-parse', `refs/heads/${ branch }` ],
		options
	);
	await git( [ 'read-tree', parent ], options );
	for ( const edit of edits ) {
		const [ mode ] = (
			await git( [ 'ls-tree', parent, '--', edit.path ], options )
		).split( /\s+/ );
		const { stdout: content } = await run(
			'git',
			[ 'cat-file', 'blob', `${ parent }:${ edit.path }` ],
			options
		);
		const blob = (
			await run( 'git', [ 'hash-object', '-w', '--stdin' ], {
				...options,
				input: edit.transform( content ),
			} )
		).stdout.trim();
		await git(
			[
				'update-index',
				'--cacheinfo',
				`${ mode },${ blob },${ edit.path }`,
			],
			options
		);
	}
	const tree = await git( [ 'write-tree' ], options );
	const commit = await git(
		[ 'commit-tree', tree, '-p', parent, '-m', message ],
		options
	);
	await git(
		[ 'update-ref', `refs/heads/${ branch }`, commit, parent ],
		options
	);
	fs.rmSync( index, { force: true } );
	return commit;
}

/**
 * Creates a checkout the way actions/checkout does for a branch ref.
 *
 * @param {Object} options            Options.
 * @param {string} options.remoteDir  Remote directory.
 * @param {string} options.dir        Checkout directory.
 * @param {string} options.ref        Branch name.
 * @param {number} options.depth      Fetch depth.
 * @param {Object} options.env        Environment.
 * @param {string} options.logFile    Log file.
 * @param {Array}  options.transcript Command transcript.
 */
export async function checkoutLikeActions( {
	remoteDir,
	dir,
	ref,
	depth,
	env,
	logFile,
	transcript,
} ) {
	fs.mkdirSync( dir, { recursive: true } );
	const options = { cwd: dir, env, logFile, transcript };
	await git( [ 'init' ], options );
	await git(
		[ 'remote', 'add', 'origin', `file://${ remoteDir }` ],
		options
	);
	await git( [ 'config', '--local', 'gc.auto', '0' ], options );
	await git(
		[
			'-c',
			'protocol.version=2',
			'fetch',
			'--no-tags',
			'--prune',
			'--no-recurse-submodules',
			`--depth=${ depth }`,
			'origin',
			`+refs/heads/${ ref }:refs/remotes/origin/${ ref }`,
		],
		options
	);
	await git(
		[ 'checkout', '--force', '-B', ref, `refs/remotes/origin/${ ref }` ],
		options
	);
	await git( [ 'config', 'user.name', RELEASE_IDENTITY.name ], options );
	await git( [ 'config', 'user.email', RELEASE_IDENTITY.email ], options );
}

/**
 * Describes a commit for the report.
 *
 * @param {string} dir Repository directory.
 * @param {string} sha Commit.
 * @param {Object} env Environment.
 *
 * @return {Promise<Object>} Commit summary with changed files and blob names.
 */
export async function describeCommit( dir, sha, env ) {
	const options = { cwd: dir, env: { ...env, GIT_DIR: dir } };
	const [ header, ...rest ] = (
		await git(
			[
				'show',
				'--no-patch',
				'--format=%H%x00%P%x00%an <%ae>%x00%aI%x00%cn <%ce>%x00%cI%x00%B',
				sha,
			],
			options
		)
	).split( '\n' );
	const [
		commit,
		parents,
		author,
		authorDate,
		committer,
		commitDate,
		subject,
	] = header.split( '\0' );
	const files = (
		await git(
			[ 'diff-tree', '-r', '--no-commit-id', '--no-renames', sha ],
			options
		)
	)
		.split( '\n' )
		.filter( Boolean )
		.map( ( line ) => {
			const [ meta, file ] = line.split( '\t' );
			const [ , , , blob, status ] = meta.split( ' ' );
			return { path: file, status, blob };
		} );
	return {
		commit,
		parents: parents.split( ' ' ).filter( Boolean ),
		author,
		authorDate,
		committer,
		commitDate,
		message: [ subject, ...rest ].join( '\n' ).trim(),
		tree: await git( [ 'rev-parse', `${ sha }^{tree}` ], options ),
		files,
	};
}

/**
 * Describes an annotated or lightweight tag.
 *
 * @param {string} dir Repository directory.
 * @param {string} ref Tag ref.
 * @param {Object} env Environment.
 *
 * @return {Promise<Object>} Tag summary.
 */
export async function describeTag( dir, ref, env ) {
	const options = { cwd: dir, env: { ...env, GIT_DIR: dir } };
	const type = await git( [ 'cat-file', '-t', ref ], options );
	if ( type !== 'tag' ) {
		return { annotated: false, message: null, tagger: null };
	}
	const raw = await git( [ 'cat-file', 'tag', ref ], options );
	const [ headers, ...body ] = raw.split( '\n\n' );
	const tagger = /^tagger (.*)$/m.exec( headers )?.[ 1 ] ?? null;
	return { annotated: true, tagger, message: body.join( '\n\n' ).trim() };
}
