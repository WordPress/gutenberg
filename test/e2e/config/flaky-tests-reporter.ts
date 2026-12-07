/**
 * A **flaky** test is defined as a test which passed after auto-retrying.
 * - By default, all tests run once if they pass.
 * - If a test fails, it will automatically re-run at most 2 times.
 * - If it pass after retrying (below 2 times), then it's marked as **flaky**
 *   but displayed as **passed** in the original test suite.
 * - If it fail all 3 times, then it's a **failed** test.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';

type FormattedTestResult = Omit< TestResult, 'steps' >;

// Remove "steps" to prevent stringify circular structure.
function formatTestResult( testResult: TestResult ): FormattedTestResult {
	const result = { ...testResult, steps: undefined };
	delete result.steps;
	return result;
}

// An optional label identifying the run profile (e.g. a specific provider).
// When set, it's appended to the reported title and baked into the report
// filename so that reports from separate jobs running the same test titles
// don't collide when their artifacts are merged. Left unset by the default
// suite, which keeps its existing behavior unchanged.
const reportLabel = process.env.FLAKY_TESTS_REPORT_LABEL;

class FlakyTestsReporter implements Reporter {
	failingTestCaseResults = new Map< string, FormattedTestResult[] >();

	onBegin() {
		try {
			fs.mkdirSync( 'flaky-tests' );
		} catch ( err ) {
			if (
				err instanceof Error &&
				( err as NodeJS.ErrnoException ).code === 'EEXIST'
			) {
				// Ignore the error if the directory already exists.
			} else {
				throw err;
			}
		}
	}

	onTestEnd( test: TestCase, testCaseResult: TestResult ) {
		const testPath = test.location.file;
		const testTitle = test.title;
		const testId = test.id;

		switch ( test.outcome() ) {
			case 'unexpected': {
				if ( ! this.failingTestCaseResults.has( testId ) ) {
					this.failingTestCaseResults.set( testId, [] );
				}
				this.failingTestCaseResults
					.get( testId )!
					.push( formatTestResult( testCaseResult ) );
				break;
			}
			case 'flaky': {
				const reportedTitle = reportLabel
					? `${ testTitle } (${ reportLabel })`
					: testTitle;

				const reportId = createHash( 'sha256' )
					.update( JSON.stringify( [ testId, reportLabel ?? '' ] ) )
					.digest( 'hex' );

				fs.writeFileSync(
					`flaky-tests/${ reportId }.json`,
					JSON.stringify( {
						version: 1,
						runner: '@playwright/test',
						title: reportedTitle,
						path: testPath,
						results: this.failingTestCaseResults.get( testId ),
					} ),
					'utf-8'
				);
				break;
			}
			default:
				break;
		}
	}

	onEnd() {
		this.failingTestCaseResults.clear();
	}

	printsToStdio() {
		return false;
	}
}

module.exports = FlakyTestsReporter;
