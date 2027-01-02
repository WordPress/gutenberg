import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerBlockType, unregisterBlockType } from '@wordpress/blocks';
import type { Block, BlockConfiguration } from '@wordpress/blocks';
import type { PanelStyle } from '../../components/global-styles/types';
import color, { addTransforms } from '../color';

vi.mock(
	import( '../../components/use-settings' ),
	async ( importOriginal ) => ( {
		...( await importOriginal() ),
		useSettings: () => [ [], [], [] ],
	} )
);

const BLOCK_NAME = 'test/color-background';

const colorValue = { color: { background: '#1d4d3a' } };
const colorGradientValue = {
	color: { gradient: 'linear-gradient(135deg, #1d4d3a 0%, #7fb069 100%)' },
};
const imageValue = {
	background: {
		backgroundImage: { url: 'https://example.com/image.jpg' },
	},
};
const gradientValue = {
	background: {
		gradient: 'linear-gradient(135deg, #f6d365 0%, #fda085 100%)',
	},
};

function registerWithSkip( {
	colorSkip,
	backgroundSkip,
	backgroundClip = true,
}: {
	colorSkip?: boolean | string[];
	backgroundSkip?: boolean | string[];
	backgroundClip?: boolean;
} = {} ) {
	// The test block needs no attributes or edit.
	registerBlockType( BLOCK_NAME, {
		apiVersion: 3,
		title: 'Test block',
		category: 'design',
		save: () => null,
		supports: {
			color: {
				background: true,
				gradients: true,
				__experimentalSkipSerialization: colorSkip,
			},
			background: {
				backgroundImage: true,
				gradient: true,
				backgroundClip,
				__experimentalSkipSerialization: backgroundSkip,
			},
		},
	} as unknown as BlockConfiguration );
}

function getClassNames( style: PanelStyle ) {
	const { result } = renderHook( () =>
		color.useBlockProps( { name: BLOCK_NAME, style } )
	);
	return result.current.className?.split( ' ' ) ?? [];
}

describe( 'color useBlockProps has-background', () => {
	afterEach( () => {
		unregisterBlockType( BLOCK_NAME );
	} );

	it( 'is not added for a background color when color is skipped', () => {
		registerWithSkip( { colorSkip: true } );
		expect( getClassNames( colorValue ) ).not.toContain( 'has-background' );
	} );

	it( 'is added for a background color when nothing is skipped', () => {
		registerWithSkip();
		expect( getClassNames( colorValue ) ).toContain( 'has-background' );
	} );

	it.each( [
		[ 'a background image', imageValue ],
		[ 'a background gradient', gradientValue ],
	] )(
		'is not added for %s when background is skipped',
		( _label, style ) => {
			registerWithSkip( { backgroundSkip: true } );
			expect( getClassNames( style ) ).not.toContain( 'has-background' );
		}
	);

	it.each( [
		[ 'a background image', imageValue ],
		[ 'a background gradient', gradientValue ],
	] )( 'is added for %s when nothing is skipped', ( _label, style ) => {
		registerWithSkip();
		expect( getClassNames( style ) ).toEqual( [ 'has-background' ] );
	} );

	it.each( [
		[ 'a color and a background image', colorValue, imageValue ],
		[ 'two gradients', colorGradientValue, gradientValue ],
	] )(
		'is added by the color for %s when only background is skipped',
		( _label, colorStyle, backgroundStyle ) => {
			registerWithSkip( { backgroundSkip: true } );
			expect(
				getClassNames( { ...colorStyle, ...backgroundStyle } )
			).toContain( 'has-background' );
		}
	);

	it.each( [
		[ 'a color and a background image', colorValue, imageValue ],
		[ 'two gradients', colorGradientValue, gradientValue ],
	] )(
		'is added by the background for %s when only color is skipped',
		( _label, colorStyle, backgroundStyle ) => {
			registerWithSkip( { colorSkip: true } );
			expect(
				getClassNames( { ...colorStyle, ...backgroundStyle } )
			).toEqual( [ 'has-background' ] );
		}
	);

	it( 'is added once when both supports serialize', () => {
		registerWithSkip();
		expect(
			getClassNames( { ...colorValue, ...imageValue } ).filter(
				( className ) => 'has-background' === className
			)
		).toHaveLength( 1 );
	} );

	it.each( [
		[ 'a background image', imageValue ],
		[ 'a background gradient', gradientValue ],
	] )( 'is not added for %s clipped to the text', ( _label, style ) => {
		registerWithSkip();
		expect(
			getClassNames( {
				background: { ...style.background, backgroundClip: 'text' },
			} )
		).not.toContain( 'has-background' );
	} );

	it( 'is added for a gradient clipped to a box', () => {
		registerWithSkip();
		expect(
			getClassNames( {
				background: {
					...gradientValue.background,
					backgroundClip: 'padding-box',
				},
			} )
		).toEqual( [ 'has-background' ] );
	} );

	it( 'is added for a text clip whose serialization is skipped', () => {
		registerWithSkip( { backgroundSkip: [ 'backgroundClip' ] } );
		expect(
			getClassNames( {
				background: {
					...gradientValue.background,
					backgroundClip: 'text',
				},
			} )
		).toEqual( [ 'has-background' ] );
	} );

	it( 'is not added for a background color clipped to the text', () => {
		registerWithSkip();
		expect(
			getClassNames( {
				...colorValue,
				background: { backgroundClip: 'text' },
			} )
		).not.toContain( 'has-background' );
	} );

	it( 'is added for a background color clipped to a box', () => {
		registerWithSkip();
		expect(
			getClassNames( {
				...colorValue,
				background: { backgroundClip: 'padding-box' },
			} )
		).toContain( 'has-background' );
	} );

	it( 'is added for a background color when the text clip is skipped', () => {
		registerWithSkip( { backgroundSkip: [ 'backgroundClip' ] } );
		expect(
			getClassNames( {
				...colorValue,
				background: { backgroundClip: 'text' },
			} )
		).toContain( 'has-background' );
	} );

	it( 'is added for a background color when the clip is unsupported', () => {
		registerWithSkip( { backgroundClip: false } );
		expect(
			getClassNames( {
				...colorValue,
				background: { backgroundClip: 'text' },
			} )
		).toContain( 'has-background' );
	} );

	it( 'is still added for a color gradient over a text clip', () => {
		registerWithSkip();
		expect(
			getClassNames( {
				...colorGradientValue,
				background: { backgroundClip: 'text' },
			} )
		).toContain( 'has-background' );
	} );

	it( 'follows the background gradient skip separately from the image', () => {
		registerWithSkip( { backgroundSkip: [ 'backgroundImage' ] } );
		expect(
			getClassNames( {
				background: {
					...imageValue.background,
					...gradientValue.background,
				},
			} )
		).toEqual( [ 'has-background' ] );
	} );
} );

describe( 'color addSaveProps', () => {
	const fontSizeValue = { typography: { fontSize: '20px' } };
	const linkValue = { elements: { link: { color: { text: '#1d4d3a' } } } };

	function registerWithLink( colorSkip?: string[] ) {
		// The test block needs no attributes or edit.
		registerBlockType( BLOCK_NAME, {
			apiVersion: 3,
			title: 'Test block',
			category: 'design',
			save: () => null,
			supports: {
				color: {
					gradients: true,
					link: true,
					__experimentalSkipSerialization: colorSkip,
				},
			},
		} as unknown as BlockConfiguration );
	}

	afterEach( () => {
		unregisterBlockType( BLOCK_NAME );
	} );

	it( 'adds no className key when only the link color serializes and none is set', () => {
		registerWithLink( [ 'text', 'background', 'gradients' ] );
		expect(
			color.addSaveProps( {}, BLOCK_NAME, { style: fontSizeValue } )
		).toStrictEqual( {} );
	} );

	it( 'adds has-link-color when only the link color serializes', () => {
		registerWithLink( [ 'text', 'background', 'gradients' ] );
		expect(
			color.addSaveProps( {}, BLOCK_NAME, {
				style: { ...fontSizeValue, ...linkValue },
			} )
		).toEqual( { className: 'has-link-color' } );
	} );

	it( 'still adds the className key when other colors serialize', () => {
		registerWithLink();
		expect(
			Object.keys(
				color.addSaveProps( {}, BLOCK_NAME, { style: fontSizeValue } )
			)
		).toEqual( [ 'className' ] );
	} );
} );

describe( 'color addTransforms', () => {
	function makeBlock( name: string, attributes: Record< string, unknown > ) {
		return {
			clientId: name,
			name,
			isValid: true,
			attributes,
			innerBlocks: [],
		} as unknown as Block;
	}

	beforeEach( () => {
		registerWithSkip();
	} );

	afterEach( () => {
		unregisterBlockType( BLOCK_NAME );
	} );

	it( 'copies a gradient from the source block', () => {
		const result = makeBlock( BLOCK_NAME, {} );
		const source = [ makeBlock( 'test/source', { gradient: 'vivid' } ) ];

		expect(
			addTransforms( result, source, 0, [ result ] ).attributes
		).toEqual( { gradient: 'vivid' } );
	} );

	it.each( [
		[ 'a named background color', { backgroundColor: 'accent' } ],
		[ 'a custom background color', { style: colorValue } ],
	] )(
		'does not copy a gradient onto a block that has %s',
		( _label, attributes ) => {
			const result = makeBlock( BLOCK_NAME, attributes );
			const source = [
				makeBlock( 'test/source', { gradient: 'vivid' } ),
			];

			expect(
				addTransforms( result, source, 0, [ result ] ).attributes
			).toEqual( attributes );
		}
	);

	it.each( [
		[ 'a named gradient', { gradient: 'vivid' } ],
		[ 'a custom gradient', { style: colorGradientValue } ],
	] )(
		'does not copy a background color onto a block that has %s',
		( _label, attributes ) => {
			const result = makeBlock( BLOCK_NAME, attributes );
			const source = [
				makeBlock( 'test/source', { backgroundColor: 'accent' } ),
			];

			expect(
				addTransforms( result, source, 0, [ result ] ).attributes
			).toEqual( attributes );
		}
	);

	describe( 'for a block that uses a color attribute name for its own value', () => {
		const OWN_BLOCK_NAME = 'test/color-own-attribute';

		function registerOwn(
			colorSupport: Record< string, boolean >,
			attributes: Record< string, { type: string } >
		) {
			// The test block needs no edit.
			registerBlockType( OWN_BLOCK_NAME, {
				apiVersion: 3,
				title: 'Test block',
				category: 'design',
				save: () => null,
				attributes,
				supports: { color: colorSupport },
			} as unknown as BlockConfiguration );
		}

		afterEach( () => {
			unregisterBlockType( OWN_BLOCK_NAME );
		} );

		it( 'copies a background color when the block has no gradient support', () => {
			registerOwn(
				{ background: true, text: true },
				{ gradient: { type: 'boolean' } }
			);
			const result = makeBlock( OWN_BLOCK_NAME, { gradient: true } );
			const source = [
				makeBlock( 'test/source', { backgroundColor: 'accent' } ),
			];

			expect(
				addTransforms( result, source, 0, [ result ] ).attributes
			).toEqual( { gradient: true, backgroundColor: 'accent' } );
		} );

		it( 'copies a gradient when the block has no background color support', () => {
			registerOwn(
				{ background: false, gradients: true },
				{ backgroundColor: { type: 'string' } }
			);
			const result = makeBlock( OWN_BLOCK_NAME, {
				backgroundColor: 'own-value',
			} );
			const source = [
				makeBlock( 'test/source', { gradient: 'vivid' } ),
			];

			expect(
				addTransforms( result, source, 0, [ result ] ).attributes
			).toEqual( { backgroundColor: 'own-value', gradient: 'vivid' } );
		} );

		it.each( [
			[ 'gradient', { backgroundColor: 'accent' } ],
			[ 'backgroundColor', { gradient: 'vivid' } ],
			[ 'textColor', { backgroundColor: 'accent' } ],
		] )(
			'does not copy a boolean `%s` from the source, only its colors',
			( ownAttribute, colors ) => {
				registerOwn(
					{ background: true, gradients: false, text: true },
					{ [ ownAttribute ]: { type: 'boolean' } }
				);
				const result = makeBlock( BLOCK_NAME, {} );
				const source = [
					makeBlock( OWN_BLOCK_NAME, {
						[ ownAttribute ]: true,
						...colors,
					} ),
				];

				expect(
					addTransforms( result, source, 0, [ result ] ).attributes
				).toEqual( colors );
			}
		);

		it( 'copies a gradient slug from a source without gradient support', () => {
			// The Cover block keeps its gradient this way.
			registerOwn(
				{ background: false, text: true },
				{ gradient: { type: 'string' } }
			);
			const result = makeBlock( BLOCK_NAME, {} );
			const source = [
				makeBlock( OWN_BLOCK_NAME, { gradient: 'vivid' } ),
			];

			expect(
				addTransforms( result, source, 0, [ result ] ).attributes
			).toEqual( { gradient: 'vivid' } );
		} );
	} );
} );
