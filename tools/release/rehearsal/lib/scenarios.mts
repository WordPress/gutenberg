/**
 * Rehearsal scenarios.
 *
 * Each scenario seeds a remote and a registry, then runs one or more release
 * CLI steps. A step after the first starts from a fresh publishing checkout,
 * as a rerun of the workflow does. `checks` turn the collected state into
 * pass or fail results; they describe the expected release contract, so a
 * failing check is a finding about the CLI under test.
 */
import { incPatch } from './semver.mts';

const DEVELOPMENT = {
	route: 'development',
	args: [ 'npm-next' ],
	checkout: { ref: 'trunk', depth: 1 },
	releaseBranch: 'wp/next',
	distTag: 'next',
};
const STABLE = {
	route: 'latest',
	args: [ 'npm-latest', '--semver', 'minor' ],
	checkout: { ref: 'trunk', depth: 1 },
	releaseBranch: 'wp/latest',
	distTag: 'latest',
};
/*
 * The source state when the 24.6 stable release started on 2026-12-02. A
 * stable rehearsal from later trunk would release 24.6 a second time.
 */
const STABLE_REPLAY = {
	refs: {
		trunk: '06466d6fcff9adc68bac28c026b4142205616774',
		'wp/latest': '1000cdf1dffd5b5e69f75cc4360aa76db8252264',
		'release/24.6': 'd1dc335c6066f977277238775f6f03d1b51ef33b',
	},
	time: '2026-12-02T16:23:00Z',
};

const BUGFIX = {
	route: 'bugfix',
	args: [ 'npm-bugfix' ],
	checkout: { ref: 'trunk', depth: 1 },
	releaseBranch: 'wp/latest',
	distTag: 'latest',
};
const wordpress = ( version ) => ( {
	route: 'wp',
	args: [ 'npm-wp', '--wp-version', version ],
	checkout: { ref: `wp/${ version }`, depth: 999 },
	releaseBranch: `wp/${ version }`,
	distTag: `wp-${ version }`,
} );

export const FIX_PACKAGE = 'escape-html';
const FIX_PACKAGE_NAME = `@wordpress/${ FIX_PACKAGE }`;
const CONFLICTING_GIT_HEAD = '0'.repeat( 40 );

const FIX_EDITS = [
	{
		path: `packages/${ FIX_PACKAGE }/src/index.ts`,
		transform: ( content ) =>
			`${ content }\n// Rehearsal input: no functional change.\n`,
	},
	{
		path: `packages/${ FIX_PACKAGE }/CHANGELOG.md`,
		transform: ( content ) =>
			content.replace(
				/^## Unreleased$/m,
				'## Unreleased\n\n### Bug Fixes\n\n-   Rehearsal input: no functional change.'
			),
	},
];

/**
 * Commits a source change and a changelog entry for one package to trunk and
 * a publishing branch, as when a fix merged to trunk is cherry-picked for a
 * bugfix or WordPress release.
 *
 * @param {string} branch Publishing branch.
 *
 * @return {(context: Object) => Promise<Object>} Input function.
 */
const fixInput =
	( branch ) =>
	async ( { commit } ) => {
		const message = `Rehearsal input: change ${ FIX_PACKAGE }`;
		return {
			trunk: await commit( {
				branch: 'trunk',
				message,
				edits: FIX_EDITS,
			} ),
			[ branch ]: await commit( { branch, message, edits: FIX_EDITS } ),
		};
	};

const PREPARED_REFS = ( branch ) =>
	`^refs/npm-release/${ branch.replace( /\//g, '-' ) }/`;
const PARTIAL_UPLOAD_COUNT = 10;

/**
 * Checks that an interrupted publish resumes from its saved commit.
 *
 * @param {Object}   result                 Collected scenario result.
 * @param {Object[]} result.steps           CLI steps.
 * @param {string[]} result.preparedCommits Commits pointed to by package tags.
 *
 * @return {Array<Object>} Results.
 */
function partialPublishResumeChecks( { steps, preparedCommits } ) {
	const [ first, resumed ] = steps;
	const prepared = first.pushes.find(
		( { ref, op, rejectedBy } ) =>
			ref.startsWith( 'refs/npm-release/' ) &&
			ref.endsWith( '/commit' ) &&
			op === 'create' &&
			! rejectedBy
	);
	return [
		{
			name: 'the first run uploads 10 versions and the resumed run uploads more',
			pass:
				first.uploads.length === PARTIAL_UPLOAD_COUNT &&
				resumed?.uploads.length > 0,
		},
		{
			name: 'the resumed run uploads only versions the first run did not',
			pass: resumed?.uploads.every(
				( upload ) =>
					! first.uploads.some(
						( earlier ) =>
							earlier.name === upload.name &&
							earlier.version === upload.version
					)
			),
		},
		{
			name: 'the resumed run publishes the commit prepared by the first run',
			pass:
				prepared &&
				resumed &&
				preparedCommits.length === 1 &&
				preparedCommits[ 0 ] === prepared.new &&
				! resumed.pushes.some(
					( { ref, op } ) => ref === prepared.ref && op !== 'delete'
				),
		},
	];
}

/**
 * @typedef {Object} Scenario
 *
 * @property {string}                               name          Identifier.
 * @property {string}                               summary       What it rehearses.
 * @property {Object}                               release       Release route settings.
 * @property {boolean}                              [noop]        A successful run should leave Git and npm unchanged.
 * @property {boolean}                              [noTags]      Seed the remote without tags.
 * @property {(context: Object) => Promise<Object>} [input]       Creates input commits; resolves with branch to commit.
 * @property {(context: Object) => Promise<Object>} [seed]        Seeds the registry.
 * @property {Array}                                steps         CLI runs.
 * @property {boolean}                              [consumers]   Run consumer install checks.
 * @property {Object}                               [refs]        Branch name to source ref, overriding the run's.
 * @property {string}                               [time]        Fixed time, overriding the run's.
 * @property {Object}                               [replayOf]    Real `versionCommit` and `changelogCommit` whose trees the rehearsal should reproduce.
 * @property {string}                               [unsupported] Reason the CLI under test cannot run it.
 */

/** @type {Scenario[]} */
export const SCENARIOS = [
	{
		name: 'development',
		summary:
			'Development release from trunk to `wp/next` with the `next` dist-tag.',
		release: DEVELOPMENT,
		steps: [ { expect: 'success' } ],
		consumers: true,
	},
	{
		name: 'stable',
		summary:
			'Stable release: sync `wp/latest` with the plugin release branch, minor bump, `latest` dist-tag, backports to trunk and the plugin release branch. Replays the 24.6 release from its 2026-12-02 source state and compares the commits with the real ones.',
		release: STABLE,
		...STABLE_REPLAY,
		replayOf: {
			changelogCommit: '2c303d554f3f2cd4c485226fe9acef79d20762d7',
			versionCommit: '7f19202f61aeba8f4bdce892a1a0df485ad76e2b',
		},
		steps: [ { expect: 'success' } ],
		consumers: true,
	},
	{
		name: 'bugfix',
		summary: `Bugfix release on \`wp/latest\` after one change to \`@wordpress/${ FIX_PACKAGE }\`, backported to trunk.`,
		release: BUGFIX,
		input: fixInput( 'wp/latest' ),
		steps: [ { expect: 'success' } ],
		consumers: true,
	},
	{
		name: 'wp-7.2',
		summary: `WordPress 7.2 release from \`wp/7.2\` after one change to \`@wordpress/${ FIX_PACKAGE }\`, with the branch's own Lerna.`,
		release: wordpress( '7.2' ),
		input: fixInput( 'wp/7.2' ),
		steps: [ { expect: 'success' } ],
		consumers: true,
	},
	{
		name: 'wp-7.1',
		summary: `WordPress 7.1 release from \`wp/7.1\` after one change to \`@wordpress/${ FIX_PACKAGE }\`, with the branch's own Lerna.`,
		release: wordpress( '7.1' ),
		input: fixInput( 'wp/7.1' ),
		steps: [ { expect: 'success' } ],
		consumers: true,
	},
	{
		name: 'already-tagged-head',
		summary:
			'Bugfix release on `wp/latest` with no new commits, so HEAD is the previous version commit and has its package tags.',
		release: BUGFIX,
		noop: true,
		steps: [ { expect: 'success' } ],
		checks: ( {
			before,
			uploads,
			refChanges,
			leftoverPreparedRefs,
			steps,
		} ) => {
			const head = before.get(
				`refs/heads/${ BUGFIX.releaseBranch }`
			)?.commit;
			return [
				{
					name: 'the starting HEAD has a package release tag',
					pass:
						head &&
						[ ...before ].some(
							( [ ref, { commit } ] ) =>
								ref.startsWith( 'refs/tags/@wordpress/' ) &&
								commit === head
						),
				},
				{ name: 'nothing is uploaded', pass: uploads.length === 0 },
				{
					name: 'no remote refs are pushed',
					pass: steps[ 0 ]?.pushes.length === 0,
				},
				{
					name: 'remote refs are unchanged',
					pass:
						refChanges.created.length === 0 &&
						refChanges.createdTagCount === 0 &&
						refChanges.updated.length === 0 &&
						refChanges.deleted.length === 0,
				},
				{
					name: 'no prepared release refs remain',
					pass: leftoverPreparedRefs.length === 0,
				},
			];
		},
	},
	{
		name: 'no-reachable-tag',
		summary: `Bugfix release on \`wp/latest\` after one change to \`@wordpress/${ FIX_PACKAGE }\`, with no release tags in the remote.`,
		release: BUGFIX,
		noTags: true,
		input: fixInput( 'wp/latest' ),
		steps: [ { expect: 'success' } ],
		checks: async ( { uploads, readPublicPackageNames } ) => {
			const eligible = await readPublicPackageNames();
			const names = new Set( uploads.map( ( { name } ) => name ) );
			const missing = eligible.filter( ( name ) => ! names.has( name ) );
			return [
				{
					name: 'every eligible package is uploaded once',
					pass:
						eligible.length > 0 &&
						uploads.length === eligible.length &&
						missing.length === 0,
					detail: `${ uploads.length } uploads, ${ eligible.length } eligible, ${ missing.length } missing`,
				},
			];
		},
	},
	{
		name: 'partial-publish-resume',
		summary:
			'Bugfix release whose uploads fail after 10 packages; a rerun from a fresh checkout resumes it.',
		release: BUGFIX,
		input: fixInput( 'wp/latest' ),
		steps: [
			{
				label: 'uploads fail after 10 packages',
				faults: [ { action: 'fail', after: PARTIAL_UPLOAD_COUNT } ],
				expect: 'failure',
			},
			{ label: 'resume from a fresh checkout', expect: 'success' },
		],
		checks: partialPublishResumeChecks,
	},
	{
		name: 'development-partial-publish-resume',
		summary:
			'Development release whose uploads fail after 10 packages; a rerun from a fresh checkout resumes it.',
		release: DEVELOPMENT,
		steps: [
			{
				label: 'uploads fail after 10 packages',
				faults: [ { action: 'fail', after: PARTIAL_UPLOAD_COUNT } ],
				expect: 'failure',
			},
			{ label: 'resume from a fresh checkout', expect: 'success' },
		],
		checks: partialPublishResumeChecks,
	},
	{
		name: 'lost-response',
		summary:
			'Bugfix release where the registry stores the 6th upload but closes the connection without a response.',
		release: BUGFIX,
		input: fixInput( 'wp/latest' ),
		steps: [
			{
				label: 'the 6th upload is stored but its response is lost',
				faults: [ { action: 'drop', after: 5, times: 1 } ],
				expect: 'any',
			},
			{
				label: 'resume from a fresh checkout',
				expect: 'success',
				onlyIfPreviousFailed: true,
			},
		],
		checks: ( { uploads } ) => [
			{
				name: 'no version is uploaded twice',
				pass:
					new Set(
						uploads.map( ( u ) => `${ u.name }@${ u.version }` )
					).size === uploads.length,
			},
		],
	},
	{
		name: 'git-metadata-branch',
		summary:
			'Bugfix release where npm publication completes but the release branch push is rejected; a rerun publishes the Git metadata.',
		release: BUGFIX,
		input: fixInput( 'wp/latest' ),
		steps: [
			{
				label: 'reject the version commit push to wp/latest',
				pushRules: [
					{
						name: 'reject version commit',
						ref: '^refs/heads/wp/latest$',
						op: 'update',
						subject: '^chore\\(release\\): publish',
					},
				],
				expect: 'failure',
			},
			{ label: 'resume from a fresh checkout', expect: 'success' },
		],
		checks: ( { steps } ) => [
			{
				name: 'the resumed run uploads nothing',
				pass: steps[ 1 ]?.uploads.length === 0,
			},
		],
	},
	{
		name: 'git-metadata-tags',
		summary:
			'Bugfix release where npm publication and the branch push complete but package tag pushes are rejected; a rerun pushes the tags.',
		release: BUGFIX,
		input: fixInput( 'wp/latest' ),
		steps: [
			{
				label: 'reject package tag pushes',
				pushRules: [
					{
						name: 'reject package tags',
						ref: '^refs/tags/@wordpress/',
						op: 'create',
					},
				],
				expect: 'failure',
			},
			{ label: 'resume from a fresh checkout', expect: 'success' },
		],
		checks: ( { steps } ) => [
			{
				name: 'the resumed run uploads nothing',
				pass: steps[ 1 ]?.uploads.length === 0,
			},
		],
	},
	{
		name: 'interrupted-backport',
		summary:
			'Stable release where the trunk backport push is rejected after publication; a rerun finishes the backports. Uses the 24.6 release source state.',
		release: STABLE,
		...STABLE_REPLAY,
		steps: [
			{
				label: 'reject pushes to trunk',
				pushRules: [
					{
						name: 'reject trunk',
						ref: '^refs/heads/trunk$',
						op: 'update',
					},
				],
				expect: 'failure',
			},
			{ label: 'resume from a fresh checkout', expect: 'success' },
		],
		checks: ( { steps } ) => [
			{
				name: 'the resumed run uploads nothing',
				pass: steps[ 1 ]?.uploads.length === 0,
			},
		],
	},
	{
		name: 'interrupted-cleanup',
		summary:
			'Bugfix release where deleting the prepared release refs is rejected; a rerun finishes cleanup.',
		release: BUGFIX,
		input: fixInput( 'wp/latest' ),
		steps: [
			{
				label: 'reject prepared ref deletion',
				pushRules: [
					{
						name: 'reject prepared ref deletion',
						ref: PREPARED_REFS( 'wp/latest' ),
						op: 'delete',
					},
				],
				expect: 'failure',
			},
			{ label: 'resume from a fresh checkout', expect: 'success' },
		],
		checks: ( { steps } ) => [
			{
				name: 'the resumed run uploads nothing',
				pass: steps[ 1 ]?.uploads.length === 0,
			},
		],
	},
	{
		name: 'identity-conflict',
		summary: `Bugfix release where the registry already has the next \`@wordpress/${ FIX_PACKAGE }\` version from another commit.`,
		release: BUGFIX,
		input: fixInput( 'wp/latest' ),
		seed: async ( { registry, readSourceJSON, inputs } ) => {
			const { version } = await readSourceJSON(
				inputs[ 'wp/latest' ],
				`packages/${ FIX_PACKAGE }/package.json`
			);
			const conflicting = incPatch( version );
			await registry.seedVersion( FIX_PACKAGE_NAME, conflicting, {
				gitHead: CONFLICTING_GIT_HEAD,
			} );
			return { [ FIX_PACKAGE_NAME ]: conflicting };
		},
		steps: [ { expect: 'failure' } ],
		checks: ( { uploads, refChanges, steps, seeded } ) => [
			{
				name: 'the seeded version is rejected for its gitHead',
				pass: steps[ 0 ]?.errorTail?.includes(
					`${ FIX_PACKAGE_NAME }@${ seeded[ FIX_PACKAGE_NAME ] } exists in the npm registry with gitHead ${ CONFLICTING_GIT_HEAD }, expected `
				),
			},
			{ name: 'nothing is uploaded', pass: uploads.length === 0 },
			{
				name: 'no package tags are pushed',
				pass:
					refChanges.createdTagCount === 0 &&
					! steps[ 0 ]?.pushes.some( ( { ref } ) =>
						ref.startsWith( 'refs/tags/' )
					),
			},
		],
	},
	{
		name: 'cancel-before-upload',
		summary:
			'Cancel a prepared release before any upload and confirm that no version reached the registry.',
		release: DEVELOPMENT,
		steps: [],
		unsupported:
			'The Lerna-based CLI has no cancel command. Prepared refs can only be deleted by hand.',
	},
];
