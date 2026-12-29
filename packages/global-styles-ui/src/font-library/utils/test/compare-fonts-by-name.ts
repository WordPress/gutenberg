import { describe, expect, it } from 'vitest';
import type { FontFamily } from '@wordpress/core-data';
import { compareFontsByName } from '../compare-fonts-by-name';

describe( 'compareFontsByName', () => {
	it( 'sorts font families by name', () => {
		const fonts = [
			{ name: 'Roboto', slug: 'roboto' },
			{ name: 'Inter', slug: 'inter' },
		] as FontFamily[];

		expect(
			fonts.sort( compareFontsByName ).map( ( f ) => f.name )
		).toEqual( [ 'Inter', 'Roboto' ] );
	} );

	it( 'sorts a preset with no name alongside complete presets', () => {
		// A theme.json preset with only `fontFace` has no `name`, `slug` or
		// `fontFamily`, so nothing can backfill its name.
		const fonts = [
			{ name: 'Roboto', slug: 'roboto' },
			{ fontFace: [ { fontFamily: 'Poppins' } ] },
			{ name: 'Inter', slug: 'inter' },
		] as FontFamily[];

		expect(
			fonts.sort( compareFontsByName ).map( ( f ) => f.name )
		).toEqual( [ undefined, 'Inter', 'Roboto' ] );
	} );
} );
