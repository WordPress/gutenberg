import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { dump, load } from 'js-yaml';
import { loadUnreleasedFragments } from './preview.ts';

/**
 * Looks up a merged Gutenberg PR associated with a commit. An exact merge
 * SHA takes precedence when GitHub associates more than one PR with a commit.
 *
 * @param commit Commit SHA from the fragment's history.
 */
function findMergedPullRequest( commit: string ): number | undefined {
	const response: unknown = JSON.parse(
		execFileSync(
			'gh',
			[
				'api',
				'--paginate',
				'--slurp',
				`repos/WordPress/gutenberg/commits/${ commit }/pulls`,
			],
			{ encoding: 'utf8', stdio: [ 'ignore', 'pipe', 'pipe' ] }
		)
	);
	if ( ! Array.isArray( response ) || ! response.every( Array.isArray ) ) {
		throw new Error(
			'GitHub returned an unexpected list of pull requests.'
		);
	}
	const merged = new Set< number >();
	const exact = new Set< number >();
	for ( const pr of response.flat() ) {
		if (
			! pr ||
			! Number.isSafeInteger( pr.number ) ||
			pr.number < 1 ||
			( pr.merged_at !== null && typeof pr.merged_at !== 'string' ) ||
			( pr.merge_commit_sha !== null &&
				typeof pr.merge_commit_sha !== 'string' )
		) {
			throw new Error(
				'GitHub returned unexpected pull request metadata.'
			);
		}
		if ( pr.merged_at ) {
			merged.add( pr.number );
			if ( pr.merge_commit_sha === commit ) {
				exact.add( pr.number );
			}
		}
	}
	const candidates = exact.size ? exact : merged;
	return candidates.size === 1 ? candidates.values().next().value : undefined;
}

/**
 * Fills missing PR metadata before batching. Use the history of the branch
 * supplying the files, rather than the npm branch's synthetic sync commit.
 *
 * @param projects        Packages being batched.
 * @param sourceBranch    Remote branch supplying the changelog files.
 * @param repoRoot        Release checkout.
 * @param findPullRequest Merged PR lookup, injectable for tests.
 */
export function attributeUnreleasedFragments(
	projects: ReadonlySet< string >,
	sourceBranch: string,
	repoRoot: string,
	findPullRequest = findMergedPullRequest
) {
	const pending = loadUnreleasedFragments( repoRoot ).filter(
		( fragment ) =>
			projects.has( fragment.project ) && ! fragment.custom?.PR
	);
	if ( ! pending.length ) {
		return [];
	}

	const git = ( ...args: string[] ) =>
		execFileSync( 'git', args, {
			cwd: repoRoot,
			encoding: 'utf8',
			stdio: [ 'ignore', 'pipe', 'pipe' ],
		} ).trim();
	// Keep using the source tip that supplied the snapshot if fetching history
	// also advances the remote-tracking branch.
	const sourceTip = git(
		'rev-parse',
		'--verify',
		`refs/remotes/origin/${ sourceBranch }^{commit}`
	);
	const branches = [ ...new Set( [ sourceBranch, 'trunk' ] ) ];
	if ( git( 'rev-parse', '--is-shallow-repository' ) === 'true' ) {
		git(
			'fetch',
			'--no-tags',
			'--unshallow',
			'origin',
			...branches.map(
				( branch ) =>
					`+refs/heads/${ branch }:refs/remotes/origin/${ branch }`
			)
		);
	}
	const refs =
		sourceBranch === 'trunk'
			? [ sourceTip ]
			: [
					sourceTip,
					git(
						'rev-parse',
						'--verify',
						'refs/remotes/origin/trunk^{commit}'
					),
				];
	if ( git( 'rev-parse', '--is-shallow-repository' ) === 'true' ) {
		// Fetching the source branches can leave unrelated shallow tips behind.
		const shallow = new Set(
			readFileSync(
				git(
					'rev-parse',
					'--path-format=absolute',
					'--git-path',
					'shallow'
				),
				'utf8'
			)
				.trim()
				.split( '\n' )
		);
		const roots = git(
			'rev-list',
			'--first-parent',
			'--max-parents=0',
			...refs
		).split( '\n' );
		if ( roots.some( ( root ) => shallow.has( root ) ) ) {
			throw new Error(
				'Changelog attribution needs complete Git history for the release source and trunk. Unshallow the release checkout and retry.'
			);
		}
	}
	const pullRequests = new Map< string, number | undefined >();
	const writes = new Map< string, string >();
	const unresolved = [];
	for ( const { filePath } of pending ) {
		const file = relative( repoRoot, filePath ).split( sep ).join( '/' );
		let pr;
		for ( const ref of refs ) {
			// Search history, since batching may have removed the file from trunk.
			const commit = git(
				'--literal-pathspecs',
				'log',
				'--first-parent',
				'--diff-filter=A',
				'--format=%H',
				ref,
				'--',
				file
			);
			if ( ! commit || commit.includes( '\n' ) ) {
				continue;
			}
			if ( ! pullRequests.has( commit ) ) {
				try {
					pullRequests.set( commit, findPullRequest( commit ) );
				} catch ( error ) {
					throw new Error(
						`${ file }: could not look up the pull request for ${ commit }: ${ error instanceof Error ? error.message : String( error ) }`,
						{ cause: error }
					);
				}
			}
			pr = pullRequests.get( commit );
			if ( pr ) {
				break;
			}
		}
		if ( ! pr ) {
			unresolved.push( file );
			continue;
		}
		const data = load( readFileSync( filePath, 'utf8' ) ) as {
			custom?: Record< string, unknown >;
		};
		writes.set(
			filePath,
			dump( { ...data, custom: { ...data.custom, PR: String( pr ) } } )
		);
	}

	// Finish lookup for every package before changing any release inputs.
	for ( const [ filePath, content ] of writes ) {
		writeFileSync( filePath, content );
	}
	return unresolved;
}
