import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import fallbacks from '../../prebuilt/js/design-token-fallbacks.mjs';
import { DEFAULT_SEED_COLORS } from '../color-ramps';
import {
	SHADOW_EDGE,
	SHADOW_SOFT,
	shadowTokensCSS,
	getShadowScale,
} from '../shadow';

type SourceLayer = {
	color: { components: number[]; alpha: number };
	offsetX: { value: number };
	offsetY: { value: number };
	blur: { value: number };
	spread: { value: number };
};

type ShadowToken = { $value: ( SourceLayer | string )[] };

const shadowSource: {
	edge: ShadowToken;
	soft: Record< string, ShadowToken >;
	outer: Record< string, ShadowToken >;
} = JSON.parse(
	readFileSync(
		new URL( '../../tokens/shadow.json', import.meta.url ),
		'utf8'
	)
)[ 'wpds-shadow' ];

/**
 * The runtime only writes black layers with no x offset, so compare the
 * source layers in the runtime's shape.
 *
 * @param token A shadow token from the source.
 */
const sourceLayers = ( token: ShadowToken ) =>
	( token.$value as SourceLayer[] ).map( ( layer ) => ( {
		color: layer.color.components,
		offsetX: layer.offsetX.value,
		spread: layer.spread.value,
		offsetY: layer.offsetY.value,
		blur: layer.blur.value,
		opacity: layer.color.alpha,
	} ) );

const runtimeLayers = (
	layers: {
		offsetY: number;
		blur: number;
		spread?: number;
		opacity: number;
	}[]
) =>
	layers.map( ( { offsetY, blur, spread = 0, opacity } ) => ( {
		color: [ 0, 0, 0 ],
		offsetX: 0,
		spread,
		offsetY,
		blur,
		opacity,
	} ) );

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
	it( 'uses the same edge and soft layers as the token source', () => {
		expect( runtimeLayers( SHADOW_EDGE ) ).toEqual(
			sourceLayers( shadowSource.edge )
		);
		expect(
			Object.fromEntries(
				Object.entries( SHADOW_SOFT ).map( ( [ level, layers ] ) => [
					level,
					runtimeLayers( layers ),
				] )
			)
		).toEqual(
			Object.fromEntries(
				Object.entries( shadowSource.soft ).map(
					( [ level, token ] ) => [ level, sourceLayers( token ) ]
				)
			)
		);
	} );

	it( 'builds every outer level in the source from the edge and its soft layers', () => {
		expect( shadowSource.outer ).toEqual(
			Object.fromEntries(
				Object.keys( SHADOW_SOFT ).map( ( level ) => [
					level,
					expect.objectContaining( {
						$value: [
							'{wpds-shadow.edge}',
							`{wpds-shadow.soft.${ level }}`,
						],
					} ),
				] )
			)
		);
	} );

	it( 'makes every outer level the edge followed by its soft layers', () => {
		for ( const background of [ '#ffffff', '#777777', '#1e1e1e' ] ) {
			const tokens = Object.fromEntries( shadowTokensCSS( background ) );
			for ( const level of Object.keys( SHADOW_SOFT ) ) {
				expect( tokens[ `--wpds-shadow-outer-${ level }` ] ).toBe(
					`${ tokens[ '--wpds-shadow-edge' ] }, ${
						tokens[ `--wpds-shadow-soft-${ level }` ]
					}`
				);
			}
		}
	} );

	it( 'matches the static shadow tokens for the default background', () => {
		const staticShadowTokens = Object.entries( fallbacks )
			.filter( ( [ name ] ) => name.startsWith( '--wpds-shadow-' ) )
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

	it( 'caps every black layer at 25% opacity', () => {
		const lg = Object.fromEntries( shadowTokensCSS( '#000000' ) )[
			'--wpds-shadow-outer-lg'
		];
		expect( lg ).toBe(
			'0px 0px 0px 1px #ffffff1a, 0px 1px 1px #00000040, 0px 5px 15px #00000040, 0px 15px 27px #00000040, 0px 30px 36px #00000033, 0px 50px 43px #0000001a'
		);
	} );

	it( 'starts the edge and every outer level with a ring that turns white on dark backgrounds', () => {
		const edge = ( background: string ) =>
			new Set(
				shadowTokensCSS( background )
					.filter( ( [ name ] ) => ! name.includes( '-soft-' ) )
					.map( ( [ , value ] ) =>
						value.split( ', ' ).slice( 0, 2 ).join( ', ' )
					)
			);

		expect( [ ...edge( '#ffffff' ) ] ).toEqual( [
			'0px 0px 0px 1px #00000014, 0px 1px 1px #0000000f',
		] );
		expect( [ ...edge( '#1e1e1e' ) ] ).toEqual( [
			'0px 0px 0px 1px #ffffff1a, 0px 1px 1px #00000040',
		] );
	} );
} );
