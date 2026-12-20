import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { mockFetch, nextFrames, pageHtml } from './fixtures/helpers';

// Fills the jsdom gaps before `@wordpress/interactivity` evaluates.
await vi.hoisted( async () => {
	await import( './fixtures/jsdom-setup' );
} );

const speak = vi.fn();
let resolveA11yImport: () => void;
const a11yImportPromise = new Promise< void >( ( resolve ) => {
	resolveA11yImport = resolve;
} );

vi.mock( import( '@wordpress/a11y' ), async () => {
	await a11yImportPromise;
	return { speak };
} );

let actions: ( typeof import( '../index' ) )[ 'actions' ];

beforeAll( async () => {
	document.body.insertAdjacentHTML(
		'beforeend',
		`<script id="wp-script-module-data-@wordpress/interactivity-router" type="application/json">${ JSON.stringify(
			{
				i18n: {
					loading: 'Loading page, please wait.',
					loaded: 'Page Loaded.',
				},
			}
		) }</script>`
	);
	( { actions } = await import( '../index' ) );
} );

afterEach( () => {
	speak.mockClear();
} );

const sleep = ( ms: number ) =>
	new Promise< void >( ( resolve ) => setTimeout( resolve, ms ) );

describe( 'a11ySpeak()', () => {
	test( 'skips a stale loading announcement when the page finishes before @wordpress/a11y resolves', async () => {
		const requests = mockFetch();
		const navigation = actions.navigate(
			'http://localhost/fast-after-400ms'
		);

		// Wait past the 400ms timer so `a11ySpeak( 'loading' )` starts importing `@wordpress/a11y`.
		await sleep( 420 );

		// Finish the navigation before `@wordpress/a11y` finishes loading.
		requests[ 0 ].respond( pageHtml( 'loaded' ) );
		await navigation;

		// Now let `@wordpress/a11y` resolve: only the latest ("Page Loaded.") message should speak.
		resolveA11yImport();
		await vi.waitFor( () => expect( speak ).toHaveBeenCalled() );
		await nextFrames();

		expect( speak.mock.calls ).toEqual( [ [ 'Page Loaded.' ] ] );
	} );

	test( 'announces loading and then loaded when loading settles before the page finishes', async () => {
		resolveA11yImport();
		const requests = mockFetch();
		const navigation = actions.navigate(
			'http://localhost/slow-navigation'
		);

		await sleep( 450 );
		await vi.waitFor( () =>
			expect( speak ).toHaveBeenCalledWith( 'Loading page, please wait.' )
		);

		requests[ 0 ].respond( pageHtml( 'slow-loaded' ) );
		await navigation;
		await vi.waitFor( () => expect( speak ).toHaveBeenCalledTimes( 2 ) );
		await nextFrames();

		expect( speak.mock.calls ).toEqual( [
			[ 'Loading page, please wait.' ],
			[ 'Page Loaded.' ],
		] );
	} );
} );
