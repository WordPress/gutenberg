const os = require( 'os' );
const fs = require( 'fs' );
const path = require( 'path' );
const { simpleGit } = require( 'simple-git' );
const { formats, log } = require( '../lib/logger' );
const {
	runShellScript,
	readJSONFile,
	askForConfirmation,
	getFilesFromDir,
} = require( '../lib/utils' );
const config = require( '../config' );
const { devEngines } = require( '../../../package.json' );
const { sanitizeBranchName } = require( '../lib/sanitize-branch-name' );

const ARTIFACTS_PATH =
	process.env.WP_ARTIFACTS_PATH || path.join( process.cwd(), 'artifacts' );
const RAW_RESULTS_FILE_SUFFIX = '.performance-results.raw.json';
const RESULTS_FILE_SUFFIX = '.performance-results.json';
/*
 * Read from the CLI's own checkout so every branch under test builds with the npm
 * version trunk requires, narrowed to that major so a new one cannot land mid-run.
 */
const NPM_VERSION = devEngines.packageManager.version.replace( '>=', '^' );

/**
 * @typedef WPPerformanceCommandOptions
 *
 * @property {boolean=} ci          Run on CI.
 * @property {string=}  pluginsDir  Directory with a prebuilt plugin per branch in `<sanitized branch>/`.
 *                                  The current checkout is then used as the test runner.
 * @property {string=}  rounds      Run each test suite this many times for each branch.
 * @property {string=}  suites      Comma separated names of the test suites to run (default: all).
 * @property {string=}  testsBranch The branch whose performance test files will be used for testing.
 * @property {string=}  wpVersion   The WordPress version to be used as the base install for testing.
 */

const perfStartTime = performance.now();

/**
 * A logging helper for printing steps and their substeps.
 *
 * @param {number} indent Value to indent the log.
 * @param {any}    msg    Message to log.
 * @param {...any} args   Rest of the arguments to pass to console.log.
 */
function logAtIndent( indent, msg, ...args ) {
	const elapsed = performance.now() - perfStartTime;
	const totalSeconds = Math.floor( elapsed / 100 ) / 10;
	const minutes = Math.floor( totalSeconds / 60 );
	const seconds = ( totalSeconds % 60 ).toFixed( 1 ).padStart( 4, '0' );
	const timestamp = `[${ String( minutes ).padStart(
		2,
		'0'
	) }:${ seconds }]`;

	const prefix = indent === 0 ? '▶ ' : '> ';
	const newline = indent === 0 ? '\n' : '';
	return log(
		newline + timestamp + ' ' + '    '.repeat( indent ) + prefix + msg,
		...args
	);
}

/**
 * @param {number} number
 */
function fixed( number ) {
	return Math.round( number * 100 ) / 100;
}

/**
 * @param {number[]} array
 */
function quartiles( array ) {
	const numbers = array.toSorted( ( a, b ) => a - b );

	/**
	 * @param {number} offset
	 * @param {number} length
	 */
	function med( offset, length ) {
		if ( length % 2 === 0 ) {
			// even length, average of two middle numbers
			return (
				( numbers[ offset + length / 2 - 1 ] +
					numbers[ offset + length / 2 ] ) /
				2
			);
		}

		// odd length, exact middle point
		return numbers[ offset + ( length - 1 ) / 2 ];
	}

	const q50 = med( 0, numbers.length );

	// A single value has no halves, and `med()` would read past the array.
	if ( numbers.length === 1 ) {
		return { q25: q50, q50, q75: q50 };
	}

	let q25, q75;
	if ( numbers.length % 2 === 0 ) {
		// medians of two exact halves
		const mid = numbers.length / 2;
		q25 = med( 0, mid );
		q75 = med( mid, mid );
	} else {
		// quartiles are average of medians of the smaller and bigger slice
		const midl = ( numbers.length - 1 ) / 2;
		const midh = ( numbers.length + 1 ) / 2;
		q25 = ( med( 0, midl ) + med( 0, midh ) ) / 2;
		q75 = ( med( midl, midh ) + med( midh, midl ) ) / 2;
	}
	return { q25, q50, q75 };
}

/**
 * @param {number[]|undefined} values
 */
function stats( values ) {
	if ( ! values || values.length === 0 ) {
		return undefined;
	}
	const { q25, q50, q75 } = quartiles( values );
	const cnt = values.length;
	return {
		q25: fixed( q25 ),
		q50: fixed( q50 ),
		q75: fixed( q75 ),
		cnt,
	};
}

/**
 * Nicely formats a given value.
 *
 * @param {string} metric Metric.
 * @param {number} value
 */
function formatValue( metric, value ) {
	if ( 'wpMemoryUsage' === metric ) {
		return `${ ( value / Math.pow( 10, 6 ) ).toFixed( 2 ) } MB`;
	}

	if ( 'wpDbQueries' === metric ) {
		return value.toString();
	}

	return `${ value } ms`;
}

/**
 * @param {string}                 m
 * @param {Record<string, number>} s
 */
function printStats( m, s ) {
	const pp = fixed( ( 100 * ( s.q75 - s.q50 ) ) / s.q50 );
	const mp = fixed( ( 100 * ( s.q50 - s.q25 ) ) / s.q50 );
	return `${ formatValue( m, s.q50 ) } +${ pp }% -${ mp }%`;
}

/**
 * Runs the performance tests on the current branch.
 *
 * @param {string}  testSuite     Name of the tests set.
 * @param {string}  testRunnerDir Path to the performance tests' clone.
 * @param {string}  runKey        Unique identifier for the test run.
 * @param {boolean} saveTraces    Whether the test runner should save Chromium
 *                                traces as artifacts (only the head branch).
 */
async function runTestSuite( testSuite, testRunnerDir, runKey, saveTraces ) {
	await runShellScript(
		`npm run test:performance -- ${ testSuite }`,
		testRunnerDir,
		{
			...process.env,
			PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1',
			WP_ARTIFACTS_PATH: ARTIFACTS_PATH,
			RESULTS_ID: runKey,
			// Suppress trace writes on comparison branches so they don't
			// overwrite the head branch's traces in the shared artifacts dir.
			WP_PERF_NO_TRACE: saveTraces ? '' : '1',
		}
	);
}

/**
 * Formats an array of objects as a Markdown table.
 *
 * For example, this array:
 *
 * [
 * 	{
 * 	    foo: 123,
 * 	    bar: 456,
 * 	    baz: 'Yes',
 * 	},
 * 	{
 * 	    foo: 777,
 * 	    bar: 999,
 * 	    baz: 'No',
 * 	}
 * ]
 *
 * Will result in the following table:
 *
 * | foo | bar | baz |
 * |-----|-----|-----|
 * | 123 | 456 | Yes |
 * | 777 | 999 | No  |
 *
 * A row without a value for one of the headers gets an empty cell there.
 *
 * @param {string[]}                      headers Column headers, in order.
 * @param {Array<Record<string, string>>} rows    Table rows, keyed by header.
 * @return {string} Markdown table content.
 */
function formatAsMarkdownTable( headers, rows ) {
	let result = '';

	if ( ! rows.length ) {
		return result;
	}

	for ( const header of headers ) {
		result += `| ${ header } `;
	}
	result += '|\n';
	for ( let i = 0; i < headers.length; i++ ) {
		result += '| ------ ';
	}
	result += '|\n';

	for ( const row of rows ) {
		for ( const header of headers ) {
			result += `| ${ row[ header ] ?? '' } `;
		}
		result += '|\n';
	}

	return result;
}

/**
 * Runs the performances tests on an array of branches and output the result.
 *
 * @param {string[]}                    branches Branches to compare
 * @param {WPPerformanceCommandOptions} options  Command options.
 */
async function runPerformanceTests( branches, options ) {
	const runningInCI = !! process.env.CI || !! options.ci;
	const TEST_ROUNDS = Number( options.rounds ) || 1;

	// The default value doesn't work because commander provides an array.
	if ( branches.length === 0 ) {
		branches = [ 'trunk' ];
	}

	log( formats.title( '\n💃 Performance Tests 🕺' ) );
	log(
		'\nWelcome! This tool runs the performance tests on multiple branches and displays a comparison table.'
	);

	if ( ! runningInCI ) {
		log(
			formats.warning(
				'\nIn order to run the tests, the tool is going to load a WordPress environment on ports 8888 and 8889.' +
					'\nMake sure these ports are not used before continuing.\n'
			)
		);

		await askForConfirmation( 'Ready to go? ' );
	}

	logAtIndent( 0, 'Setting up' );

	/**
	 * @type {string[]} git refs against which to run tests;
	 *                  could be commit SHA, branch name, tag, etc...
	 */
	if ( branches.length < 2 ) {
		throw new Error( `Need at least two git refs to run` );
	}

	if ( options.pluginsDir && options.testsBranch ) {
		throw new Error(
			'--tests-branch cannot be combined with --plugins-dir; the current checkout is the test runner.'
		);
	}

	const baseDir = path.join( os.tmpdir(), 'wp-performance-tests' );

	if ( fs.existsSync( baseDir ) ) {
		logAtIndent( 1, 'Removing existing files' );
		fs.rmSync( baseDir, { recursive: true } );
	}

	logAtIndent( 1, 'Creating base directory:', formats.success( baseDir ) );
	fs.mkdirSync( baseDir );

	const pluginsDir = options.pluginsDir
		? path.resolve( options.pluginsDir )
		: null;
	const sourceDir = path.join( baseDir, 'source' );
	const testRunnerDir = pluginsDir
		? process.cwd()
		: path.join( baseDir, 'tests' );

	if ( pluginsDir ) {
		logAtIndent( 1, 'Setting up test runner' );
		logAtIndent( 2, 'Using checkout:', formats.success( testRunnerDir ) );
		logAtIndent( 2, 'Building test utilities' );
		await runShellScript(
			`bash -c "npm run build --workspace @wordpress/e2e-test-utils-playwright && npm exec --no --workspace @wordpress/e2e-tests-playwright -- playwright install chromium --with-deps"`,
			testRunnerDir
		);
	} else {
		logAtIndent( 1, 'Setting up repository' );

		logAtIndent( 2, 'Creating directory:', formats.success( sourceDir ) );
		fs.mkdirSync( sourceDir );

		const sourceGit = simpleGit( sourceDir );
		logAtIndent(
			2,
			'Initializing:',
			formats.success( config.gitRepositoryURL )
		);
		await sourceGit
			.raw( 'init' )
			.raw( 'remote', 'add', 'origin', config.gitRepositoryURL );

		for ( const [ i, branch ] of branches.entries() ) {
			logAtIndent(
				2,
				`Fetching environment branch (${ i + 1 } of ${
					branches.length
				}):`,
				formats.success( branch )
			);
			await sourceGit.raw( 'fetch', '--depth=1', 'origin', branch );
		}

		const testRunnerBranch = options.testsBranch || branches[ 0 ];
		if (
			options.testsBranch &&
			! branches.includes( options.testsBranch )
		) {
			logAtIndent(
				2,
				'Fetching test runner branch:',
				formats.success( options.testsBranch )
			);
			await sourceGit.raw(
				'fetch',
				'--depth=1',
				'origin',
				options.testsBranch
			);
		} else {
			logAtIndent(
				2,
				'Using test runner branch:',
				formats.success( testRunnerBranch )
			);
		}

		logAtIndent( 1, 'Setting up test runner' );

		logAtIndent(
			2,
			'Copying source to:',
			formats.success( testRunnerDir )
		);
		await runShellScript( `cp -R  ${ sourceDir } ${ testRunnerDir }` );

		logAtIndent(
			2,
			'Checking out branch:',
			formats.success( testRunnerBranch )
		);
		await simpleGit( testRunnerDir ).raw( 'checkout', testRunnerBranch );

		logAtIndent( 2, 'Installing dependencies and building' );
		await runShellScript(
			`bash -c "source $HOME/.nvm/nvm.sh && nvm install && npm install --global npm@'${ NPM_VERSION }' && npm ci && npm run build --workspace @wordpress/e2e-test-utils-playwright && npm exec --no --workspace @wordpress/e2e-tests-playwright -- playwright install chromium --with-deps"`,
			testRunnerDir
		);
	}

	logAtIndent( 1, 'Looking for test files' );
	const requestedSuites = ( options.suites || '' )
		.split( ',' )
		.map( ( suite ) => suite.trim() )
		.filter( Boolean );
	const availableSuites = getFilesFromDir(
		path.join( testRunnerDir, 'test/performance/specs' )
	)
		.filter( ( file ) => /\.spec\.[jt]s$/.test( file ) )
		.map( ( file ) =>
			path.basename( file ).replace( /\.spec\.[jt]s$/, '' )
		);
	const unknownSuites = requestedSuites.filter(
		( suite ) => ! availableSuites.includes( suite )
	);
	if ( unknownSuites.length ) {
		throw new Error(
			`Unknown test suite(s): ${ unknownSuites.join( ', ' ) }. ` +
				`Available: ${ availableSuites.join( ', ' ) }`
		);
	}
	const testSuites = availableSuites.filter(
		( suite ) =>
			requestedSuites.length === 0 || requestedSuites.includes( suite )
	);
	for ( const suite of testSuites ) {
		logAtIndent( 2, 'Found:', formats.success( suite ) );
	}

	logAtIndent( 1, 'Setting up test environments' );

	const envsDir = path.join( baseDir, 'environments' );
	logAtIndent( 2, 'Creating parent directory:', formats.success( envsDir ) );
	fs.mkdirSync( envsDir );

	let wpZipUrl = null;
	if ( options.wpVersion ) {
		// In order to match the topology of ZIP files at wp.org, remap .0
		// patch versions to major versions:
		//
		//     5.7   -> 5.7   (unchanged)
		//     5.7.0 -> 5.7   (changed)
		//     5.7.2 -> 5.7.2 (unchanged)
		const zipVersion = options.wpVersion.replace( /^(\d+\.\d+)\.0$/, '$1' );
		wpZipUrl = `https://wordpress.org/wordpress-${ zipVersion }.zip`;
	}

	/** @type {Record<string, string>} */
	const branchDirs = {};
	/** @type {Record<string, string>} */
	const pluginDirs = {};
	for ( const branch of branches ) {
		logAtIndent( 2, 'Branch:', formats.success( branch ) );
		const sanitizedBranchName = sanitizeBranchName( branch );
		const envDir = path.join( envsDir, sanitizedBranchName );

		logAtIndent( 3, 'Creating directory:', formats.success( envDir ) );
		fs.mkdirSync( envDir );
		branchDirs[ branch ] = envDir;
		const buildDir = pluginsDir
			? path.join( pluginsDir, sanitizedBranchName )
			: path.join( envDir, 'plugin' );
		pluginDirs[ branch ] = buildDir;

		if ( pluginsDir ) {
			if ( ! fs.existsSync( path.join( buildDir, 'gutenberg.php' ) ) ) {
				throw new Error(
					`No prebuilt plugin for "${ branch }" in ${ buildDir }`
				);
			}
			logAtIndent(
				3,
				'Using prebuilt plugin:',
				formats.success( buildDir )
			);
		} else {
			logAtIndent( 3, 'Copying source to:', formats.success( buildDir ) );
			await runShellScript( `cp -R ${ sourceDir } ${ buildDir }` );

			logAtIndent( 3, 'Checking out:', formats.success( branch ) );
			await simpleGit( buildDir ).raw( 'checkout', branch );

			logAtIndent( 3, 'Installing dependencies and building' );
			await runShellScript(
				`bash -c "source $HOME/.nvm/nvm.sh && nvm install && npm install --global npm@'${ NPM_VERSION }' && npm ci && (npm run build -- --skip-types || npm run build)"`,
				buildDir
			);
		}

		const wpEnvConfigPath = path.join( envDir, '.wp-env.json' );

		logAtIndent(
			3,
			'Saving wp-env config to:',
			formats.success( wpEnvConfigPath )
		);

		fs.writeFileSync(
			wpEnvConfigPath,
			JSON.stringify(
				{
					config: {
						WP_DEBUG: false,
						SCRIPT_DEBUG: false,
					},
					core: wpZipUrl || 'WordPress/WordPress',
					plugins: [ buildDir ],
					themes: [ path.join( testRunnerDir, 'test/emptytheme' ) ],
					env: {
						tests: {
							mappings: {
								'wp-content/mu-plugins': path.join(
									testRunnerDir,
									'packages/e2e-tests/mu-plugins'
								),
								'wp-content/plugins/gutenberg-test-plugins':
									path.join(
										testRunnerDir,
										'packages/e2e-tests/plugins'
									),
								'wp-content/themes/gutenberg-test-themes':
									path.join(
										testRunnerDir,
										'test/gutenberg-test-themes'
									),
								'wp-content/themes/gutenberg-test-themes/twentytwentyone':
									'https://downloads.wordpress.org/theme/twentytwentyone.1.7.zip',
								'wp-content/themes/gutenberg-test-themes/twentytwentythree':
									'https://downloads.wordpress.org/theme/twentytwentythree.1.0.zip',
							},
						},
					},
				},
				null,
				2
			),
			'utf8'
		);
	}

	logAtIndent( 0, 'Running tests' );

	if ( wpZipUrl ) {
		logAtIndent(
			1,
			'Using:',
			formats.success( `WordPress v${ options.wpVersion }` )
		);
	} else {
		logAtIndent( 1, 'Using:', formats.success( 'WordPress trunk' ) );
	}

	const wpEnvPath = path.join( testRunnerDir, 'node_modules/.bin/wp-env' );

	for ( let i = 1; i <= TEST_ROUNDS; i++ ) {
		for ( const [ branchIdx, branch ] of branches.entries() ) {
			logAtIndent(
				1,
				// prettier-ignore
				`Branch: ${ formats.success( branch ) } (round ${ i } of ${ TEST_ROUNDS })`
			);

			const sanitizedBranchName = sanitizeBranchName( branch );
			const envDir = branchDirs[ branch ];

			logAtIndent( 2, 'Starting environment' );
			await runShellScript( `"${ wpEnvPath }" start`, envDir );

			for ( const testSuite of testSuites ) {
				logAtIndent( 2, `Suite: ${ formats.success( testSuite ) }` );

				const runKey = `${ testSuite }_${ sanitizedBranchName }_round-${ i }`;

				logAtIndent( 3, 'Running tests' );
				await runTestSuite(
					testSuite,
					testRunnerDir,
					runKey,
					branchIdx === 0
				);
			}

			logAtIndent( 2, 'Stopping environment' );
			await runShellScript( `"${ wpEnvPath }" stop`, envDir );
		}
	}

	// Copy the head branch's script source maps next to the traces so the
	// artifact is self-contained: downloaders can run the following without
	// checking out the repo or running `npm run build`:
	//
	//   node tools/build-scripts/packages/resolve-trace-source-maps.cjs
	//
	// Or via the workspace script:
	//
	//   npm run --workspace @wordpress/build-scripts resolve-trace-source-maps -- <trace> --build-dir <build-dir>
	const headBranch = branches[ 0 ];
	const headBuildScriptsDir = path.join(
		pluginDirs[ headBranch ],
		'build',
		'scripts'
	);
	if ( fs.existsSync( headBuildScriptsDir ) ) {
		const destScriptsDir = path.join( ARTIFACTS_PATH, 'build', 'scripts' );
		fs.mkdirSync( destScriptsDir, { recursive: true } );
		fs.cpSync( headBuildScriptsDir, destScriptsDir, {
			recursive: true,
			filter: ( src ) =>
				fs.statSync( src ).isDirectory() || src.endsWith( '.map' ),
		} );
	}

	logAtIndent( 0, 'Calculating results' );

	/** @type {Record<string,Record<string, Record<string, Record<string, number>>>>} */
	const results = {};

	// Calculate medians from all rounds.
	for ( const testSuite of testSuites ) {
		logAtIndent( 1, 'Test suite:', formats.success( testSuite ) );

		results[ testSuite ] = {};
		for ( const branch of branches ) {
			const sanitizedBranchName = sanitizeBranchName( branch );
			// Only this run's rounds: the artifacts directory may hold files from previous runs.
			const resultsRounds = Array.from(
				{ length: TEST_ROUNDS },
				( _, round ) =>
					path.join(
						ARTIFACTS_PATH,
						`${ testSuite }_${ sanitizedBranchName }_round-${
							round + 1
						}${ RAW_RESULTS_FILE_SUFFIX }`
					)
			).map( ( file ) => {
				if ( ! fs.existsSync( file ) ) {
					throw new Error( `Missing results file: ${ file }` );
				}
				logAtIndent( 2, 'Reading from:', formats.success( file ) );
				return readJSONFile( file );
			} );

			const metrics = Object.keys( resultsRounds[ 0 ] );
			results[ testSuite ][ branch ] = {};

			for ( const metric of metrics ) {
				const values = resultsRounds.flatMap(
					( round ) => round[ metric ] ?? []
				);

				const value = stats( values );
				if ( value !== undefined ) {
					results[ testSuite ][ branch ][ metric ] = value;
				}
			}
		}

		const calculatedResultsPath = path.join(
			ARTIFACTS_PATH,
			testSuite + RESULTS_FILE_SUFFIX
		);

		logAtIndent(
			2,
			'Saving curated results to:',
			formats.success( calculatedResultsPath )
		);
		fs.writeFileSync(
			calculatedResultsPath,
			JSON.stringify( results[ testSuite ], null, 2 )
		);
	}

	logAtIndent( 0, 'Printing results' );
	log(
		formats.warning(
			'\nPlease note that client side metrics EXCLUDE the server response time.'
		)
	);

	let summaryMarkdown = `## Performance Test Results\n\n`;

	summaryMarkdown += `Please note that client side metrics **exclude** the server response time.\n\n`;

	for ( const testSuite of testSuites ) {
		logAtIndent( 0, formats.success( testSuite ) );

		// Invert the results so we can display them in a table.
		/** @type {Record<string, Record<string, Record<string, number>>>} */
		const invertedResult = {};
		for ( const [ branch, metrics ] of Object.entries(
			results[ testSuite ]
		) ) {
			for ( const [ metric, value ] of Object.entries( metrics ) ) {
				invertedResult[ metric ] = invertedResult[ metric ] || {};
				invertedResult[ metric ][ branch ] = value;
			}
		}

		/** @type {Record<string, Record<string, string>>} */
		const printedResult = {};
		for ( const [ metric, branch ] of Object.entries( invertedResult ) ) {
			printedResult[ metric ] = {};
			for ( const [ branchName, data ] of Object.entries( branch ) ) {
				printedResult[ metric ][ branchName ] = printStats(
					metric,
					data
				);
			}

			// A metric can be missing on one branch when its test skipped
			// there, such as a comparison build that predates the feature.
			if (
				branches.length === 2 &&
				branches.every( ( name ) => branch[ name ] )
			) {
				const [ branch1, branch2 ] = branches;
				const value1 = branch[ branch1 ].q50;
				const value2 = branch[ branch2 ].q50;
				const percentageChange = fixed(
					( ( value1 - value2 ) / value2 ) * 100
				);
				printedResult[ metric ][ '% Change' ] =
					`${ percentageChange }%`;
			}
		}

		// Print the results.
		console.table( printedResult );

		// Use yet another structure to generate a Markdown table.

		const rows = [];

		for ( const [ metric, resultBranches ] of Object.entries(
			printedResult
		) ) {
			/**
			 * @type {Record< string, string >}
			 */
			const row = {
				Metric: metric,
			};

			for ( const [ branch, value ] of Object.entries(
				resultBranches
			) ) {
				row[ branch ] = value;
			}
			rows.push( row );
		}

		summaryMarkdown += `**${ testSuite }**\n\n`;
		// Every row names its columns, so a metric missing on one branch leaves
		// an empty cell instead of moving the other branch's value into it.
		const headers = [ 'Metric', ...branches ];
		if ( branches.length === 2 ) {
			headers.push( '% Change' );
		}
		summaryMarkdown += `${ formatAsMarkdownTable( headers, rows ) }\n`;
	}

	fs.writeFileSync(
		path.join( ARTIFACTS_PATH, 'summary.md' ),
		summaryMarkdown
	);
}

module.exports = {
	formatAsMarkdownTable,
	runPerformanceTests,
};
