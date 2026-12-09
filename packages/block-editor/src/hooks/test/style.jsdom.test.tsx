import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { registerBlockType, unregisterBlockType } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import _style, {
	getCanvasStateStyleValue,
	getBlockStateStylesCSS,
	getGlobalBlockBaseStyle,
	getInlineStyles,
	getResponsiveStateCSSRules,
	getStateStylesCSS,
	omitStyle,
} from '../style';

describe( 'getInlineStyles', () => {
	it( 'should return an empty object when called with undefined', () => {
		expect( getInlineStyles() ).toEqual( {} );
	} );

	it( 'should ignore unknown styles', () => {
		// @ts-expect-error The color styles are an object of color values.
		expect( getInlineStyles( { color: 'red' } ) ).toEqual( {} );
	} );

	it( 'camelCases vendor-prefixed properties for React', () => {
		expect(
			getInlineStyles( {
				background: {
					gradient: 'linear-gradient(red, blue)',
					backgroundClip: 'text',
				},
			} )
		).toEqual( {
			backgroundImage: 'linear-gradient(red, blue)',
			backgroundClip: 'text',
			WebkitBackgroundClip: 'text',
			WebkitTextFillColor: 'transparent',
		} );
	} );

	it( 'should return the correct inline styles', () => {
		expect(
			getInlineStyles( {
				color: { text: 'red', background: 'black' },
				typography: { lineHeight: 1.5, fontSize: 10, textColumns: 2 },
				border: {
					radius: '10px',
					width: '1em',
					style: 'dotted',
					color: '#21759b',
				},
				dimensions: {
					minHeight: '50vh',
					minWidth: '200px',
				},
				spacing: {
					blockGap: '1em',
					padding: { top: '10px' },
					margin: { bottom: '15px' },
				},
			} )
		).toEqual( {
			backgroundColor: 'black',
			borderColor: '#21759b',
			borderRadius: '10px',
			borderStyle: 'dotted',
			borderWidth: '1em',
			color: 'red',
			columnCount: 2,
			lineHeight: 1.5,
			fontSize: 10,
			marginBottom: '15px',
			minHeight: '50vh',
			minWidth: '200px',
			paddingTop: '10px',
		} );
	} );

	it( 'should return individual border radius styles', () => {
		expect(
			getInlineStyles( {
				border: {
					radius: {
						topLeft: '10px',
						topRight: '0.5rem',
						bottomLeft: '0.5em',
						bottomRight: '1em',
					},
				},
			} )
		).toEqual( {
			borderTopLeftRadius: '10px',
			borderTopRightRadius: '0.5rem',
			borderBottomLeftRadius: '0.5em',
			borderBottomRightRadius: '1em',
		} );
	} );

	it( 'should support longhand spacing styles', () => {
		expect(
			getInlineStyles( {
				spacing: {
					margin: {
						top: '10px',
						right: '0.5rem',
						bottom: '0.5em',
						left: '1em',
					},
					padding: {
						top: '20px',
						right: '25px',
						bottom: '30px',
						left: '35px',
					},
				},
			} )
		).toEqual( {
			marginTop: '10px',
			marginRight: '0.5rem',
			marginBottom: '0.5em',
			marginLeft: '1em',
			paddingTop: '20px',
			paddingRight: '25px',
			paddingBottom: '30px',
			paddingLeft: '35px',
		} );
	} );

	it( 'should support shorthand spacing styles', () => {
		expect(
			getInlineStyles( {
				spacing: {
					blockGap: '1em',
					margin: '10px',
					padding: '20px',
				},
			} )
		).toEqual( {
			margin: '10px',
			padding: '20px',
		} );
	} );
} );

describe( 'getStateStylesCSS', () => {
	it( 'adds fallback border style without important', () => {
		expect(
			getStateStylesCSS(
				{
					border: {
						color: '#000000',
						width: '2px',
					},
				},
				'.wp-block-test:hover'
			)
		).toBe(
			'.wp-block-test:hover { border-color: #000000 !important; border-width: 2px !important; }\n.wp-block-test:hover { border-style: solid; }'
		);
	} );

	it( 'adds important to authored border style', () => {
		expect(
			getStateStylesCSS(
				{
					border: {
						style: 'solid',
					},
				},
				'.wp-block-test:hover'
			)
		).toBe( '.wp-block-test:hover { border-style: solid !important; }' );
	} );

	it( 'adds important to authored side border style', () => {
		expect(
			getStateStylesCSS(
				{
					border: {
						top: {
							style: 'dashed',
						},
					},
				},
				'.wp-block-test:hover'
			)
		).toBe(
			'.wp-block-test:hover { border-top-style: dashed !important; }'
		);
	} );

	it( 'adds fallback side border style without important', () => {
		expect(
			getStateStylesCSS(
				{
					border: {
						top: {
							width: '2px',
						},
					},
				},
				'.wp-block-test:hover'
			)
		).toBe(
			'.wp-block-test:hover { border-top-width: 2px !important; }\n.wp-block-test:hover { border-top-style: solid; }'
		);
	} );

	it( 'adds important to side border color', () => {
		expect(
			getStateStylesCSS(
				{
					border: {
						top: {
							color: '#0000ff',
						},
					},
				},
				'.wp-block-test:hover'
			)
		).toBe(
			'.wp-block-test:hover { border-top-color: #0000ff !important; }\n.wp-block-test:hover { border-top-style: solid; }'
		);
	} );

	it( 'adds background-image reset when state sets solid background-color', () => {
		expect(
			getStateStylesCSS(
				{
					color: {
						background: '#ff0000',
					},
				},
				'.wp-block-test:hover'
			)
		).toBe(
			'.wp-block-test:hover { background-color: #ff0000 !important; }\n.wp-block-test:hover { background-image: unset !important; }'
		);
	} );

	it( 'does not add background-image reset when state also sets a legacy gradient', () => {
		expect(
			getStateStylesCSS(
				{
					color: {
						background: '#ff0000',
						gradient: 'linear-gradient(135deg, #ff0000, #0000ff)',
					},
				},
				'.wp-block-test:hover'
			)
		).toBe(
			'.wp-block-test:hover { background: linear-gradient(135deg, #ff0000, #0000ff) !important; background-color: #ff0000 !important; }'
		);
	} );

	it( 'does not add background-image reset when state also sets a modern gradient', () => {
		expect(
			getStateStylesCSS(
				{
					color: {
						background: '#ff0000',
					},
					background: {
						gradient: 'linear-gradient(135deg, #ff0000, #0000ff)',
					},
				},
				'.wp-block-test:hover'
			)
		).toBe(
			'.wp-block-test:hover { background-color: #ff0000 !important; background-image: linear-gradient(135deg, #ff0000, #0000ff) !important; }'
		);
	} );

	it( 'adds important fallback dimensions when aspect ratio is set', () => {
		expect(
			getStateStylesCSS(
				{
					dimensions: {
						aspectRatio: '16/9',
					},
				},
				'.wp-block-test'
			)
		).toBe(
			'.wp-block-test { height: unset !important; min-height: unset !important; aspect-ratio: 16/9 !important; }'
		);
	} );

	it( 'does not add fallback dimensions when aspect ratio is the default', () => {
		expect(
			getStateStylesCSS(
				{
					dimensions: {
						aspectRatio: 'auto',
					},
				},
				'.wp-block-test'
			)
		).toBe( '.wp-block-test { aspect-ratio: auto !important; }' );
	} );

	it( 'adds important fallback aspect ratio when height is set', () => {
		expect(
			getStateStylesCSS(
				{
					dimensions: {
						height: '20rem',
					},
				},
				'.wp-block-test'
			)
		).toBe(
			'.wp-block-test { height: 20rem !important; aspect-ratio: unset !important; }'
		);
	} );

	it( 'adds important text alignment declarations for state styles', () => {
		expect(
			getStateStylesCSS(
				{
					typography: {
						textAlign: 'center',
					},
				},
				'.wp-block-test'
			)
		).toBe( '.wp-block-test { text-align: center !important; }' );
	} );
} );

describe( 'getBlockStateStylesCSS', () => {
	beforeEach( () => {
		registerBlockType( 'test/state-button', {
			apiVersion: 3,
			title: 'State Button',
			category: 'text',
			attributes: {},
			edit: () => null,
			save: () => null,
			selectors: {
				root: '.wp-block-button .wp-block-button__link',
				dimensions: {
					root: '.wp-block-button',
					width: '.wp-block-button',
				},
			},
		} );
	} );

	afterEach( () => {
		unregisterBlockType( 'test/state-button' );
	} );

	it( 'routes state styles through feature selectors', () => {
		expect(
			getBlockStateStylesCSS(
				{
					color: { background: '#ff00d0' },
					dimensions: { width: '50%' },
				},
				{
					name: 'test/state-button',
					baseSelector: '.wp-elements-abc123',
					state: ':hover',
				}
			)
		).toBe(
			'.wp-elements-abc123 .wp-block-button__link:hover { background-color: #ff00d0 !important; }\n.wp-elements-abc123 .wp-block-button__link:hover { background-image: unset !important; }\n.wp-elements-abc123:hover { width: 50% !important; }'
		);
	} );

	it( 'outputs a hover rotation as the individual rotate property', () => {
		expect(
			getBlockStateStylesCSS(
				{ transform: { rotate: '8deg' } },
				{
					name: 'test/state-button',
					baseSelector: '.wp-elements-abc123',
					state: ':hover',
				}
			)
		).toBe(
			'.wp-elements-abc123 .wp-block-button__link:hover { rotate: 8deg !important; }'
		);
	} );

	it( 'outputs a hover translation as the axis it sets', () => {
		expect(
			getBlockStateStylesCSS(
				{ transform: { translate: { y: '-4px' } } },
				{
					name: 'test/state-button',
					baseSelector: '.wp-elements-abc123',
					state: ':hover',
				}
			)
		).toBe(
			'.wp-elements-abc123 .wp-block-button__link:hover { --wp--style--translate-y: -4px !important; translate: var(--wp--style--translate-x, 0) var(--wp--style--translate-y, 0) !important; }'
		);
	} );

	it( 'routes canvas preview styles through feature selectors without the pseudo state', () => {
		expect(
			getBlockStateStylesCSS(
				{
					color: { background: '#ff00d0' },
					dimensions: { width: '50%' },
				},
				{
					name: 'test/state-button',
					baseSelector: '[data-block="client-id"]',
				}
			)
		).toBe(
			'[data-block="client-id"] .wp-block-button__link { background-color: #ff00d0 !important; }\n[data-block="client-id"] .wp-block-button__link { background-image: unset !important; }\n[data-block="client-id"] { width: 50% !important; }'
		);
	} );
} );

describe( 'getStateStylesCSS under a text clip', () => {
	const textClipBase = { background: { backgroundClip: 'text' } };

	it( 'stops an inherited gradient painting when a state escapes the clip', () => {
		const css = getStateStylesCSS(
			{ background: { backgroundClip: 'border-box' } },
			'.wp-block-test',
			textClipBase
		);

		expect( css ).toContain( 'background-clip: border-box !important' );
		expect( css ).toContain(
			'-webkit-text-fill-color: currentColor !important'
		);
		expect( css ).toContain( 'background-image: unset !important' );
	} );

	it( 'keeps a background the state paints itself', () => {
		const css = getStateStylesCSS(
			{
				background: {
					backgroundClip: 'padding-box',
					gradient: 'linear-gradient(red,blue)',
				},
			},
			'.wp-block-test',
			textClipBase
		);

		expect( css ).not.toContain( 'background-image: unset' );
	} );

	it( 'leaves a deliberate box clip alone when nothing above clips to text', () => {
		const css = getStateStylesCSS(
			{ background: { backgroundClip: 'padding-box' } },
			'.wp-block-test',
			{ background: { backgroundImage: { url: 'image.png' } } }
		);

		expect( css ).not.toContain( 'background-image: unset' );
	} );

	it( 'paints a text color the clip would otherwise hide', () => {
		const css = getStateStylesCSS(
			{ color: { text: '#ff0000' } },
			'.wp-block-test',
			textClipBase
		);

		expect( css ).toContain( 'color: #ff0000 !important' );
		expect( css ).toContain(
			'-webkit-text-fill-color: currentColor !important'
		);
	} );

	it( 'leaves the fill to the style engine when the state sets its own clip', () => {
		const css = getStateStylesCSS(
			{
				color: { text: '#ff0000' },
				background: { backgroundClip: 'text' },
			},
			'.wp-block-test',
			textClipBase
		);

		// The engine already writes `transparent` for a text clip.
		expect( css ).not.toContain( 'currentColor' );
	} );

	it( 'leaves the fill alone when the state paints its own gradient', () => {
		const css = getStateStylesCSS(
			{
				color: { text: '#ff0000' },
				background: { gradient: 'linear-gradient(red,blue)' },
			},
			'.wp-block-test',
			textClipBase
		);

		// `currentColor` would paint over this state's gradient.
		expect( css ).not.toContain( 'currentColor' );
	} );

	it( 'paints a text color over a text clip the block cannot see', () => {
		const css = getStateStylesCSS(
			{ color: { text: '#ff0000' } },
			'.wp-block-test',
			{}
		);

		expect( css ).toContain( 'color: #ff0000 !important' );
		expect( css ).toContain(
			'-webkit-text-fill-color: currentColor !important'
		);
	} );

	it( 'says nothing for a block that cannot sit under a text clip', () => {
		expect(
			getStateStylesCSS(
				{ color: { text: '#ff0000' } },
				'.wp-block-test'
			)
		).toBe( '.wp-block-test { color: #ff0000 !important; }' );
	} );

	it( 'ignores an invalid state clip over a text clip', () => {
		const css = getStateStylesCSS(
			{ background: { backgroundClip: 'borderbox' } },
			'.wp-block-test',
			textClipBase
		);

		expect( css ).not.toContain( 'background-image: unset' );
	} );

	it( 'paints a text color under an invalid state clip', () => {
		const css = getStateStylesCSS(
			{
				color: { text: '#ff0000' },
				background: { backgroundClip: 'borderbox' },
			},
			'.wp-block-test',
			textClipBase
		);

		expect( css ).toContain(
			'-webkit-text-fill-color: currentColor !important'
		);
	} );

	it( 'leaves a box clip alone without a text clip to escape', () => {
		expect(
			getStateStylesCSS(
				{ background: { backgroundClip: 'padding-box' } },
				'.wp-block-test'
			)
		).not.toContain( 'background-image: unset' );
	} );
} );

describe( 'getBlockStateStylesCSS with legacy selectors', () => {
	beforeEach( () => {
		registerBlockType( 'test/legacy-selector', {
			apiVersion: 3,
			title: 'Legacy Selector',
			category: 'text',
			attributes: {},
			edit: () => null,
			save: () => null,
			supports: {
				color: {
					background: true,
					__experimentalSelector: 'table, th',
				},
			},
		} );

		registerBlockType( 'test/modern-and-legacy-selector', {
			apiVersion: 3,
			title: 'Modern And Legacy Selector',
			category: 'text',
			attributes: {},
			edit: () => null,
			save: () => null,
			selectors: {
				root: '.wp-block-test-modern-and-legacy-selector',
				color: {
					root: '.wp-block-test-modern-and-legacy-selector',
					text: '.wp-block-test-modern-and-legacy-selector .text',
				},
			},
			supports: {
				color: {
					text: true,
					__experimentalSelector: 'table, th',
				},
			},
		} );

		registerBlockType( 'test/legacy-outer-root', {
			apiVersion: 3,
			title: 'Legacy Outer Root',
			category: 'text',
			attributes: {},
			edit: () => null,
			save: () => null,
			supports: {
				__experimentalSelector:
					'.wp-block-test-outer .wp-block-test-legacy-outer-root',
				color: {
					background: true,
				},
			},
		} );
	} );

	afterEach( () => {
		unregisterBlockType( 'test/legacy-selector' );
		unregisterBlockType( 'test/modern-and-legacy-selector' );
		unregisterBlockType( 'test/legacy-outer-root' );
	} );

	it( 'routes state styles through a legacy feature selector', () => {
		expect(
			getBlockStateStylesCSS(
				{ color: { background: '#00ff00' } },
				{
					name: 'test/legacy-selector',
					baseSelector: '.wp-elements-abc123',
				}
			)
		).toBe(
			'.wp-elements-abc123 table, .wp-elements-abc123 th { background-color: #00ff00 !important; }\n.wp-elements-abc123 table, .wp-elements-abc123 th { background-image: unset !important; }'
		);
	} );

	it( 'ignores legacy selectors when the block declares the selectors API', () => {
		expect(
			getBlockStateStylesCSS(
				{ color: { text: '#00ff00' } },
				{
					name: 'test/modern-and-legacy-selector',
					baseSelector: '.wp-elements-abc123',
				}
			)
		).toBe( '.wp-elements-abc123 .text { color: #00ff00 !important; }' );
	} );

	it( 'ignores a legacy root selector', () => {
		expect(
			getBlockStateStylesCSS(
				{ color: { background: '#00ff00' } },
				{
					name: 'test/legacy-outer-root',
					baseSelector: '.wp-elements-abc123',
				}
			)
		).toBe(
			'.wp-elements-abc123 { background-color: #00ff00 !important; }\n.wp-elements-abc123 { background-image: unset !important; }'
		);
	} );
} );

describe( 'getResponsiveStateCSSRules', () => {
	beforeEach( () => {
		registerBlockType( 'test/state-button', {
			apiVersion: 3,
			title: 'State Button',
			category: 'text',
			attributes: {},
			edit: () => null,
			save: () => null,
			selectors: {
				root: '.wp-block-button .wp-block-button__link',
				dimensions: {
					root: '.wp-block-button',
					width: '.wp-block-button',
				},
			},
		} );

		registerBlockType( 'test/state-image', {
			apiVersion: 3,
			title: 'State Image',
			category: 'media',
			attributes: {},
			edit: () => null,
			save: () => null,
			selectors: {
				root: '.wp-block-test-state-image',
				dimensions: '.wp-block-test-state-image img',
			},
		} );
	} );

	afterEach( () => {
		unregisterBlockType( 'test/state-button' );
		unregisterBlockType( 'test/state-image' );
	} );

	it( 'generates media-query scoped root styles for viewport states', () => {
		expect(
			getResponsiveStateCSSRules(
				{
					'@mobile': {
						color: { text: 'red' },
					},
				},
				'core/paragraph',
				'.wp-elements-1'
			)
		).toEqual( [
			'@media (width <= 480px){.wp-elements-1 { color: red !important; }}',
		] );
	} );

	it( 'does not output viewport element transforms', () => {
		const rules = getResponsiveStateCSSRules(
			{
				'@mobile': {
					elements: {
						link: {
							color: { text: 'red' },
							transform: {
								rotate: '10deg',
								translate: { x: '10px' },
								scale: 2,
							},
							':hover': { transform: { rotate: '20deg' } },
						},
						heading: { transform: { rotate: '10deg' } },
						h1: { transform: { rotate: '10deg' } },
					},
				},
			},
			'core/group',
			'.wp-elements-1'
		);

		expect( rules.join( '' ) ).toContain( 'color: red' );
		expect( rules.join( '' ) ).not.toContain( 'rotate' );
		expect( rules.join( '' ) ).not.toContain( 'translate' );
		expect( rules.join( '' ) ).not.toContain( 'scale' );
	} );

	it( 'routes a viewport rotation through the transform feature selector', () => {
		registerBlockType( 'test/state-rotate', {
			apiVersion: 3,
			title: 'State Rotate',
			category: 'media',
			attributes: {},
			edit: () => null,
			save: () => null,
			selectors: { transform: '.wp-block-test-state-rotate img' },
		} );

		const rules = getResponsiveStateCSSRules(
			{ '@mobile': { transform: { rotate: '0' } } },
			'test/state-rotate',
			'.wp-elements-1'
		);
		unregisterBlockType( 'test/state-rotate' );

		expect( rules ).toEqual( [
			'@media (width <= 480px){.wp-elements-1 img { rotate: 0 !important; }}',
		] );
	} );

	it( 'routes a viewport translation through the transform feature selector', () => {
		registerBlockType( 'test/state-translate', {
			apiVersion: 3,
			title: 'State Translate',
			category: 'media',
			attributes: {},
			edit: () => null,
			save: () => null,
			selectors: { transform: '.wp-block-test-state-translate img' },
		} );

		const rules = getResponsiveStateCSSRules(
			{
				'@mobile': {
					transform: { rotate: '5deg', translate: { x: '10%' } },
				},
			},
			'test/state-translate',
			'.wp-elements-1'
		);
		unregisterBlockType( 'test/state-translate' );

		expect( rules ).toEqual( [
			'@media (width <= 480px){.wp-elements-1 img { rotate: 5deg !important; --wp--style--translate-x: 10% !important; translate: var(--wp--style--translate-x, 0) var(--wp--style--translate-y, 0) !important; }}',
		] );
	} );

	it( 'outputs a viewport scale as the individual scale property', () => {
		registerBlockType( 'test/state-scale', {
			apiVersion: 3,
			title: 'State Scale',
			category: 'design',
			attributes: {},
			supports: { transform: { scale: true } },
			edit: () => null,
			save: () => null,
		} );

		const rules = getResponsiveStateCSSRules(
			{
				'@mobile': {
					transform: { rotate: '5deg', scale: '120%' },
					elements: {
						link: {
							transform: { scale: 2 },
							':hover': { transform: { scale: 2 } },
						},
					},
				},
			},
			'test/state-scale',
			'.wp-elements-1'
		);
		unregisterBlockType( 'test/state-scale' );

		expect( rules ).toEqual( [
			'@media (width <= 480px){.wp-elements-1 { rotate: 5deg !important; scale: 120% !important; }}',
		] );
	} );

	it( 'paints a viewport text color for a block that supports the clip', () => {
		registerBlockType( 'test/state-text', {
			apiVersion: 3,
			title: 'State Text',
			category: 'text',
			attributes: {},
			edit: () => null,
			save: () => null,
			supports: { background: { backgroundClip: true } },
		} );

		const rules = getResponsiveStateCSSRules(
			{ '@mobile': { color: { text: 'red' } } },
			'test/state-text',
			'.wp-elements-1'
		);
		unregisterBlockType( 'test/state-text' );

		expect( rules ).toEqual( [
			'@media (width <= 480px){.wp-elements-1 { color: red !important; }\n.wp-elements-1 { -webkit-text-fill-color: currentColor !important; }}',
		] );
	} );

	it( 'generates media-query scoped text alignment styles for viewport states', () => {
		expect(
			getResponsiveStateCSSRules(
				{
					'@mobile': {
						typography: { textAlign: 'right' },
					},
				},
				'core/paragraph',
				'.wp-elements-1'
			)
		).toEqual( [
			'@media (width <= 480px){.wp-elements-1 { text-align: right !important; }}',
		] );
	} );

	it( 'routes viewport styles through feature selectors', () => {
		expect(
			getResponsiveStateCSSRules(
				{
					'@mobile': {
						color: { background: '#ff00d0' },
						dimensions: { width: '50%' },
					},
				},
				'test/state-button',
				'.wp-elements-1'
			)
		).toEqual( [
			'@media (width <= 480px){.wp-elements-1 .wp-block-button__link { background-color: #ff00d0 !important; }\n.wp-elements-1 .wp-block-button__link { background-image: unset !important; }\n.wp-elements-1 { width: 50% !important; }}',
		] );
	} );

	it( 'outputs explicit fill object fit for viewport states', () => {
		expect(
			getResponsiveStateCSSRules(
				{
					'@mobile': {
						dimensions: { objectFit: 'fill' },
					},
				},
				'test/state-image',
				'.wp-elements-1'
			)
		).toEqual( [
			'@media (width <= 480px){.wp-elements-1 img { object-fit: fill !important; }}',
		] );
	} );

	it( 'generates media-query scoped pseudo styles for viewport states', () => {
		expect(
			getResponsiveStateCSSRules(
				{
					'@mobile': {
						':hover': {
							color: { background: 'black' },
						},
					},
				},
				'core/button',
				'.wp-elements-1'
			)
		).toEqual( [
			'@media (width <= 480px){.wp-elements-1:hover { background-color: black !important; }\n.wp-elements-1:hover { background-image: unset !important; }}',
		] );
	} );

	it( 'escapes a Global Styles text clip for a viewport box clip', () => {
		registerBlockType( 'test/state-text', {
			apiVersion: 3,
			title: 'State Text',
			category: 'text',
			attributes: {},
			edit: () => null,
			save: () => null,
			supports: { background: { backgroundClip: true } },
		} );

		const rules = getResponsiveStateCSSRules(
			{ '@mobile': { background: { backgroundClip: 'border-box' } } },
			'test/state-text',
			'.wp-elements-1',
			undefined,
			() => ( { background: { backgroundClip: 'text' } } )
		);
		unregisterBlockType( 'test/state-text' );

		expect( rules ).toEqual( [
			'@media (width <= 480px){.wp-elements-1 { background-clip: border-box !important; -webkit-text-fill-color: currentColor !important; }\n.wp-elements-1 { background-image: unset !important; }}',
		] );
	} );

	it( 'escapes the default pseudo state text clip for a viewport pseudo state', () => {
		registerBlockType( 'core/button', {
			apiVersion: 3,
			title: 'Button',
			category: 'design',
			attributes: {},
			edit: () => null,
			save: () => null,
			supports: { background: { backgroundClip: true } },
		} );

		const rules = getResponsiveStateCSSRules(
			{
				':hover': {
					background: {
						gradient: 'linear-gradient(135deg,#ff0000,#0000ff)',
						backgroundClip: 'text',
					},
				},
				'@mobile': {
					':hover': { background: { backgroundClip: 'border-box' } },
				},
			},
			'core/button',
			'.wp-elements-1'
		);
		unregisterBlockType( 'core/button' );

		expect( rules ).toEqual( [
			'@media (width <= 480px){.wp-elements-1:hover { background-clip: border-box !important; -webkit-text-fill-color: currentColor !important; }\n.wp-elements-1:hover { background-image: unset !important; }}',
		] );
	} );

	it( 'keeps a Global Styles gradient set for the same viewport', () => {
		registerBlockType( 'test/state-text', {
			apiVersion: 3,
			title: 'State Text',
			category: 'text',
			attributes: {},
			edit: () => null,
			save: () => null,
			supports: { background: { backgroundClip: true } },
		} );
		const globalBlockStyles = {
			background: {
				gradient: 'linear-gradient(135deg,#ff0000,#0000ff)',
				backgroundClip: 'text',
			},
			'@mobile': {
				background: {
					gradient: 'linear-gradient(135deg,#11998e,#38ef7d)',
					backgroundClip: 'border-box',
				},
			},
		};

		const rules = getResponsiveStateCSSRules(
			{ '@mobile': { background: { backgroundClip: 'border-box' } } },
			'test/state-text',
			'.wp-elements-1',
			undefined,
			( statePath ) =>
				getGlobalBlockBaseStyle(
					globalBlockStyles,
					undefined,
					[ '@mobile' ],
					statePath
				)
		);
		unregisterBlockType( 'test/state-text' );

		expect( rules ).toEqual( [
			'@media (width <= 480px){.wp-elements-1 { background-clip: border-box !important; -webkit-text-fill-color: currentColor !important; }}',
		] );
	} );

	it( 'keeps a Global Styles gradient set for the same viewport pseudo state', () => {
		registerBlockType( 'core/button', {
			apiVersion: 3,
			title: 'Button',
			category: 'design',
			attributes: {},
			edit: () => null,
			save: () => null,
			supports: { background: { backgroundClip: true } },
		} );
		const globalBlockStyles = {
			background: {
				gradient: 'linear-gradient(135deg,#ff0000,#0000ff)',
				backgroundClip: 'text',
			},
			'@mobile': {
				':hover': {
					background: {
						gradient: 'linear-gradient(135deg,#11998e,#38ef7d)',
						backgroundClip: 'border-box',
					},
				},
			},
		};

		const rules = getResponsiveStateCSSRules(
			{
				'@mobile': {
					':hover': { background: { backgroundClip: 'border-box' } },
				},
			},
			'core/button',
			'.wp-elements-1',
			undefined,
			( statePath ) =>
				getGlobalBlockBaseStyle(
					globalBlockStyles,
					undefined,
					[ ':hover', '@mobile' ],
					statePath
				)
		);
		unregisterBlockType( 'core/button' );

		expect( rules ).toEqual( [
			'@media (width <= 480px){.wp-elements-1:hover { background-clip: border-box !important; -webkit-text-fill-color: currentColor !important; }}',
		] );
	} );

	it( 'generates media-query scoped element styles for viewport states', () => {
		expect(
			getResponsiveStateCSSRules(
				{
					'@mobile': {
						elements: {
							link: {
								color: { text: 'blue' },
							},
						},
					},
				},
				'core/paragraph',
				'.wp-elements-1'
			)
		).toEqual( [
			'@media (width <= 480px){.wp-elements-1 a:where(:not(.wp-element-button)) { color: blue; }}',
		] );
	} );
} );

describe( 'getGlobalBlockBaseStyle', () => {
	it( 'layers the first applied variation with styles over the block type', () => {
		expect(
			getGlobalBlockBaseStyle(
				{
					background: { backgroundClip: 'border-box' },
					color: { text: 'red' },
					'@mobile': { color: { text: 'blue' } },
					variations: {
						empty: {},
						flashy: {
							background: { backgroundClip: 'text' },
							':hover': { color: { text: 'green' } },
						},
					},
				},
				'wp-block-paragraph is-style-empty is-style-flashy',
				[ ':hover', '@mobile' ]
			)
		).toEqual( {
			background: { backgroundClip: 'text' },
			color: { text: 'red' },
		} );
	} );
	it( 'adds the Global Styles for the state, in output order', () => {
		const globalBlockStyles = {
			background: { backgroundClip: 'text' },
			color: { text: 'red' },
			':hover': {
				background: { backgroundClip: 'border-box' },
				color: { text: 'green' },
			},
			'@mobile': {
				color: { text: 'blue' },
				':hover': { color: { text: 'purple' } },
			},
		};
		const stateKeys = [ ':hover', '@mobile' ];

		expect(
			getGlobalBlockBaseStyle( globalBlockStyles, undefined, stateKeys, [
				'@mobile',
			] )
		).toEqual( {
			background: { backgroundClip: 'text' },
			color: { text: 'blue' },
		} );
		expect(
			getGlobalBlockBaseStyle( globalBlockStyles, undefined, stateKeys, [
				':hover',
			] )
		).toEqual( {
			background: { backgroundClip: 'border-box' },
			color: { text: 'green' },
		} );
		expect(
			getGlobalBlockBaseStyle( globalBlockStyles, undefined, stateKeys, [
				'@mobile',
				':hover',
			] )
		).toEqual( {
			background: { backgroundClip: 'border-box' },
			color: { text: 'purple' },
		} );
	} );
} );

describe( 'getCanvasStateStyleValue', () => {
	it( 'returns the selected pseudo state value without a viewport state', () => {
		expect(
			getCanvasStateStyleValue(
				{
					':hover': {
						color: { text: 'red' },
					},
				},
				{ viewport: 'default', pseudo: ':hover' }
			)
		).toEqual( {
			color: { text: 'red' },
		} );
	} );

	it( 'falls back to default viewport pseudo styles for responsive pseudo states', () => {
		expect(
			getCanvasStateStyleValue(
				{
					':hover': {
						color: { text: 'red' },
					},
				},
				{ viewport: '@mobile', pseudo: ':hover' }
			)
		).toEqual( {
			color: { text: 'red' },
		} );
	} );

	it( 'merges responsive pseudo styles over default viewport pseudo styles', () => {
		expect(
			getCanvasStateStyleValue(
				{
					':hover': {
						color: { background: 'blue', text: 'red' },
					},
					'@mobile': {
						':hover': {
							color: { text: 'yellow' },
						},
					},
				},
				{ viewport: '@mobile', pseudo: ':hover' }
			)
		).toEqual( {
			color: { background: 'blue', text: 'yellow' },
		} );
	} );
} );

describe( 'addSaveProps', () => {
	const blockSettings = {
		save: () => <div className="default" />,
		category: 'text',
		title: 'block title',
		supports: {
			spacing: { padding: true },
			color: { gradients: true, text: true },
			typography: {
				fontSize: true,
				__experimentalTextTransform: true,
				__experimentalTextDecoration: true,
			},
		},
	};

	const applySkipSerialization = (
		features: Record< string, boolean | string[] >
	) => {
		const updatedSettings = {
			...blockSettings,
			supports: {
				spacing: { ...blockSettings.supports.spacing },
				color: { ...blockSettings.supports.color },
				typography: { ...blockSettings.supports.typography },
			},
		};
		Object.keys( features ).forEach( ( key ) => {
			// The features name the supports of the test block.
			(
				updatedSettings.supports as Record<
					string,
					Record< string, unknown >
				>
			 )[ key ].__experimentalSkipSerialization = features[ key ];
		} );
		return updatedSettings;
	};

	const attributes = {
		style: {
			color: {
				text: '#d92828',
				gradient:
					'linear-gradient(135deg,rgb(6,147,227) 0%,rgb(223,13,13) 46%,rgb(155,81,224) 100%)',
			},
			spacing: { padding: '10px' },
			typography: {
				fontSize: '1rem',
				textDecoration: 'underline',
				textTransform: 'uppercase',
			},
		},
	};

	it( 'should serialize all styles by default', () => {
		const extraProps = _style.addSaveProps(
			{},
			// The test block type needs no name.
			blockSettings as unknown as BlockType,
			attributes
		);

		expect( extraProps.style ).toEqual( {
			background:
				'linear-gradient(135deg,rgb(6,147,227) 0%,rgb(223,13,13) 46%,rgb(155,81,224) 100%)',
			color: '#d92828',
			padding: '10px',
			fontSize: '1rem',
			textDecoration: 'underline',
			textTransform: 'uppercase',
		} );
	} );

	it( 'should skip serialization of entire feature set if flag is true', () => {
		const settings = applySkipSerialization( {
			typography: true,
		} );
		const extraProps = _style.addSaveProps(
			{},
			// The test block type needs no name.
			settings as unknown as BlockType,
			attributes
		);

		expect( extraProps.style ).toEqual( {
			background:
				'linear-gradient(135deg,rgb(6,147,227) 0%,rgb(223,13,13) 46%,rgb(155,81,224) 100%)',
			color: '#d92828',
			padding: '10px',
		} );
	} );

	it( 'should skip serialization of individual features if flag is an array', () => {
		const settings = applySkipSerialization( {
			color: [ 'gradient' ],
			typography: [ 'textDecoration', 'textTransform' ],
		} );
		const extraProps = _style.addSaveProps(
			{},
			// The test block type needs no name.
			settings as unknown as BlockType,
			attributes
		);

		expect( extraProps.style ).toEqual( {
			color: '#d92828',
			padding: '10px',
			fontSize: '1rem',
		} );
	} );
} );

describe( 'omitStyle', () => {
	it( 'should remove a single path', () => {
		const style = { color: '#d92828', padding: '10px' };
		const path = 'color';
		const expected = { padding: '10px' };

		expect( omitStyle( style, path ) ).toEqual( expected );
	} );

	it( 'should remove multiple paths', () => {
		const style = { color: '#d92828', padding: '10px', background: 'red' };
		const path = [ 'color', 'background' ];
		const expected = { padding: '10px' };

		expect( omitStyle( style, path ) ).toEqual( expected );
	} );

	it( 'should remove nested paths when specified as a string', () => {
		const style = {
			color: {
				text: '#d92828',
			},
			typography: {
				textDecoration: 'underline',
				textTransform: 'uppercase',
			},
		};
		const path = 'typography.textTransform';
		const expected = {
			color: {
				text: '#d92828',
			},
			typography: {
				textDecoration: 'underline',
			},
		};

		expect( omitStyle( style, path ) ).toEqual( expected );
	} );

	it( 'should remove nested paths when specified as an array', () => {
		const style = {
			color: {
				text: '#d92828',
			},
			typography: {
				textDecoration: 'underline',
				textTransform: 'uppercase',
			},
		};
		const path = [ [ 'typography', 'textTransform' ] ];
		const expected = {
			color: {
				text: '#d92828',
			},
			typography: {
				textDecoration: 'underline',
			},
		};

		expect( omitStyle( style, path ) ).toEqual( expected );
	} );

	it( 'should remove multiple nested paths', () => {
		const style = {
			color: {
				text: '#d92828',
			},
			typography: {
				textDecoration: 'underline',
				textTransform: 'uppercase',
			},
		};
		const path = [
			[ 'typography', 'textTransform' ],
			'typography.textDecoration',
		];
		const expected = {
			color: {
				text: '#d92828',
			},
			typography: {},
		};

		expect( omitStyle( style, path ) ).toEqual( expected );
	} );

	it( 'should remove paths with different nesting', () => {
		const style = {
			color: {
				text: '#d92828',
			},
			typography: {
				textDecoration: 'underline',
				textTransform: 'uppercase',
			},
		};
		const path = [
			'color',
			[ 'typography', 'textTransform' ],
			'typography.textDecoration',
		];
		const expected = {
			typography: {},
		};

		expect( omitStyle( style, path ) ).toEqual( expected );
	} );

	it( 'should support beyond 2 levels of nesting when passed as a single string', () => {
		const style = {
			border: {
				radius: {
					topLeft: '10px',
					topRight: '0.5rem',
				},
			},
		};
		const path = 'border.radius.topRight';
		const expected = {
			border: {
				radius: {
					topLeft: '10px',
				},
			},
		};

		expect( omitStyle( style, path ) ).toEqual( expected );
	} );

	it( 'should support beyond 2 levels of nesting when passed as array of strings', () => {
		const style = {
			border: {
				radius: {
					topLeft: '10px',
					topRight: '0.5rem',
				},
			},
		};
		const path = [ 'border.radius.topRight' ];
		const expected = {
			border: {
				radius: {
					topLeft: '10px',
				},
			},
		};

		expect( omitStyle( style, path ) ).toEqual( expected );
	} );

	it( 'should support beyond 2 levels of nesting when passed as array of arrays', () => {
		const style = {
			border: {
				radius: {
					topLeft: '10px',
					topRight: '0.5rem',
				},
			},
		};
		const path = [ [ 'border', 'radius', 'topRight' ] ];
		const expected = {
			border: {
				radius: {
					topLeft: '10px',
				},
			},
		};

		expect( omitStyle( style, path ) ).toEqual( expected );
	} );

	it( 'should ignore a nullish style object', () => {
		expect( omitStyle( undefined, 'color' ) ).toEqual( undefined );
		expect( omitStyle( null, 'color' ) ).toEqual( null );
	} );

	it( 'should ignore a missing object property', () => {
		const style1 = { typography: {} };
		expect( omitStyle( style1, 'color' ) ).toEqual( style1 );

		const style2 = { color: { text: '#d92828' } };
		expect( omitStyle( style2, 'color.something' ) ).toEqual( style2 );

		const style3 = {
			border: {
				radius: {
					topLeft: '10px',
					topRight: '0.5rem',
				},
			},
		};
		expect(
			omitStyle( style3, [ [ 'border', 'radius', 'bottomLeft' ] ] )
		).toEqual( style3 );
	} );

	it( 'should ignore an empty array path', () => {
		const style = { typography: {}, '': 'test' };

		expect( omitStyle( style, [] ) ).toEqual( style );
		expect( omitStyle( style, [ [] ] ) ).toEqual( style );
	} );
} );
