/**
 * data-wp-context Provider value stability.
 *
 * A fresh Provider value on every render re-renders every directive consumer
 * below it. This suite proves the value is rebuilt only when its directive
 * entries or inherited context change, without using renderHTML().
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { store } from '../../store';
import { hydrateRegions } from '../../hydration';
import '../index'; // Registers all core directives.

const NS = 'test/context-provider-stability';

let renders = 0;

const { state } = store( NS, {
	state: { trigger: 0 },
	callbacks: {
		countRender() {
			renders += 1;
			return `render ${ renders }`;
		},
	},
} );

const flush = async () => {
	await new Promise( ( r ) => setTimeout( r, 0 ) );
	await new Promise( ( r ) => requestAnimationFrame( r ) );
	await new Promise( ( r ) => requestAnimationFrame( r ) );
};

beforeEach( () => {
	document.body.innerHTML = '';
	renders = 0;
	state.trigger = 0;
} );

afterEach( () => {
	document.body.innerHTML = '';
} );

describe( 'data-wp-context Provider value', () => {
	it( 'does not re-render unrelated descendants on an unrelated store change', async () => {
		document.body.innerHTML = `
			<div data-wp-interactive="${ NS }" data-wp-context='{ "a": 1 }'>
				<p data-wp-text="callbacks.countRender"></p>
				<p data-wp-text="state.trigger"></p>
			</div>
		`;
		await hydrateRegions();
		await flush();
		expect( renders ).toBe( 1 );

		state.trigger = 1;
		await flush();

		expect(
			document.querySelectorAll( '[data-wp-text]' )[ 1 ]?.textContent
		).toBe( '1' );
		expect( renders ).toBe( 1 );
	} );
} );
