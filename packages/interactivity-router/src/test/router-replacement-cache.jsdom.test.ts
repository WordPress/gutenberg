import { expect, it, vi } from 'vitest';
import { hydrateRegions } from '../../../interactivity/src/hydration';
import { renderHTML } from '../../../interactivity/src/render';
import { store } from '../../../interactivity/src/store';
import '../../../interactivity/src/directives';
import { nextFrames, quiet, traverseTo } from './fixtures/helpers';

await vi.hoisted( async () => {
	await import( './fixtures/jsdom-setup' );
} );

/* eslint-disable @wordpress/wp-global-usage */
( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = false;
/* eslint-enable @wordpress/wp-global-usage */

it( 'restores the cached initial router region after root replacement', async () => {
	const namespace = 'test/router-replacement-cache';
	const { state } = store( namespace, {
		state: { clicks: 0 },
		actions: {
			increment() {
				state.clicks += 1;
			},
		},
	} );
	const initialURL = window.location.href;
	document.body.innerHTML = `<section id="cache-original" data-wp-interactive="${ namespace }"></section>`;
	const pending = hydrateRegions();
	renderHTML(
		'#cache-original',
		`<section data-wp-interactive="${ namespace }" data-wp-router-region="replacement-cache"><p>initial region</p></section>`,
		{ mode: 'replace' }
	);
	await pending;
	const { actions } = await import( '../index' );
	await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
	await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
	const region = document.querySelector( '[data-wp-router-region]' )!;
	const localButton = `<button data-wp-key="local" data-wp-on--click="actions.increment" data-wp-text="state.clicks"></button>`;
	expect( renderHTML( region, localButton ) ).toBe( true );
	await nextFrames();
	const button = region.querySelector( 'button' )!;
	button.click();
	await nextFrames();
	expect( button ).toHaveTextContent( '1' );
	expect( renderHTML( region, '<p>local update</p>' ) ).toBe( true );
	await nextFrames();
	expect( region.querySelector( 'button' ) ).toBe( button );
	expect( button ).toHaveTextContent( '1' );
	await actions.navigate( '/replacement-cache-next', {
		...quiet,
		html: `<!doctype html><html><head><title>next</title></head><body><section data-wp-interactive="${ namespace }" data-wp-router-region="replacement-cache"><p>next region</p></section></body></html>`,
	} );
	await nextFrames();
	expect( document.body ).toHaveTextContent( 'next region' );
	traverseTo( initialURL );
	await nextFrames();
	expect( document.body ).toHaveTextContent( 'initial region' );
	expect( document.querySelector( 'button' ) ).toBeNull();
	const restoredRegion = document.querySelector( '[data-wp-router-region]' )!;
	expect( renderHTML( restoredRegion, localButton ) ).toBe( true );
	await nextFrames();
	const restoredButton = restoredRegion.querySelector( 'button' )!;
	restoredButton.click();
	await nextFrames();
	expect( restoredButton ).toHaveTextContent( '2' );
	await actions.navigate( '/replacement-cache-fresh', {
		...quiet,
		html: `<!doctype html><html><head><title>fresh</title></head><body><section data-wp-interactive="${ namespace }" data-wp-router-region="replacement-cache"><p>fresh region</p></section></body></html>`,
	} );
	await nextFrames();
	expect( document.body ).toHaveTextContent( 'fresh region' );
	expect( document.querySelector( 'button' ) ).toBeNull();
} );
