import readline from 'readline';
import { spawnSync, type SpawnSyncOptions } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { gte } from 'semver';

interface SearchItem {
	id: number;
	number: number;
	title: string;
	pull_request?: { merged_at: string | null };
}

interface PullRequest {
	number: number;
	title: string;
	mergeCommitHash: string;
	/** Why the last attempt to cherry-pick it failed. */
	error?: string;
}

interface CherryPickedPullRequest extends PullRequest {
	cherryPickHash: string;
}

const REPO = 'WordPress/gutenberg';
const { values, positionals } = parseArgs( {
	options: {
		'dry-run': {
			type: 'boolean',
			default: false,
		},
	},
	allowPositionals: true,
	strict: false,
} );
const DRY_RUN = values[ 'dry-run' ];
const LABEL = positionals[ 0 ] || 'Backport to WP Beta/RC';
const BACKPORT_COMPLETED_LABEL = 'Backported to WP Core';
const BRANCH = getCurrentBranch();
// Earlier versions query the sunset Projects (classic) API and always fail on
// `gh pr edit`.
// See https://github.com/cli/cli/pull/10942.
const MINIMUM_GH_VERSION = '2.73.0';
const GITHUB_CLI_AVAILABLE = spawnSync( 'gh', [ 'auth', 'status' ] )
	?.stdout?.toString()
	.includes( '✓ Logged in to github.com' );
const GITHUB_CLI_VERSION = getGhVersion();
const GITHUB_CLI_SUPPORTED = isGhVersionSupported( GITHUB_CLI_VERSION );

/**
 * The main function of this script. It:
 * * Confirms with the developer the current branch aligns with the expectations
 * * Gets local branches in sync with the remote ones
 * * Requests the list of PRs to cherry-pick from GitHub API (closed, label=`Backport to WP Beta/RC`)
 * * Runs `git cherry-pick {commitHash}` for each PR
 * * It keeps track of the failed cherry-picks and then retries them
 * * Retrying keeps going as long as at least one cherry-pick succeeds
 * * Pushes the local branch to `origin`
 * * Uses the [`gh` console utility](https://cli.github.com/) to comment on the remote PRs and remove the labels
 * * Reports the results
 */
async function main() {
	if ( ! GITHUB_CLI_AVAILABLE ) {
		console.error(
			'GitHub CLI is not setup. Install the `gh` utility from https://cli.github.com/ ' +
				'and log in with `gh auth login`.'
		);
		process.exit( 1 );
	}
	if ( ! GITHUB_CLI_SUPPORTED ) {
		console.error(
			`GitHub CLI ${ GITHUB_CLI_VERSION } is too old. Upgrade to ${ MINIMUM_GH_VERSION } or newer.`
		);
		process.exit( 1 );
	}
	console.log( `Label: "${ LABEL }"` );
	console.log( `Dry run: ${ DRY_RUN }` );
	console.log( '' );
	console.log( `You are on branch "${ BRANCH }".` );
	console.log( `This script will:` );
	console.log(
		`• Cherry-pick the merged PRs labeled as "${ LABEL }" to this branch`
	);
	console.log( `• Ask whether you want to push this branch` );
	console.log( `• Comment on each PR` );
	console.log( `• Remove the label from each PR` );
	console.log(
		`The last two actions will be performed USING YOUR GITHUB ACCOUNT that`
	);
	console.log( `you've linked to your GitHub CLI (gh command)` );
	console.log( `` );
	await promptDoYouWantToProceed();

	// Captured before pulling, so a dry run can restore the branch exactly.
	const headBeforeRun = cli( 'git', [ 'rev-parse', 'HEAD' ] );

	console.log( `$ git pull origin ${ BRANCH } --rebase...` );
	cli( 'git', [ 'pull', 'origin', BRANCH, '--rebase' ], true );

	console.log( `$ git fetch origin trunk...` );
	cli( 'git', [ 'fetch', 'origin', 'trunk' ], true );

	const PRs = await fetchPRs();
	console.log( 'Trying to cherry-pick one by one...' );
	const [ successes, failures ] = cherryPickAll( PRs );
	console.log( 'Cherry-picking finished!' );

	if ( DRY_RUN ) {
		console.log(
			'Dry run: resetting branch to original HEAD, no commits will be kept.'
		);
		cli( 'git', [ 'reset', '--hard', headBeforeRun ] );
	}

	reportSummaryNextSteps( successes, failures );

	if ( successes.length ) {
		if ( DRY_RUN ) {
			console.log(
				'Dry run: skipping push, comments, and label removal.'
			);
			console.log( 'PRs that would be cherry-picked:' );
			successes.forEach( ( PR ) =>
				console.log( indent( prToString( PR, false ) ) )
			);
		} else {
			console.log( `About to push to origin/${ BRANCH }` );
			await promptDoYouWantToProceed();
			cli( 'git', [ 'push', 'origin', BRANCH ] );

			console.log( `Commenting and removing labels...` );
			successes.forEach( GHcommentAndRemoveLabel );
		}
	}
	if ( failures.length ) {
		console.log( 'PRs that could not be cherry-picked automatically:' );
		failures.forEach( reportFailure );
	}
	console.log( `Done!` );
}

/**
 * Synchronously executes a CLI command and returns the result or throws an error on failure.
 *
 * @param command A command to execute.
 * @param args    CLI args.
 * @param pipe    If true, pipes the output to this process's stdout and stderr.
 * @return Command's output.
 */
function cli(
	command: string,
	args: ( string | number )[],
	pipe = false
): string {
	const pipeOptions = {
		cwd: process.cwd(),
		env: process.env,
		stdio: 'pipe',
		encoding: 'utf-8',
	};
	const result = spawnSync(
		command,
		// Node converts numbers to strings.
		args as string[],
		...( ( pipe ? [ pipeOptions ] : [] ) as [ SpawnSyncOptions? ] )
	);
	if ( result.status !== 0 ) {
		throw new Error( result.stderr?.toString()?.trim() );
	}
	return result.stdout.toString().trim();
}

/**
 * Retrieves the details of PR we want to cherry-pick from GitHub API.
 *
 * @return A list of relevant PR data objects.
 */
async function fetchPRs(): Promise< PullRequest[] > {
	const { items } = await GitHubFetch< { items: SearchItem[] } >(
		`/search/issues?per_page=100&q=is:pr state:closed sort:updated label:"${ LABEL }" repo:${ REPO }`
	);
	const PRs = items
		// eslint-disable-next-line camelcase
		.map( ( { id, number, title, pull_request } ) => ( {
			id,
			number,
			title,
			// eslint-disable-next-line camelcase
			pull_request,
		} ) )
		// eslint-disable-next-line camelcase
		.filter( ( { pull_request } ) => !! pull_request?.merged_at )
		.sort(
			( a, b ) =>
				new Date( a?.pull_request?.merged_at as string ).getTime() -
				new Date( b?.pull_request?.merged_at as string ).getTime()
		);

	console.log(
		'Found the following PRs to cherry-pick (sorted by closed date in ascending order): '
	);
	PRs.forEach( ( { number, title } ) =>
		console.log( indent( `#${ number } – ${ title }` ) )
	);
	console.log( 'Fetching commit IDs...' );

	const PRsWithMergeCommit: PullRequest[] = [];
	for ( const PR of PRs ) {
		const { merge_commit_sha: mergeCommitHash } = await GitHubFetch< {
			merge_commit_sha: string | null;
		} >( `/repos/${ REPO }/pulls/` + PR.number );
		PRsWithMergeCommit.push( {
			...PR,
			// A missing hash throws right below.
			mergeCommitHash: mergeCommitHash as string,
		} );
		if ( ! mergeCommitHash ) {
			throw new Error(
				`Cannot fetch the merge commit sha for ${ prToString( PR ) }`
			);
		}
	}

	console.log( 'Done!' );
	PRsWithMergeCommit.forEach( ( msg ) =>
		console.log( indent( `${ prToString( msg ) }` ) )
	);
	return PRsWithMergeCommit;
}

/**
 * A utility function for GET requesting GitHub API.
 *
 * @param path The API path to request.
 * @return Parsed response JSON.
 */
async function GitHubFetch< Response >( path: string ): Promise< Response > {
	const token = getGitHubAuthToken();
	const response = await fetch( 'https://api.github.com' + path, {
		headers: {
			Accept: 'application/vnd.github.v3+json',
			Authorization: `Bearer ${ token }`,
		},
	} );
	return ( await response.json() ) as Response;
}

/**
 * Retrieves the GitHub authentication token using `gh auth token`.
 *
 * @return The GitHub authentication token.
 */
function getGitHubAuthToken(): string {
	return cli( 'gh', [ 'auth', 'token' ] );
}

/**
 * Attempts to cherry-pick given PRs using `git` CLI command.
 *
 * Retries failed cherry-picks if any other PR got successfully cherry-picked
 * success since the last attempt.
 *
 * @param PRs The list of PRs to cherry-pick.
 * @param cwd The repository directory.
 * @return A two-tuple containing a list of successful cherry-picks and a list of failed ones.
 */
function cherryPickAll(
	PRs: PullRequest[],
	cwd = process.cwd()
): [ CherryPickedPullRequest[], PullRequest[] ] {
	let remainingPRs = [ ...PRs ];
	let i = 1;
	let allSuccesses: CherryPickedPullRequest[] = [];
	while ( remainingPRs.length ) {
		console.log( `Cherry-picking round ${ i++ }: ` );
		const [ successes, failures ] = cherryPickRound( remainingPRs, cwd );
		allSuccesses = [ ...allSuccesses, ...successes ];
		remainingPRs = failures;
		if ( ! successes.length ) {
			console.log(
				'Nothing merged cleanly in the last round, breaking.'
			);
			break;
		}
	}
	return [ allSuccesses, remainingPRs ];
}

/**
 * Attempts to cherry-pick given PRs using `git` CLI command.
 *
 * Processes every PR once.
 *
 * @param PRs The list of PRs to cherry-pick.
 * @param cwd The repository directory.
 * @return A two-tuple containing a list of successful cherry-picks and a list of failed ones.
 */
function cherryPickRound(
	PRs: PullRequest[],
	cwd: string
): [ CherryPickedPullRequest[], PullRequest[] ] {
	const stack = [ ...PRs ];
	const successes: CherryPickedPullRequest[] = [];
	const failures: PullRequest[] = [];
	while ( stack.length ) {
		const PR = stack.shift() as PullRequest;
		try {
			const cherryPickHash = cherryPickOne( PR.mergeCommitHash, cwd );
			successes.push( {
				...PR,
				cherryPickHash,
			} );
			console.log(
				indent(
					`✅  cherry-pick commit: ${ cherryPickHash }  for PR: ${ prToString(
						PR,
						false
					) }`
				)
			);
		} catch ( e ) {
			failures.push( {
				...PR,
				error: ( e as Error ).toString(),
			} );
			console.log( indent( `❌  ${ prToString( PR ) }` ) );
		}
	}
	return [ successes, failures ];
}

/**
 * Identity function
 *
 * @param x Input.
 * @return Input
 */
const identity = < T, >( x: T ): T => x;

/**
 * Formats a PR object in a human readable way.
 *
 * @param PR                  PR details.
 * @param PR.number
 * @param PR.mergeCommitHash
 * @param PR.title
 * @param withMergeCommitHash Should include the commit hash in the output?
 * @return Formatted text
 */
function prToString(
	{
		number,
		mergeCommitHash,
		title,
	}: Pick< PullRequest, 'number' | 'title' > & Partial< PullRequest >,
	withMergeCommitHash = true
): string {
	return [
		`#${ number }`,
		withMergeCommitHash ? mergeCommitHash?.substr( 0, 20 ) : '',
		`${ title?.substr( 0, 30 ) }${ title?.length > 30 ? '...' : '' }`,
	]
		.filter( identity )
		.join( ' – ' );
}

/**
 * Indents a block of text with {width} spaces
 *
 * @param text  The text to indent.
 * @param width Number of spaces to use.
 * @return Indented text.
 */
function indent( text: string, width = 3 ): string {
	const _indent = ' '.repeat( width );
	return text
		.split( '\n' )
		.map( ( line ) => _indent + line )
		.join( '\n' );
}

/**
 * Attempts to cherry-pick a given commit into the current branch,
 *
 * @param commit A commit hash.
 * @param cwd    The repository directory.
 * @return Branch name.
 */
function cherryPickOne( commit: string, cwd = process.cwd() ): string {
	const headBeforeCherryPick = spawnSync( 'git', [ 'rev-parse', 'HEAD' ], {
		cwd,
	} )
		.stdout.toString()
		.trim();
	const result = spawnSync( 'git', [ 'cherry-pick', commit ], { cwd } );
	if ( result.status !== 0 ) {
		spawnSync( 'git', [ 'cherry-pick', '--abort' ], { cwd } );

		const headAfterCleanup = spawnSync( 'git', [ 'rev-parse', 'HEAD' ], {
			cwd,
		} )
			.stdout.toString()
			.trim();
		const cherryPickState = spawnSync(
			'git',
			[ 'rev-parse', '--verify', '--quiet', 'CHERRY_PICK_HEAD' ],
			{ cwd }
		);
		if (
			headAfterCleanup !== headBeforeCherryPick ||
			cherryPickState.status === 0
		) {
			console.error(
				`Failed to restore the repository after cherry-picking ${ commit }. ` +
					'Nothing was pushed. Restore the repository before running this script again.'
			);
			process.exit( 1 );
		}

		throw new Error( result.stderr.toString().trim() );
	}
	const commitHashOutput = spawnSync(
		'git',
		[ 'rev-parse', '--short', 'HEAD' ],
		{ cwd }
	);
	return commitHashOutput.stdout.toString().trim();
}

/**
 * When the cherry-picking phase is over, this function outputs the stats
 * and informs about the next steps to take.
 *
 * @param successes Successful cherry-picks.
 * @param failures  Failed cherry-picks.
 */
function reportSummaryNextSteps(
	successes: CherryPickedPullRequest[],
	failures: PullRequest[]
) {
	console.log( 'Summary:' );
	console.log(
		indent( `✅  ${ successes.length } PRs got cherry-picked cleanly` )
	);
	console.log(
		indent(
			`${ failures.length > 0 ? '❌' : '✅' }  ${
				failures.length
			} PRs failed`
		)
	);
	console.log( '' );

	const nextSteps: string[] = [];
	if ( DRY_RUN && successes.length ) {
		nextSteps.push( 'Run again without --dry-run to apply these changes' );
	}
	if ( failures.length ) {
		nextSteps.push( 'Manually cherry-pick the PRs that failed' );
	}
	if ( nextSteps.length ) {
		console.log( 'Next steps:' );
		for ( let i = 0; i < nextSteps.length; i++ ) {
			console.log( indent( `${ i + 1 }. ${ nextSteps[ i ] }` ) );
		}
		console.log( '' );
	}
}

/**
 * Comment on a given PR to tell the author it's been cherry-picked into a release branch
 * Also, removes the backport label (or any other label used to mark this PR for backporting).
 *
 * Uses the `gh` CLI utility.
 *
 * @param pr PR details.
 */
function GHcommentAndRemoveLabel( pr: CherryPickedPullRequest ) {
	const { number, cherryPickHash } = pr;
	const comment = prComment( cherryPickHash );
	const repo = [ '--repo', REPO ];
	try {
		cli( 'gh', [ 'pr', 'comment', number, ...repo, '--body', comment ] );
		cli( 'gh', [ 'pr', 'edit', number, ...repo, '--remove-label', LABEL ] );

		if ( LABEL === 'Backport to WP Beta/RC' ) {
			cli( 'gh', [
				'pr',
				'edit',
				number,
				...repo,
				'--add-label',
				BACKPORT_COMPLETED_LABEL,
			] );
		}

		if ( LABEL === 'Backport to Gutenberg RC' ) {
			const milestone = getMilestoneFromBranch();
			if ( milestone ) {
				cli( 'gh', [
					'pr',
					'edit',
					number,
					...repo,
					'--milestone',
					milestone,
				] );
			}
		}

		console.log( `✅ ${ number }: ${ comment }` );
	} catch ( e ) {
		console.log( `❌ ${ number }. ${ comment } ` );
		console.log( indent( 'Error: ' ) );
		console.error( e );
		console.log( indent( 'You will need to manually process this PR: ' ) );
		reportSuccessManual( pr );
	}
}

/**
 * When cherry-pick succeeds, this function outputs the manual next steps to take.
 *
 * @param PR                PR details.
 * @param PR.number
 * @param PR.title
 * @param PR.cherryPickHash
 */
function reportSuccessManual( {
	number,
	title,
	cherryPickHash,
}: CherryPickedPullRequest ) {
	console.log( indent( prUrl( number ) ) );
	console.log( indent( `#${ number } ${ title }` ) );
	console.log( indent( prComment( cherryPickHash ) ) );
	console.log( '' );
}

/**
 * When cherry-pick fails, this function outputs the details.
 *
 * @param PR                 PR details.
 * @param PR.number
 * @param PR.title
 * @param PR.error
 * @param PR.mergeCommitHash
 */
function reportFailure( {
	number,
	title,
	error,
	mergeCommitHash,
}: PullRequest ) {
	console.log( indent( prUrl( number ) ) );
	console.log( indent( `#${ number } ${ title }` ) );
	console.log( indent( `git cherry-pick ${ mergeCommitHash }`, 6 ) );
	console.log( indent( `failed with:`, 6 ) );
	console.log( indent( `${ error }`, 6 ) );
	console.log( '' );
}

/**
 * Returns the URL of the Gutenberg PR given its number.
 *
 * @param number
 * @return PR URL.
 */
function prUrl( number: number ): string {
	return `https://github.com/${ REPO }/pull/${ number } `;
}

/**
 * Returns the comment informing that a PR was just cherry-picked to the
 * release branch.
 *
 * @param cherryPickHash
 * @return Comment contents.
 */
function prComment( cherryPickHash: string ): string {
	return `I just cherry-picked this PR to the ${ BRANCH } branch to get it included in the next release: ${ cherryPickHash }`;
}

/**
 * Derives the Gutenberg milestone name from the current release branch.
 *
 * For example, "release/22.7" becomes "Gutenberg 22.7".
 *
 * @return Milestone name, or null if the branch doesn't match.
 */
function getMilestoneFromBranch(): string | null {
	const match = BRANCH.match( /release\/(\d+\.\d+)/ );
	return match ? `Gutenberg ${ match[ 1 ] }` : null;
}

/**
 * Extracts the version from the output of `gh --version`.
 *
 * @param output Raw command output.
 * @return Version string such as "2.73.0", or null if not found.
 */
function parseGhVersion( output: string ): string | null {
	return output.match( /gh version (\d+\.\d+\.\d+)/ )?.[ 1 ] || null;
}

/**
 * Returns the installed `gh` version.
 *
 * @return Version string such as "2.73.0", or null if unavailable.
 */
function getGhVersion(): string | null {
	return parseGhVersion(
		spawnSync( 'gh', [ '--version' ] )?.stdout?.toString() || ''
	);
}

/**
 * Checks whether a `gh` version meets the minimum this script requires.
 *
 * @param version The installed version.
 * @return Whether the version is supported.
 */
function isGhVersionSupported( version: string | null ): boolean {
	return !! version && gte( version, MINIMUM_GH_VERSION );
}

/**
 * Returns the current git branch.
 *
 * @return Branch name.
 */
function getCurrentBranch(): string {
	return spawnSync( 'git', [ 'rev-parse', '--abbrev-ref', 'HEAD' ] )
		.stdout.toString()
		.trim();
}

/**
 * Asks a CLI prompt whether the user wants to proceed.
 * Exits if not.
 */
async function promptDoYouWantToProceed(): Promise< void > {
	const rl = readline.createInterface( {
		input: process.stdin,
		output: process.stdout,
	} );

	const question = ( prompt: string ) =>
		new Promise< string >( ( resolve ) => rl.question( prompt, resolve ) );
	do {
		const answer = await question( 'Do you want to proceed? (Y/n)' );
		if ( ! answer || answer === 'Y' ) {
			break;
		}
		if ( answer === 'n' ) {
			process.exit( 0 );
		}
	} while ( true );
	rl.close();
}

if (
	process.argv[ 1 ] &&
	import.meta.url === pathToFileURL( process.argv[ 1 ] ).href
) {
	main();
}

export {
	cherryPickAll,
	cherryPickOne,
	isGhVersionSupported,
	parseGhVersion,
	MINIMUM_GH_VERSION,
};
