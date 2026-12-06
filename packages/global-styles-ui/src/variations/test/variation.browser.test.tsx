import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import type { ComponentProps, CSSProperties, ReactNode } from 'react';
import { ThemeProvider } from '@wordpress/theme';
// Load the token defaults and the package styles, as WordPress does.
import '@wordpress/theme/design-tokens.css';
import '../../style.scss';
import { GlobalStylesContext } from '../../context';
import StylesPreviewColors from '../../preview-colors';
import StylesPreviewTypography from '../../preview-typography';
import PreviewStyles from '../../preview-styles';
import Variation from '../variation';

type ThemeColor = ComponentProps< typeof ThemeProvider >[ 'color' ];

const DARK_THEME: ThemeColor = { background: '#1e1e1e' };
const CUSTOM_PRIMARY_THEME: ThemeColor = { primary: '#8e44ad' };

const STROKE = 'var(--wpds-color-stroke-interactive-neutral)';
const STROKE_ACTIVE = 'var(--wpds-color-stroke-interactive-neutral-active)';
const SELECTED = 'var(--wpds-color-foreground-interactive-neutral)';
const FOCUS = 'var(--wpds-color-stroke-focus)';
const FOCUS_WIDTH = 'var(--wpds-border-width-focus)';
const SURFACE = 'var(--wpds-color-background-surface-neutral)';
const SURFACE_STRONG = 'var(--wpds-color-background-surface-neutral-strong)';
const CONTENT = 'var(--wpds-color-foreground-content-neutral)';

const EMPTY_CONFIG = { settings: {}, styles: {} };

const PALETTE = [ '#f9f2e7', '#111111', '#d4a017', '#2a6f97' ];

const colorVariation = {
	title: 'Evening',
	settings: {
		color: {
			palette: {
				theme: PALETTE.map( ( color, index ) => ( {
					slug: `color-${ index }`,
					name: `Color ${ index }`,
					color,
				} ) ),
			},
		},
	},
	styles: { color: { background: PALETTE[ 0 ], text: PALETTE[ 1 ] } },
};

const typographyVariation = {
	title: 'Serif headings',
	settings: {
		typography: {
			fontFamilies: {
				theme: [
					{
						slug: 'heading',
						name: 'Heading',
						fontFamily: 'Georgia, serif',
					},
					{
						slug: 'body',
						name: 'Body',
						fontFamily: '"Courier New", monospace',
					},
				],
			},
		},
	},
	styles: {
		typography: { fontFamily: 'var(--wp--preset--font-family--body)' },
		elements: {
			heading: {
				typography: {
					fontFamily: 'var(--wp--preset--font-family--heading)',
				},
			},
		},
	},
};

const CARDS = {
	color: {
		variation: colorVariation,
		element: (
			<Variation
				variation={ colorVariation }
				isPill
				properties={ [ 'color' ] }
			>
				{ () => <StylesPreviewColors /> }
			</Variation>
		),
	},
	typography: {
		variation: typographyVariation,
		element: (
			<Variation
				variation={ typographyVariation }
				properties={ [ 'typography' ] }
			>
				{ () => (
					<StylesPreviewTypography
						variation={ typographyVariation }
					/>
				) }
			</Variation>
		),
	},
};

type CardName = keyof typeof CARDS;

async function renderInTheme(
	color: ThemeColor,
	children: ReactNode,
	{
		user = EMPTY_CONFIG,
		hostStyle = { color: CONTENT },
	}: { user?: object; hostStyle?: CSSProperties } = {}
) {
	const view = await render(
		<ThemeProvider color={ color }>
			<div data-testid="elsewhere" style={ { height: 24 } } />
			<div
				data-testid="host"
				style={ {
					width: 240,
					padding: 8,
					background: SURFACE,
					...hostStyle,
				} }
			>
				<div data-testid="probe" />
				<GlobalStylesContext.Provider
					value={ {
						base: EMPTY_CONFIG,
						user,
						merged: user,
						onChange: () => {},
					} }
				>
					{ children }
				</GlobalStylesContext.Provider>
			</div>
		</ThemeProvider>
	);
	const probe = view.getByTestId( 'probe' ).element() as HTMLElement;

	// Start each test with the pointer away from the cards.
	await userEvent.hover( view.getByTestId( 'elsewhere' ) );

	return {
		view,
		host: view.getByTestId( 'host' ).element() as HTMLElement,
		getCard: ( name: string ) =>
			view.getByRole( 'button', { name } ).element() as HTMLElement,
		// The color a token resolves to within this theme.
		tokenColor( token: string ) {
			probe.style.color = token;
			return getComputedStyle( probe ).color;
		},
		// The outline width a token resolves to within this theme.
		tokenOutlineWidth( token: string ) {
			probe.style.outline = `${ token } solid`;
			return getComputedStyle( probe ).outlineWidth;
		},
	};
}

function getPreview( card: HTMLElement ) {
	return card.querySelector< HTMLElement >(
		'.global-styles-ui-variations_item-preview'
	)!;
}

// The preview outline transitions between states. Wait for any transition to
// end so the computed style is the final one.
async function settle( element: HTMLElement ) {
	await Promise.all(
		element.getAnimations().map( ( animation ) => animation.finished )
	);
}

// The element that paints the preview background, once the preview has measured its width.
async function getFrame( card: HTMLElement ) {
	const selector = '.global-styles-ui-preview__wrapper > div';
	await expect.poll( () => card.querySelector( selector ) ).not.toBeNull();
	return card.querySelector< HTMLElement >( selector )!;
}

function getBoxShadowColor( element: HTMLElement ) {
	return getComputedStyle( element ).boxShadow.match(
		/^rgba?\([^)]*\)/
	)?.[ 0 ];
}

function getLuminance( color: string ) {
	const [ r, g, b ] = color
		.match( /[\d.]+/g )!
		.slice( 0, 3 )
		.map( ( channel ) => {
			const value = Number( channel ) / 255;
			return value <= 0.04045
				? value / 12.92
				: ( ( value + 0.055 ) / 1.055 ) ** 2.4;
		} );
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function getContrast( first: string, second: string ) {
	const [ lighter, darker ] = [
		getLuminance( first ),
		getLuminance( second ),
	].sort( ( a, b ) => b - a );
	return ( lighter + 0.05 ) / ( darker + 0.05 );
}

function toRgb( hex: string ) {
	const [ r, g, b ] = [ 1, 3, 5 ].map( ( index ) =>
		parseInt( hex.slice( index, index + 2 ), 16 )
	);
	return `rgb(${ r }, ${ g }, ${ b })`;
}

describe( 'Variation cards in a dark theme', () => {
	it.each( Object.keys( CARDS ) as CardName[] )(
		'outlines the %s card with the neutral interactive stroke',
		async ( name ) => {
			const { getCard, tokenColor } = await renderInTheme(
				DARK_THEME,
				CARDS[ name ].element
			);

			const preview = getPreview(
				getCard( CARDS[ name ].variation.title )
			);
			await settle( preview );

			expect( getComputedStyle( preview ).outlineColor ).toBe(
				tokenColor( STROKE )
			);
		}
	);

	it.each( Object.keys( CARDS ) as CardName[] )(
		'switches the %s card outline to the active stroke on hover',
		async ( name ) => {
			const { getCard, tokenColor } = await renderInTheme(
				DARK_THEME,
				CARDS[ name ].element
			);
			const card = getCard( CARDS[ name ].variation.title );

			const preview = getPreview( card );

			await userEvent.hover( card );
			await settle( preview );

			expect( getComputedStyle( preview ).outlineColor ).toBe(
				tokenColor( STROKE_ACTIVE )
			);
		}
	);

	it.each( Object.keys( CARDS ) as CardName[] )(
		'rings the selected %s card with the neutral interactive foreground, visible against the surface',
		async ( name ) => {
			const { host, getCard, tokenColor, tokenOutlineWidth } =
				await renderInTheme( DARK_THEME, CARDS[ name ].element, {
					user: CARDS[ name ].variation,
				} );
			const card = getCard( CARDS[ name ].variation.title );
			const preview = getPreview( card );
			await settle( preview );
			const ring = getComputedStyle( preview ).outlineColor;

			expect( card ).toHaveAttribute( 'aria-current', 'true' );
			expect( ring ).toBe( tokenColor( SELECTED ) );
			expect( getComputedStyle( preview ).outlineWidth ).toBe(
				tokenOutlineWidth( FOCUS_WIDTH )
			);
			expect(
				getContrast( ring, getComputedStyle( host ).backgroundColor )
			).toBeGreaterThanOrEqual( 3 );

			// A surface band separates the ring from the preview colors.
			expect( getBoxShadowColor( preview ) ).toBe(
				tokenColor( SURFACE_STRONG )
			);
			expect(
				getContrast( ring, getBoxShadowColor( preview )! )
			).toBeGreaterThanOrEqual( 3 );

			// Hovering keeps the selected ring.
			await userEvent.hover( card );
			await settle( preview );
			expect( getComputedStyle( preview ).outlineColor ).toBe( ring );
		}
	);

	it.each( [
		[ 'follows the theme', { color: CONTENT } ],
		[ 'sets no color', {} ],
	] )(
		'pairs the typography card background and text when the host text %s',
		async ( _, hostStyle ) => {
			const { view, getCard, tokenColor } = await renderInTheme(
				DARK_THEME,
				CARDS.typography.element,
				{ hostStyle }
			);
			const frame = await getFrame(
				getCard( typographyVariation.title )
			);
			const background = getComputedStyle( frame ).backgroundColor;

			expect( background ).toBe( tokenColor( SURFACE_STRONG ) );
			for ( const letter of [ 'A', 'a' ] ) {
				const text = getComputedStyle(
					view.getByText( letter, { exact: true } ).element()
				).color;
				expect( text ).toBe( tokenColor( CONTENT ) );
				expect(
					getContrast( text, background )
				).toBeGreaterThanOrEqual( 4.5 );
			}
		}
	);

	it( 'pairs the Browse styles card background and label when the site defines no colors', async () => {
		const variation = { ...EMPTY_CONFIG, title: 'Default' };
		const { view, getCard, tokenColor } = await renderInTheme(
			DARK_THEME,
			<Variation variation={ variation }>
				{ ( isFocused ) => (
					<PreviewStyles
						label={ variation.title }
						withHoverView
						isFocused={ isFocused }
						variation={ variation }
					/>
				) }
			</Variation>
		);
		const frame = await getFrame( getCard( variation.title ) );

		expect( getComputedStyle( frame ).backgroundColor ).toBe(
			tokenColor( SURFACE_STRONG )
		);
		expect(
			getComputedStyle(
				view.getByText( variation.title, { exact: true } ).element()
			).color
		).toBe( tokenColor( CONTENT ) );
	} );
} );

describe( 'Variation card focus', () => {
	it.each( [
		[ 'a dark theme', DARK_THEME ],
		[ 'a custom primary color', CUSTOM_PRIMARY_THEME ],
	] )(
		'shows a single focus ring with the focus stroke in %s',
		async ( _, color ) => {
			const { getCard, tokenColor, tokenOutlineWidth } =
				await renderInTheme( color, CARDS.typography.element );
			const card = getCard( typographyVariation.title );
			const preview = getPreview( card );

			await userEvent.tab();
			await settle( preview );

			expect( card ).toHaveFocus();
			expect( getComputedStyle( preview ).outlineColor ).toBe(
				tokenColor( FOCUS )
			);
			expect( getComputedStyle( preview ).outlineWidth ).toBe(
				tokenOutlineWidth( FOCUS_WIDTH )
			);
			expect( getComputedStyle( card ).outlineStyle ).toBe( 'none' );

			// Hovering keeps the focus ring.
			await userEvent.hover( card );
			await settle( preview );
			expect( getComputedStyle( preview ).outlineColor ).toBe(
				tokenColor( FOCUS )
			);
		}
	);
} );

describe( 'Variation card content in a dark theme', () => {
	it( 'keeps the variation palette in the color stripes', async () => {
		const { getCard } = await renderInTheme(
			DARK_THEME,
			CARDS.color.element
		);
		const frame = await getFrame( getCard( colorVariation.title ) );

		const stripes = Array.from(
			frame.querySelectorAll< HTMLElement >( 'div' )
		).filter( ( element ) => element.style.flexGrow === '1' );
		expect(
			stripes.map(
				( stripe ) => getComputedStyle( stripe ).backgroundColor
			)
		).toEqual( expect.arrayContaining( PALETTE.map( toRgb ) ) );
		expect( stripes ).toHaveLength( PALETTE.length );
	} );

	it( 'keeps the variation fonts in the typography sample', async () => {
		const { view } = await renderInTheme(
			DARK_THEME,
			CARDS.typography.element
		);

		await expect
			.element( view.getByText( 'A', { exact: true } ) )
			.toHaveStyle( { fontFamily: 'Georgia, serif' } );
		await expect
			.element( view.getByText( 'a', { exact: true } ) )
			.toHaveStyle( { fontFamily: '"Courier New", monospace' } );
	} );

	it( 'keeps the colors a variation defines on the typography card', async () => {
		const variation = {
			...typographyVariation,
			title: 'Gold',
			styles: {
				...typographyVariation.styles,
				color: { background: '#ffd700', text: '#123456' },
			},
		};
		const { view, getCard } = await renderInTheme(
			DARK_THEME,
			<Variation variation={ variation }>
				{ () => <StylesPreviewTypography variation={ variation } /> }
			</Variation>
		);
		const frame = await getFrame( getCard( variation.title ) );

		expect( getComputedStyle( frame ).backgroundColor ).toBe(
			toRgb( '#ffd700' )
		);
		expect(
			getComputedStyle( view.getByText( 'A', { exact: true } ).element() )
				.color
		).toBe( toRgb( '#123456' ) );
	} );
} );
