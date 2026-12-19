import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import fallbacks from '../../prebuilt/js/design-token-fallbacks.mjs';
import { DEFAULT_SEED_COLORS } from '../color-ramps';
import { SHADOW_LEVELS, shadowTokensCSS, getShadowScale } from '../shadow';

type SourceLayer = {
	color: { components: number[]; alpha: number };
	offsetX: { value: number };
	offsetY: { value: number };
	blur: { value: number };
	spread: { value: number };
};

const shadowSource: Record< string, { $value?: SourceLayer[] } > = JSON.parse(
	readFileSync(
		new URL( '../../tokens/shadow.json', import.meta.url ),
		'utf8'
	)
)[ 'wpds-shadow' ].outer;

/**
 * The token build shortens hex colors where it can (`#ffffff00` → `#fff0`),
 * so expand them before comparing.
 *
 * @param value A CSS value that may contain short hex colors.
 */
const expandHex = ( value: string ) =>
	value.replace(
		/#([0-9a-f])([0-9a-f])([0-9a-f])([0-9a-f])?\b/gi,
		( _, r, g, b, a = 'f' ) =>
			`#${ r }${ r }${ g }${ g }${ b }${ b }${ a }${ a }`
	);

describe( 'shadow', () => {
	it( 'uses the same layers as the token source', () => {
		const sourceLevels = Object.fromEntries(
			Object.entries( shadowSource ).flatMap( ( [ level, token ] ) =>
				token.$value
					? [
							[
								level,
								token.$value.map( ( layer ) => ( {
									// The runtime only writes black layers with no x offset.
									color: layer.color.components,
									offsetX: layer.offsetX.value,
									spread: layer.spread.value,
									offsetY: layer.offsetY.value,
									blur: layer.blur.value,
									opacity: layer.color.alpha,
								} ) ),
							],
						]
					: []
			)
		);
		const runtimeLevels = Object.fromEntries(
			Object.entries( SHADOW_LEVELS ).map( ( [ level, layers ] ) => [
				level,
				layers.map( ( { offsetY, blur, spread = 0, opacity } ) => ( {
					color: [ 0, 0, 0 ],
					offsetX: 0,
					spread,
					offsetY,
					blur,
					opacity,
				} ) ),
			] )
		);

		expect( runtimeLevels ).toEqual( sourceLevels );
	} );

	it( 'matches the static shadow tokens for the default background', () => {
		const staticShadowTokens = Object.entries( fallbacks )
			.filter( ( [ name ] ) => name.startsWith( '--wpds-shadow-outer-' ) )
			.map( ( [ name, value ] ) => [ name, expandHex( value ) ] );

		expect(
			Object.fromEntries(
				shadowTokensCSS( DEFAULT_SEED_COLORS.background )
			)
		).toEqual( Object.fromEntries( staticShadowTokens ) );
	} );

	it( 'strengthens shadows as the background gets darker', () => {
		expect( getShadowScale( '#ffffff' ) ).toBe( 1 );
		expect( getShadowScale( '#bbbbbb' ) ).toBe( 1.3 );
		expect( getShadowScale( '#777777' ) ).toBe( 1.9 );
		expect( getShadowScale( '#3d3d3d' ) ).toBe( 3.2 );
	} );

	it( 'caps the scale on the darkest backgrounds', () => {
		expect( getShadowScale( '#1e1e1e' ) ).toBe( 5 );
		expect( getShadowScale( '#000000' ) ).toBe( 5 );
	} );

	it( 'caps each soft layer at 25% opacity, but not the edge', () => {
		const lg = Object.fromEntries( shadowTokensCSS( '#000000' ) )[
			'--wpds-shadow-outer-lg'
		];
		expect( lg ).toBe(
			'0px 0px 0px 1px #ffffff1a, 0px 1px 1px #0000004d, 0px 5px 15px #00000040, 0px 15px 27px #00000040, 0px 30px 36px #00000033, 0px 50px 43px #0000001a'
		);
	} );

	it( 'starts every level with a ring that turns white on dark backgrounds', () => {
		const edge = ( background: string ) =>
			new Set(
				shadowTokensCSS( background ).map( ( [ , value ] ) =>
					value.split( ', ' ).slice( 0, 2 ).join( ', ' )
				)
			);

		expect( [ ...edge( '#ffffff' ) ] ).toEqual( [
			'0px 0px 0px 1px #00000014, 0px 1px 1px #0000000f',
		] );
		expect( [ ...edge( '#1e1e1e' ) ] ).toEqual( [
			'0px 0px 0px 1px #ffffff1a, 0px 1px 1px #0000004d',
		] );
	} );
} );
