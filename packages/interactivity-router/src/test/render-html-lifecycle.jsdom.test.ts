import { beforeEach, expect, it, vi } from 'vitest';
import { store } from '@wordpress/interactivity';
import { actions } from '../index';
import { renderHTML } from '../../../interactivity/src/render';
import { hydrateRegions } from '../../../interactivity/src/hydration';
import { nextFrames, pageHtml, quiet } from './fixtures/helpers';

await vi.hoisted( async () => {
	await import( './fixtures/jsdom-setup' );
} );

beforeEach( () => {
	vi.stubGlobal( 'SCRIPT_DEBUG', false );
	document.body.innerHTML = '';
} );

it.each( [ false, true ] )(
	'rejects replacing a navigated router region without changing it (nested: %s)',
	async ( nested ) => {
		const namespace = `test/render-html-region-${ nested }`;
		const id = `render-html-region-${ nested }`;
		store( namespace, {} );
		const region = ( text: string ) =>
			`<section id="region" data-wp-key="region" data-wp-interactive="${ namespace }" data-wp-router-region="${ id }"><p>${ text }</p></section>`;
		document.body.innerHTML = nested
			? `<main data-wp-interactive="${ namespace }">${ region( 'initial' ) }</main>`
			: region( 'initial' );
		await hydrateRegions();
		await actions.navigate( `/region-replacement-${ nested }`, {
			...quiet,
			html: pageHtml( region( 'destination' ) ),
		} );
		await nextFrames();
		const target = document.querySelector( '#region' )!;
		expect(
			renderHTML( target, region( 'replacement' ), { mode: 'replace' } )
		).toBe( false );
		expect( document.querySelector( '#region' ) ).toBe( target );
		expect( target ).toHaveTextContent( 'destination' );
		expect(
			renderHTML( target, '<p>updated contents</p>', { mode: 'inner' } )
		).toBe( true );
		expect( target ).toHaveTextContent( 'updated contents' );
	}
);
