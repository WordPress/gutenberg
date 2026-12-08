// Playwright fixtures use `use()` which is not a React hook.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'path';
import { test as base, expect, chromium } from '@playwright/test';
import type { ConsoleMessage } from '@playwright/test';
import {
	Admin,
	Editor,
	PageUtils,
	RequestUtils,
	Metrics,
	Lighthouse,
} from './index';

const STORAGE_STATE_PATH =
	process.env.STORAGE_STATE_PATH ||
	path.join( process.cwd(), 'artifacts/storage-states/admin.json' );

/**
 * Set of console logging types observed to protect against unexpected yet
 * handled (i.e. not catastrophic) errors or warnings. Each key corresponds
 * to the Playwright ConsoleMessage type, its value the corresponding function
 * on the console global object.
 */
const OBSERVED_CONSOLE_MESSAGE_TYPES = [ 'warn', 'error' ] as const;

/**
 * Adds a page event handler to emit uncaught exception to process if one of
 * the observed console logging types is encountered.
 *
 * @param message The console message.
 */
function observeConsoleLogging( message: ConsoleMessage ) {
	const type = message.type();
	if (
		! OBSERVED_CONSOLE_MESSAGE_TYPES.includes(
			type as ( typeof OBSERVED_CONSOLE_MESSAGE_TYPES )[ number ]
		)
	) {
		return;
	}

	const text = message.text();

	// An exception is made for _blanket_ deprecation warnings: Those
	// which log regardless of whether a deprecated feature is in use.
	if ( text.includes( 'This is a global warning' ) ) {
		return;
	}

	// A chrome advisory warning about SameSite cookies is informational
	// about future changes, tracked separately for improvement in core.
	//
	// See: https://core.trac.wordpress.org/ticket/37000
	// See: https://www.chromestatus.com/feature/5088147346030592
	// See: https://www.chromestatus.com/feature/5633521622188032
	if (
		text.includes( 'A cookie associated with a cross-site resource' ) ||
		text.includes(
			'https://developer.mozilla.org/docs/Web/HTTP/Headers/Set-Cookie/SameSite'
		)
	) {
		return;
	}

	// Viewing posts on the front end can result in this error, which
	// has nothing to do with Gutenberg.
	if ( text.includes( 'net::ERR_UNKNOWN_URL_SCHEME' ) ) {
		return;
	}

	// TODO: Not implemented yet.
	// Network errors are ignored only if we are intentionally testing
	// offline mode.
	// if (
	// 	text.includes( 'net::ERR_INTERNET_DISCONNECTED' ) &&
	// 	isOfflineMode()
	// ) {
	// 	return;
	// }

	// As of WordPress 5.3.2 in Chrome 79, navigating to the block editor
	// (Posts > Add New) will display a console warning about
	// non - unique IDs.
	// See: https://core.trac.wordpress.org/ticket/23165
	if ( text.includes( 'elements with non-unique id #_wpnonce' ) ) {
		return;
	}

	// Ignore all JQMIGRATE (jQuery migrate) deprecation warnings.
	if ( text.includes( 'JQMIGRATE' ) ) {
		return;
	}

	// https://bugzilla.mozilla.org/show_bug.cgi?id=1404468
	if (
		text.includes( 'Layout was forced before the page was fully loaded' )
	) {
		return;
	}

	// Deprecated warnings coming from the third-party libraries.
	if ( text.includes( 'MouseEvent.moz' ) ) {
		return;
	}

	const logFunction =
		type as ( typeof OBSERVED_CONSOLE_MESSAGE_TYPES )[ number ];

	// Forward browser console output to the test runner for reporting.
	// eslint-disable-next-line no-console
	console[ logFunction ]( text );
}

const test = base.extend<
	{
		admin: Admin;
		editor: Editor;
		pageUtils: PageUtils;
		snapshotConfig: void;
		metrics: Metrics;
		lighthouse: Lighthouse;
	},
	{
		requestUtils: RequestUtils;
		lighthousePort: number;
	}
>( {
	admin: async ( { page, pageUtils, editor }, use ) => {
		await use( new Admin( { page, pageUtils, editor } ) );
	},
	editor: async ( { page }, use ) => {
		await use( new Editor( { page } ) );
	},
	page: async ( { page, baseURL }, use ) => {
		page.on( 'console', observeConsoleLogging );

		// Playwright resolves root-relative URLs against the origin only,
		// dropping any subdirectory from `baseURL`. Resolve them against the
		// full `baseURL` instead so tests work on subdirectory installs.
		const originalGoto = page.goto.bind( page );
		page.goto = ( url, options ) => {
			if (
				baseURL &&
				typeof url === 'string' &&
				url.startsWith( '/' ) &&
				! url.startsWith( '//' )
			) {
				const normalizedBaseURL = baseURL.endsWith( '/' )
					? baseURL
					: `${ baseURL }/`;
				url = new URL( url.slice( 1 ), normalizedBaseURL ).href;
			}
			return originalGoto( url, options );
		};

		await use( page );

		// Clear local storage after each test.
		// This needs to be wrapped with a try/catch because it can fail when
		// the test is skipped (e.g. via fixme).
		try {
			await page.evaluate( () => {
				window.localStorage.clear();
			} );
		} catch {
			// noop.
		}

		await page.close();
	},
	pageUtils: async ( { page, browserName }, use ) => {
		await use( new PageUtils( { page, browserName } ) );
	},
	requestUtils: [
		async ( {}, use, workerInfo ) => {
			const requestUtils = await RequestUtils.setup( {
				baseURL: workerInfo.project.use.baseURL,
				storageStatePath: STORAGE_STATE_PATH,
			} );

			await use( requestUtils );
		},
		{ scope: 'worker', auto: true },
	],
	// Spins up a new browser for use by the Lighthouse fixture
	// so that Lighthouse can connect to the debugging port.
	// As a worker-scoped fixture, this will only launch 1
	// instance for the whole test worker, so multiple tests
	// will share the same instance with the same port.
	lighthousePort: [
		async ( {}, use ) => {
			const profileDir = await mkdtemp(
				path.join( tmpdir(), 'wp-lighthouse-' )
			);
			try {
				// Chromium binds an available port and writes it to the profile.
				const context = await chromium.launchPersistentContext(
					profileDir,
					{
						args: [ '--remote-debugging-port=0' ],
						viewport: null,
					}
				);
				try {
					const endpoint = await readFile(
						path.join( profileDir, 'DevToolsActivePort' ),
						'utf8'
					);
					const port = Number( endpoint.split( '\n', 1 )[ 0 ] );
					if (
						! Number.isInteger( port ) ||
						port < 1 ||
						port > 65535
					) {
						throw new Error(
							'Chromium reported an invalid debugging port for Lighthouse.'
						);
					}
					await use( port );
				} finally {
					await context.close();
				}
			} finally {
				await rm( profileDir, {
					recursive: true,
					force: true,
					maxRetries: 3,
				} );
			}
		},
		{ scope: 'worker' },
	],
	lighthouse: async ( { page, lighthousePort }, use ) => {
		await use( new Lighthouse( { page, port: lighthousePort } ) );
	},
	metrics: async ( { page }, use ) => {
		await use( new Metrics( { page } ) );
	},
} );

export { test, expect };
