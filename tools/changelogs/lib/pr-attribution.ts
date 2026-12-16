import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { dump, load } from 'js-yaml';
import { loadUnreleasedFragments } from './preview.ts';
import { fragmentSchema } from './validate.ts';

/**
 * Retrieves the pages of PRs associated with a Gutenberg commit.
 *
 * @param commit Commit SHA from the fragment's history.
 */
function fetchPullRequests( commit: string ): unknown {
	// The GitHub CLI needs its own read-only token, never the npm token.
	const env = { ...process.env };
	delete env.NODE_AUTH_TOKEN;
	return JSON.parse(
		execFileSync(
			'gh',
			[
				'api',
				'--hostname',
				'github.com',
				'--paginate',
				'--slurp',
				`repos/WordPress/gutenberg/commits/${ commit }/pulls`,
			],
			{ encoding: 'utf8', stdio: [ 'ignore', 'pipe', 'pipe' ], env }
		)
	);
}

/**
 * Prefer an exact merge SHA when GitHub associates several PRs with a commit.
 *
 * @param commit   Commit SHA from the fragment's history.
 * @param response Pages returned by the GitHub CLI.
 */
function selectMergedPullRequest(
	commit: string,
	response: unknown
): number | undefined {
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
 * @param projects   Packages being batched.
 * @param sourceTip  Commit supplying the changelog files.
 * @param repoRoot   Release checkout.
 * @param fetchPages Fetch the associated pull requests from GitHub.
 */
export function attributeUnreleasedFragments(
	projects: ReadonlySet< string >,
	sourceTip: string,
	repoRoot: string,
	fetchPages = fetchPullRequests
) {
	const files = loadUnreleasedFragments( repoRoot )
		.filter(
			( fragment ) =>
				projects.has( fragment.project ) && ! fragment.custom?.PR
		)
		.map( ( { filePath } ) =>
			relative( repoRoot, filePath ).split( sep ).join( '/' )
		);
	if ( ! files.length ) {
		return [];
	}

	const git = ( ...args: string[] ) =>
		execFileSync( 'git', args, {
			cwd: repoRoot,
			encoding: 'utf8',
			stdio: [ 'ignore', 'pipe', 'pipe' ],
		} ).trim();
	// Never attribute a fragment to a shallow boundary or to a later tip
	// that appeared while preparing the release.
	if ( git( 'rev-parse', '--is-shallow-repository' ) === 'true' ) {
		git(
			'fetch',
			'--no-tags',
			'--unshallow',
			'origin',
			sourceTip,
			'refs/heads/trunk:refs/remotes/origin/trunk'
		);
		if ( git( 'rev-parse', '--is-shallow-repository' ) === 'true' ) {
			throw new Error(
				'Changelog attribution needs complete Git history. Unshallow the release checkout and retry.'
			);
		}
	}
	const refs = new Set( [
		sourceTip,
		git( 'rev-parse', '--verify', 'refs/remotes/origin/trunk^{commit}' ),
	] );

	// Walk each branch once. Trunk may have already batched and removed a
	// backported fragment, so search for additions even on deleted paths.
	const histories = Array.from( refs, ( ref ) => {
		const log = git(
			'--literal-pathspecs',
			'log',
			'--first-parent',
			'--diff-filter=A',
			'--no-renames',
			'--name-only',
			'-z',
			'--pretty=format:%H%x00',
			ref,
			'--',
			...files
		);
		const additions = new Map< string, string | undefined >();
		if ( log ) {
			// Git separates paths with NUL and commits with two NULs.
			for ( const entry of log.slice( 0, -1 ).split( '\0\0' ) ) {
				const [ commit, paths ] = entry.split( '\0\n' );
				for ( const file of paths.split( '\0' ) ) {
					// The newest addition on the source restored the pending
					// note. A reused path on a different branch is ambiguous.
					if ( ! additions.has( file ) ) {
						additions.set( file, commit );
					} else if ( ref !== sourceTip ) {
						additions.set( file, undefined );
					}
				}
			}
		}
		return additions;
	} );
	const pullRequests = new Map< string, number | undefined >();
	const writes = new Map< string, string >();
	const unresolved = [];
	for ( const file of files ) {
		let pr;
		for ( const history of histories ) {
			const commit = history.get( file );
			if ( ! commit ) {
				continue;
			}
			if ( ! pullRequests.has( commit ) ) {
				try {
					pullRequests.set(
						commit,
						selectMergedPullRequest( commit, fetchPages( commit ) )
					);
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
		const filePath = join( repoRoot, file );
		const data = load( readFileSync( filePath, 'utf8' ), {
			schema: fragmentSchema,
		} ) as {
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
