import { describe, expect, it } from 'vitest';
import { resolveTemplatePartTheme } from '../resolve-template-part-theme';

describe( 'resolveTemplatePartTheme', () => {
	const childTheme = { stylesheet: 'child', template: 'parent' };
	const standaloneTheme = { stylesheet: 'parent', template: 'parent' };

	it( 'returns the active stylesheet when there is no theme attribute', () => {
		expect( resolveTemplatePartTheme( undefined, childTheme ) ).toBe(
			'child'
		);
		expect( resolveTemplatePartTheme( undefined, standaloneTheme ) ).toBe(
			'parent'
		);
	} );

	it( 'returns the active stylesheet when the theme attribute names the parent theme', () => {
		expect( resolveTemplatePartTheme( 'parent', childTheme ) ).toBe(
			'child'
		);
	} );

	it( 'keeps the theme attribute when it names the active stylesheet', () => {
		expect( resolveTemplatePartTheme( 'child', childTheme ) ).toBe(
			'child'
		);
	} );

	it( 'keeps the theme attribute when it names an unrelated theme', () => {
		expect( resolveTemplatePartTheme( 'other', childTheme ) ).toBe(
			'other'
		);
	} );

	it( 'returns the theme attribute unchanged while the active theme is unknown', () => {
		expect( resolveTemplatePartTheme( 'parent', undefined ) ).toBe(
			'parent'
		);
		expect(
			resolveTemplatePartTheme( undefined, undefined )
		).toBeUndefined();
	} );
} );
