import { describe, expect, it } from 'vitest';
import type { GlobalStylesConfig } from '@wordpress/global-styles-engine';
import { removeVariationCss } from '../utils';

const variations = [
	{
		styles: {
			css: 'body { padding: 20px; }',
			blocks: { 'core/group': { css: '.a { margin: 0; }' } },
		},
	},
	{ styles: {} },
] as GlobalStylesConfig[];

describe( 'removeVariationCss', () => {
	it( 'returns an empty string when there is no CSS', () => {
		expect( removeVariationCss( undefined, variations ) ).toBe( '' );
	} );

	it( 'removes CSS copied from a theme variation', () => {
		expect(
			removeVariationCss( 'body { padding: 20px; } ', variations )
		).toBe( '' );
	} );

	it( 'keeps CSS written by the user', () => {
		expect(
			removeVariationCss(
				'body { padding: 20px; } p { color: red; }',
				variations
			)
		).toBe( 'p { color: red; }' );
	} );

	it( 'leaves CSS alone when no variation matches', () => {
		expect( removeVariationCss( 'p { color: red; }', variations ) ).toBe(
			'p { color: red; }'
		);
	} );

	it( 'removes block level variation CSS', () => {
		expect(
			removeVariationCss(
				'.a { margin: 0; } .b { top: 0; }',
				variations,
				'core/group'
			)
		).toBe( '.b { top: 0; }' );
	} );

	it( 'keeps a user selector that ends with a variation rule', () => {
		const css = '.x body { padding: 20px; }';

		expect( removeVariationCss( css, variations ) ).toBe( css );
	} );

	it( 'keeps a matching rule nested in a user block', () => {
		const css = '@media print { a { top: 0; } body { padding: 20px; } }';

		expect( removeVariationCss( css, variations ) ).toBe( css );
	} );

	it( 'keeps a longer value that starts with variation CSS', () => {
		const declarations = [
			{ styles: { css: 'color: red' } },
		] as GlobalStylesConfig[];

		expect( removeVariationCss( 'color: redwood', declarations ) ).toBe(
			'color: redwood'
		);
	} );

	it( 'removes repeated copies in any variation order', () => {
		const declarations = [
			{ styles: { css: 'color: red;' } },
			{ styles: { css: 'margin: 0;' } },
		] as GlobalStylesConfig[];

		expect(
			removeVariationCss(
				'margin: 0; color: red; color: red; top: 0;',
				declarations
			)
		).toBe( 'top: 0;' );
	} );
} );
