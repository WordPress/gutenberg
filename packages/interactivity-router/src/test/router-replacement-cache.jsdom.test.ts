import { expect, it, vi } from 'vitest';
import { hydrateRegions } from '../../../interactivity/src/hydration';
import { renderHTML } from '../../../interactivity/src/render';

import { store } from '../../../interactivity/src/store';
import '../../../interactivity/src/directives';

await vi.hoisted( async () => {
	await import( './fixtures/jsdom-setup' );
} );

/* eslint-disable @wordpress/wp-global-usage */
( globalThis as { SCRIPT_DEBUG?: boolean } ).SCRIPT_DEBUG = false;
/* eslint-enable @wordpress/wp-global-usage */

it( 'restores the cached initial router region after sibling root replacement', async () => {
	const namespace = 'test/router-replacement-cache';
	store( namespace, {} );
	const initialURL = window.location.href;
	document.body.innerHTML = `<section id="cache-original" data-wp-interactive="${ namespace }"></section>`;
	const pending = hydrateRegions();
	renderHTML(
		'#cache-original',
		`<section data-wp-interactive="${ namespace }" data-wp-router-region="replacement-cache"><p>initial region</p></section><section data-wp-interactive="${ namespace }">neighbor</section>`,
		{ mode: 'replace' }
	);
	await pending;
	const { actions } = await import( '../index' );
	await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
	await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
	await actions.navigate( '/replacement-cache-next', {
		html: `<!doctype html><html><head><title>next</title></head><body><section data-wp-interactive="${ namespace }" data-wp-router-region="replacement-cache"><p>next region</p></section></body></html>`,
	} );
	await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
	expect( document.body ).toHaveTextContent( 'next region' );
	await actions.navigate( initialURL );
	await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
	expect( document.body ).toHaveTextContent( 'initial region' );
} );
