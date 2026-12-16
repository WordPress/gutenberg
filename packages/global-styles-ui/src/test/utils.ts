import { describe, expect, it } from 'vitest';
import type { StyleVariation } from '@wordpress/global-styles-engine';
import {
	filterVariationByProperties,
	getNewIndexFromPresets,
	getValidPseudoStates,
	putCurrentVariationFirst,
} from '../utils';

const validPresets: Record< string, Array< { slug?: unknown } > > = {
	single: [ { slug: 'preset-1' } ],
	multiple: [ { slug: 'preset-1' }, { slug: 'preset-2' } ],
	withGaps: [ { slug: 'preset-1' }, { slug: 'preset-3' } ],
	mixedPrefixes: [
		{ slug: 'preset-1' },
		{ slug: 'shadow-2' },
		{ slug: 'preset-3' },
	],
	nonStringSlug: [ { slug: 'preset-1' }, { slug: 2 } ],
	emptyArray: [],
};

const invalidPresets: Record< string, unknown[] > = {
	noMatch: [ { slug: 'preset-alpha' }, { slug: 'preset-beta' } ],
	emptySlug: [ { slug: '' } ],
	nullSlug: [ { slug: null } ],
	undefinedSlug: [ { slug: undefined } ],
	nonObjectElements: [ 'preset-1' ],
};

const getExpectedIndex = (
	presetKey: string,
	presets: Array< { slug?: unknown } >
) => {
	if ( presetKey === 'withGaps' ) {
		return 4;
	}
	if ( presetKey === 'mixedPrefixes' ) {
		return 4;
	}
	if ( presetKey === 'nonStringSlug' ) {
		return 2;
	}
	return presets.length + 1;
};

describe( 'getNewIndexFromPresets', () => {
	Object.entries( validPresets ).forEach( ( [ presetKey, presets ] ) => {
		describe( `test valid preset format: ${ presetKey }`, () => {
			const newIndex = getNewIndexFromPresets( presets, 'preset-' );
			it( `should return correct new index for ${ presetKey }`, () => {
				const expectedIndex = getExpectedIndex( presetKey, presets );
				expect( newIndex ).toBe( expectedIndex );
			} );
		} );
	} );

	Object.entries( invalidPresets ).forEach( ( [ presetKey, presets ] ) => {
		describe( `test invalid preset format: ${ presetKey }`, () => {
			const newIndex = getNewIndexFromPresets( presets, 'preset-' );
			it( `should return 1 for ${ presetKey }`, () => {
				expect( newIndex ).toBe( 1 );
			} );
		} );
	} );
} );

describe( 'getValidPseudoStates', () => {
	it( 'offers hover, focus, focus-visible and active for the Navigation Link block', () => {
		expect(
			getValidPseudoStates( 'core/navigation-link' ).map(
				( state ) => state.value
			)
		).toEqual( [ ':hover', ':focus', ':focus-visible', ':active' ] );
	} );
} );

describe( 'filterVariationByProperties', () => {
	const palette = [ { slug: 'base', color: '#000000', name: 'Base' } ];
	const fontFamilies = [
		{ slug: 'serif', fontFamily: 'Georgia, serif', name: 'Serif' },
	];

	const bold: StyleVariation = {
		title: 'Bold',
		description: 'Dark colors and a serif font.',
		settings: {
			color: { palette: { theme: palette } },
			typography: { fontFamilies: { theme: fontFamilies } },
		},
		styles: {
			color: { background: '#000000', text: '#ffffff' },
			typography: { fontSize: '20px' },
			elements: {
				link: {
					color: { text: '#ff0000' },
					typography: { fontWeight: '700' },
				},
			},
			spacing: { blockGap: '2rem' },
		},
	};

	it( 'keeps only the given properties, in settings and styles', () => {
		const { settings, styles } = filterVariationByProperties( bold, [
			'color',
		] );

		expect( settings ).toEqual( {
			color: { palette: { theme: palette } },
		} );
		expect( styles ).toEqual( {
			color: { background: '#000000', text: '#ffffff' },
			elements: { link: { color: { text: '#ff0000' } } },
		} );
	} );

	it( 'keeps the title and description', () => {
		const { title, description } = filterVariationByProperties( bold, [
			'typography',
		] );

		expect( title ).toBe( 'Bold' );
		expect( description ).toBe( 'Dark colors and a serif font.' );
	} );

	it( 'sets the description to undefined when the variation has none', () => {
		const { description, ...noDescription } = bold;

		// Merging the result must not keep another variation's description.
		expect(
			filterVariationByProperties( noDescription, [ 'color' ] )
		).toHaveProperty( 'description', undefined );
	} );

	it( 'returns only the title and description when the variation holds none of the properties', () => {
		const typographyOnly: StyleVariation = {
			title: 'Serif',
			settings: {
				typography: { fontFamilies: { theme: fontFamilies } },
			},
			styles: { typography: { fontSize: '20px' } },
		};

		expect(
			filterVariationByProperties( typographyOnly, [ 'color' ] )
		).toStrictEqual( { title: 'Serif', description: undefined } );
	} );

	it( 'leaves out arrays outside the given properties, instead of turning them into objects', () => {
		// The theme.json types don't allow this shape, but a host can pass it.
		const withStops = {
			title: 'Stops',
			settings: {
				color: { palette: { theme: palette } },
				custom: { stops: [ { color: '#ffffff', position: 90 } ] },
			},
		} as unknown as StyleVariation;

		expect(
			filterVariationByProperties( withStops, [ 'color' ] ).settings
		).toStrictEqual( { color: { palette: { theme: palette } } } );
	} );

	it( 'leaves the given variation unchanged', () => {
		const { description, ...noDescription } = bold;
		// Copies, so no other test's use of the fixture can affect this one.
		const variations = structuredClone( [ bold, noDescription ] );
		const before = structuredClone( variations );

		variations.forEach( ( variation ) =>
			filterVariationByProperties( variation, [ 'color' ] )
		);

		expect( variations ).toStrictEqual( before );
	} );
} );

describe( 'putCurrentVariationFirst', () => {
	const withBase = ( title: string, color: string ): StyleVariation => ( {
		title,
		settings: {
			color: {
				palette: { theme: [ { slug: 'base', color, name: 'Base' } ] },
			},
		},
		styles: { spacing: { blockGap: '2rem' } },
	} );
	const warm = withBase( 'Warm', '#fbf7f0' );
	const night = withBase( 'Night', '#141414' );
	const ocean = withBase( 'Ocean', '#003366' );
	// The site's colors, which are Night's.
	const current = withBase( 'Current', '#141414' );

	it( 'moves the variation that matches the current one to the front, marked current, and keeps the rest in order', () => {
		expect(
			putCurrentVariationFirst( [ warm, night, ocean ], current, [
				'color',
			] )
		).toEqual( [
			{ variation: night, isCurrent: true },
			{ variation: warm, isCurrent: false },
			{ variation: ocean, isCurrent: false },
		] );
	} );

	it( 'puts the current variation first, unmarked, when none match', () => {
		const custom = withBase( 'Current', '#ff0000' );

		expect(
			putCurrentVariationFirst( [ warm, night ], custom, [ 'color' ] )
		).toEqual( [
			{ variation: custom, isCurrent: false },
			{ variation: warm, isCurrent: false },
			{ variation: night, isCurrent: false },
		] );
	} );

	it( 'compares only the given properties', () => {
		const nightWithFonts: StyleVariation = {
			...night,
			styles: { typography: { fontSize: '20px' } },
		};

		expect(
			putCurrentVariationFirst( [ warm, nightWithFonts ], current, [
				'color',
			] )[ 0 ]
		).toEqual( { variation: nightWithFonts, isCurrent: true } );
	} );

	it( 'moves only the first match when two variations match', () => {
		const nightAgain = { ...night, title: 'Night again' };

		expect(
			putCurrentVariationFirst( [ warm, night, nightAgain ], current, [
				'color',
			] )
		).toEqual( [
			{ variation: night, isCurrent: true },
			{ variation: warm, isCurrent: false },
			{ variation: nightAgain, isCurrent: false },
		] );
	} );

	it( 'leaves the given variations unchanged', () => {
		const variations = [ warm, night ];
		const before = structuredClone( { variations, current } );

		putCurrentVariationFirst( variations, current, [ 'color' ] );

		expect( { variations, current } ).toStrictEqual( before );
	} );
} );
