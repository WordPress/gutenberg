import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { screen } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { ThemeProvider } from '../theme-provider';
import type { ThemeProviderColorWarning } from '../theme-provider-color-warnings';
import styles from '../style.module.css';
import { getContrast } from '../color-ramps/lib/color-utils';
import {
	SEMANTIC_FOCUS_CONTRAST_PAIRS,
	getSemanticColorCustomProperty,
} from '../semantic-color-contrast-pairs';
// Browser Mode verifies the generated design-token stylesheet itself.
import '../../prebuilt/css/design-tokens.css';

// The "strong" brand background resolves to the `color.primary` seed itself, and
// the neutral surface resolves to the `color.background` seed itself, which makes
// the expected values predictable. (Extreme seeds get snapped into the accessible
// ramp, so the seeds below are deliberately mid-range/light hex values that
// round-trip. Ramp generation itself is covered by the color-ramps tests.)
const BRAND_BG = '--wpds-color-background-interactive-brand-strong';
const SURFACE_BG = '--wpds-color-background-surface-neutral';
const FOREGROUND_CONTENT_NEUTRAL = '--wpds-color-foreground-content-neutral';
const FOREGROUND_NEUTRAL = '--wpds-color-foreground-interactive-neutral';
const FOREGROUND_NEUTRAL_ACTIVE =
	'--wpds-color-foreground-interactive-neutral-active';
const FOREGROUND_NEUTRAL_WEAK_ACTIVE =
	'--wpds-color-foreground-interactive-neutral-weak-active';
const CURSOR_CONTROL = '--wpds-cursor-control';
const CONTENT_STRONG = '--wpds-color-foreground-content-neutral-strong';
const BORDER_RADIUS_SM = '--wpds-border-radius-sm';
const PRIMARY = '#007cba';
const OTHER_PRIMARY = '#8e44ad';
const BACKGROUND = '#f8f8f8';
const FORMER_WARNING_PRIMARY = '#608010';
const FORMER_WARNING_BACKGROUND = '#4f386e';
const ACCESSIBLE_PRIMARY = '#3858e9';
const ACCESSIBLE_BACKGROUND = '#fcfcfc';
const DEFAULT_PRIMARY = '#3858e9';

function readProp( element: Element, property: string ) {
	return getComputedStyle( element ).getPropertyValue( property ).trim();
}

// The `ThemeProvider` wrapper element that scopes the given descendant.
function getScopingProvider( element: Element ) {
	return element.closest< HTMLElement >( `.${ styles.wrapper }` )!;
}

describe( 'ThemeProvider', () => {
	it( 'renders its children', async () => {
		await render( <ThemeProvider>content</ThemeProvider> );

		expect( screen.getByText( 'content' ) ).toBeInTheDocument();
	} );

	it( 'keeps its scoping wrapper styled as display contents and unfocusable', async () => {
		await render(
			<>
				<button>Before</button>
				<ThemeProvider>
					<button>Inside</button>
				</ThemeProvider>
				<button>After</button>
			</>
		);

		const before = screen.getByRole( 'button', { name: 'Before' } );
		const inside = screen.getByRole( 'button', { name: 'Inside' } );
		const after = screen.getByRole( 'button', { name: 'After' } );
		const provider = getScopingProvider( inside );

		expect( getComputedStyle( provider ).display ).toBe( 'contents' );
		expect( provider ).not.toHaveAttribute( 'tabindex' );

		provider.focus();
		expect( provider ).not.toHaveFocus();

		await userEvent.tab();
		expect( before ).toHaveFocus();
		await userEvent.tab();
		expect( inside ).toHaveFocus();
		await userEvent.tab();
		expect( after ).toHaveFocus();
		await userEvent.tab( { shift: true } );
		expect( inside ).toHaveFocus();
		await userEvent.tab( { shift: true } );
		expect( before ).toHaveFocus();
	} );

	it( 'defines the color tokens from the seeds within its subtree', async () => {
		await render(
			<ThemeProvider
				color={ { primary: PRIMARY, background: BACKGROUND } }
			>
				<div data-testid="child">x</div>
			</ThemeProvider>
		);

		const provider = getScopingProvider( screen.getByTestId( 'child' ) );
		expect( readProp( provider, BRAND_BG ) ).toBe( PRIMARY );
		expect( readProp( provider, SURFACE_BG ) ).toBe( BACKGROUND );
	} );

	it( 'keeps legacy accent text readable when the brand fill moves away from the seed', async () => {
		await render(
			<ThemeProvider
				color={ { primary: DEFAULT_PRIMARY, background: '#1e1e1e' } }
			>
				<span>Legacy accent</span>
			</ThemeProvider>
		);

		const child = screen.getByText( 'Legacy accent' );
		const accent = readProp( child, '--wp-components-color-accent' );
		expect( accent ).toBe( DEFAULT_PRIMARY );
		expect( readProp( child, BRAND_BG ) ).not.toBe( accent );
		expect(
			getContrast(
				accent,
				readProp( child, '--wp-components-color-accent-inverted' )
			)
		).toBeGreaterThanOrEqual( 4.5 );
	} );

	it( 'maps active neutral foregrounds to a stronger scale step', async () => {
		await render(
			<ThemeProvider color={ { background: BACKGROUND } }>
				<div data-testid="child">x</div>
			</ThemeProvider>
		);

		const provider = getScopingProvider( screen.getByTestId( 'child' ) );
		const restingForeground = readProp( provider, FOREGROUND_NEUTRAL );
		const activeForeground = readProp(
			provider,
			FOREGROUND_NEUTRAL_ACTIVE
		);

		expect( restingForeground ).toBe(
			readProp( provider, FOREGROUND_CONTENT_NEUTRAL )
		);
		expect( activeForeground ).toBe(
			readProp( provider, FOREGROUND_NEUTRAL_WEAK_ACTIVE )
		);
		expect( activeForeground ).not.toBe( restingForeground );
	} );

	it( 'does not define color tokens if neither customized nor inherited', async () => {
		await render(
			<ThemeProvider>
				<div data-testid="child">x</div>
			</ThemeProvider>
		);

		const provider = getScopingProvider( screen.getByTestId( 'child' ) );
		expect( provider.style.getPropertyValue( BRAND_BG ) ).toBe( '' );
		expect( provider.style.getPropertyValue( SURFACE_BG ) ).toBe( '' );
		expect(
			provider.style.getPropertyValue( '--wp-admin-theme-color' )
		).toBe( '' );
	} );

	it( 'keeps heading text readable inside an older provider that does not define the strong token', async () => {
		await render(
			<>
				{ /* The wrapper of a provider published before the strong token. */ }
				<div
					data-wpds-corner-radius="subtle"
					style={
						{
							'--wpds-color-foreground-content-neutral':
								'#f0f0f0',
						} as React.CSSProperties
					}
				>
					<span>older provider</span>
				</div>
				<ThemeProvider color={ { background: '#1e1e1e' } }>
					<span>current provider</span>
				</ThemeProvider>
			</>
		);

		expect(
			readProp( screen.getByText( 'older provider' ), CONTENT_STRONG )
		).toBe( '#f0f0f0' );

		// A provider that sets the token keeps its own value. The two tokens
		// match by default, so give the normal one a different value.
		const current = screen.getByText( 'current provider' );
		const { style } = getScopingProvider( current );
		style.setProperty(
			'--wpds-color-foreground-content-neutral',
			'#ff0000'
		);
		expect( readProp( current, CONTENT_STRONG ) ).toBe(
			style.getPropertyValue( CONTENT_STRONG )
		);
	} );

	it( 'keeps heading text readable outside an older root provider that only mirrors its colors', async () => {
		const root = document.documentElement;
		const CONTENT = '--wpds-color-foreground-content-neutral';

		// Versions 1.0 to 1.2 mirror the color tokens, but not the preset
		// attributes, onto the document root.
		root.style.setProperty( CONTENT, '#f0f0f0' );
		try {
			await render( <span>portaled</span> );

			expect(
				readProp( screen.getByText( 'portaled' ), CONTENT_STRONG )
			).toBe( '#f0f0f0' );
		} finally {
			root.style.removeProperty( CONTENT );
		}
	} );

	it( 'does not report color warnings when no colors are calculated', async () => {
		const onColorWarnings = vi.fn();

		await render( <ThemeProvider onColorWarnings={ onColorWarnings } /> );

		expect( onColorWarnings ).not.toHaveBeenCalled();
	} );

	it( 'keeps brand highlights visible against their neutral and brand surfaces', async () => {
		const onColorWarnings =
			vi.fn<
				( warnings: readonly ThemeProviderColorWarning[] ) => void
			>();
		const { rerender } = await render(
			<ThemeProvider
				color={ {
					primary: FORMER_WARNING_PRIMARY,
					background: FORMER_WARNING_BACKGROUND,
				} }
				onColorWarnings={ onColorWarnings }
			>
				<button>Focus contrast sample</button>
			</ThemeProvider>
		);

		expect( onColorWarnings ).toHaveBeenCalledWith( [] );
		const sample = screen.getByRole( 'button', {
			name: 'Focus contrast sample',
		} );
		for ( const pair of SEMANTIC_FOCUS_CONTRAST_PAIRS ) {
			expect(
				getContrast(
					readProp(
						sample,
						getSemanticColorCustomProperty( pair.background )
					),
					readProp(
						sample,
						getSemanticColorCustomProperty( pair.foreground )
					)
				)
			).toBeGreaterThanOrEqual( 3 );
		}

		onColorWarnings.mockClear();
		await rerender(
			<ThemeProvider
				color={ {
					primary: ACCESSIBLE_PRIMARY,
					background: ACCESSIBLE_BACKGROUND,
				} }
				onColorWarnings={ onColorWarnings }
			/>
		);

		expect( onColorWarnings ).toHaveBeenCalledWith( [] );
	} );

	it( 'does not report warnings again when only the callback identity changes', async () => {
		const onColorWarnings =
			vi.fn<
				( warnings: readonly ThemeProviderColorWarning[] ) => void
			>();
		const renderProvider = () => (
			<ThemeProvider
				color={ {
					primary: ACCESSIBLE_PRIMARY,
					background: ACCESSIBLE_BACKGROUND,
				} }
				onColorWarnings={ ( warnings ) => onColorWarnings( warnings ) }
			/>
		);

		const { rerender } = await render( renderProvider() );

		expect( onColorWarnings ).toHaveBeenCalledTimes( 1 );

		await rerender( renderProvider() );

		expect( onColorWarnings ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not define the custom property outside of the provider', async () => {
		await render(
			<ThemeProvider color={ { primary: PRIMARY } }>
				<div data-testid="child">x</div>
			</ThemeProvider>
		);

		const outside = document.createElement( 'div' );
		document.body.appendChild( outside );

		expect( readProp( outside, BRAND_BG ) ).toBe( DEFAULT_PRIMARY );
	} );

	it( 'applies the cursor custom property when set', async () => {
		await render(
			<ThemeProvider cursor={ { control: 'pointer' } }>
				<div data-testid="child">x</div>
			</ThemeProvider>
		);

		const provider = getScopingProvider( screen.getByTestId( 'child' ) );
		expect( readProp( provider, CURSOR_CONTROL ) ).toBe( 'pointer' );
	} );

	describe( 'cornerRadius', () => {
		it( 'reflects the preset as a data attribute', async () => {
			await render(
				<ThemeProvider cornerRadius="pronounced">
					<div data-testid="child">x</div>
				</ThemeProvider>
			);

			expect(
				getScopingProvider( screen.getByTestId( 'child' ) )
			).toHaveAttribute( 'data-wpds-corner-radius', 'pronounced' );
		} );

		it( 'defaults to the subtle preset', async () => {
			await render(
				<ThemeProvider>
					<div data-testid="child">x</div>
				</ThemeProvider>
			);

			expect(
				getScopingProvider( screen.getByTestId( 'child' ) )
			).toHaveAttribute( 'data-wpds-corner-radius', 'subtle' );
		} );
	} );

	describe( 'isRoot', () => {
		it( 'defines the token on the document root', async () => {
			await render(
				<ThemeProvider isRoot color={ { primary: PRIMARY } }>
					<div>x</div>
				</ThemeProvider>
			);

			expect( readProp( document.documentElement, BRAND_BG ) ).toBe(
				PRIMARY
			);
		} );

		it( 'does not affect the document root by default', async () => {
			await render(
				<ThemeProvider color={ { primary: PRIMARY } }>
					<div>x</div>
				</ThemeProvider>
			);

			expect( readProp( document.documentElement, BRAND_BG ) ).toBe(
				DEFAULT_PRIMARY
			);
		} );

		it( 'removes the forwarded properties from the document root on unmount', async () => {
			const { unmount } = await render(
				<ThemeProvider isRoot color={ { primary: PRIMARY } }>
					<div>x</div>
				</ThemeProvider>
			);

			expect( readProp( document.documentElement, BRAND_BG ) ).toBe(
				PRIMARY
			);

			await unmount();

			expect( readProp( document.documentElement, BRAND_BG ) ).toBe(
				DEFAULT_PRIMARY
			);
		} );

		it.each( [ '#123456', ' ' ] )(
			'restores the previous document-root value "%s" and priority on unmount',
			async ( value ) => {
				const root = document.documentElement;
				root.style.setProperty( BRAND_BG, value, 'important' );
				let unmount: undefined | ( () => void );

				try {
					( { unmount } = await render(
						<ThemeProvider isRoot color={ { primary: PRIMARY } }>
							<div>x</div>
						</ThemeProvider>
					) );

					expect( root.style.getPropertyValue( BRAND_BG ) ).toBe(
						PRIMARY
					);
					expect( root.style.getPropertyPriority( BRAND_BG ) ).toBe(
						''
					);

					await unmount();
					unmount = undefined;

					expect( root.style.getPropertyValue( BRAND_BG ) ).toBe(
						value.trim()
					);
					expect( root.style.getPropertyPriority( BRAND_BG ) ).toBe(
						'important'
					);
				} finally {
					await unmount?.();
					root.style.removeProperty( BRAND_BG );
				}
			}
		);

		it( "forwards tokens to the wrapper's own document, not the top document", async () => {
			const iframe = document.createElement( 'iframe' );
			document.body.appendChild( iframe );
			const iframeDoc = iframe.contentDocument!;
			// Mount into a child element (not the iframe `body` directly, which
			// React warns against) so the wrapper's `ownerDocument` is the iframe.
			const mount = iframeDoc.createElement( 'div' );
			iframeDoc.body.appendChild( mount );

			const { unmount } = await render(
				<ThemeProvider
					isRoot
					color={ { primary: PRIMARY } }
					cornerRadius="moderate"
				>
					<div>x</div>
				</ThemeProvider>,
				{ container: mount }
			);

			expect( readProp( iframeDoc.documentElement, BRAND_BG ) ).toBe(
				PRIMARY
			);
			expect( iframeDoc.documentElement ).toHaveAttribute(
				'data-wpds-root-provider',
				'true'
			);
			expect( iframeDoc.documentElement ).toHaveAttribute(
				'data-wpds-corner-radius',
				'moderate'
			);
			expect( document.documentElement ).not.toHaveAttribute(
				'data-wpds-root-provider'
			);
			expect( document.documentElement ).not.toHaveAttribute(
				'data-wpds-corner-radius'
			);
			expect( readProp( document.documentElement, BRAND_BG ) ).toBe(
				DEFAULT_PRIMARY
			);

			await unmount();
			iframe.remove();
		} );

		it( 'warns when multiple root providers share a document', async () => {
			// Competing root providers intentionally conflict. Keep their document
			// separate so their cleanup order cannot change later tests' tokens.
			const iframe = document.createElement( 'iframe' );
			document.body.appendChild( iframe );
			const iframeDoc = iframe.contentDocument!;
			const container = iframeDoc.createElement( 'div' );
			iframeDoc.body.appendChild( container );
			let unmount:
				Awaited< ReturnType< typeof render > >[ 'unmount' ] | undefined;

			try {
				( { unmount } = await render(
					<>
						<ThemeProvider isRoot color={ { primary: PRIMARY } }>
							<div>a</div>
						</ThemeProvider>
						<ThemeProvider
							isRoot
							color={ { primary: OTHER_PRIMARY } }
						>
							<div>b</div>
						</ThemeProvider>
					</>,
					{ container }
				) );

				expect( console ).toHaveWarnedWith(
					expect.stringContaining( 'More than one root provider' )
				);
			} finally {
				await unmount?.();
				iframe.remove();
			}
		} );

		it( 'does not warn for a single root provider', async () => {
			await render(
				<ThemeProvider isRoot color={ { primary: PRIMARY } }>
					<div>x</div>
				</ThemeProvider>
			);

			expect( console ).not.toHaveWarned();
		} );
		describe( 'cornerRadius forwarding', () => {
			it( 'forwards the preset attributes and tokens to the document root when isRoot is set', async () => {
				await render(
					<ThemeProvider isRoot cornerRadius="moderate">
						<div data-testid="child">x</div>
					</ThemeProvider>
				);

				const provider = getScopingProvider(
					screen.getByTestId( 'child' )
				);
				const forwarded = readProp(
					document.documentElement,
					BORDER_RADIUS_SM
				);

				expect( document.documentElement ).toHaveAttribute(
					'data-wpds-root-provider',
					'true'
				);
				expect( document.documentElement ).toHaveAttribute(
					'data-wpds-corner-radius',
					'moderate'
				);

				// `:root` resolves to the same `moderate` value as the provider.
				expect( forwarded ).toBeTruthy();
				expect( forwarded ).toBe(
					readProp( provider, BORDER_RADIUS_SM )
				);
			} );

			it( 'updates the document-root attributes when the preset changes', async () => {
				const { rerender } = await render(
					<ThemeProvider isRoot cornerRadius="moderate">
						<div>x</div>
					</ThemeProvider>
				);

				await rerender(
					<ThemeProvider isRoot cornerRadius="pronounced">
						<div>x</div>
					</ThemeProvider>
				);

				expect( document.documentElement ).toHaveAttribute(
					'data-wpds-root-provider',
					'true'
				);
				expect( document.documentElement ).toHaveAttribute(
					'data-wpds-corner-radius',
					'pronounced'
				);
			} );

			it( 'restores previous document-root attributes on unmount', async () => {
				const root = document.documentElement;
				root.setAttribute( 'data-wpds-root-provider', 'previous' );
				root.setAttribute( 'data-wpds-corner-radius', 'none' );
				let unmount: undefined | ( () => void );

				try {
					( { unmount } = await render(
						<ThemeProvider isRoot cornerRadius="moderate">
							<div>x</div>
						</ThemeProvider>
					) );

					expect( root ).toHaveAttribute(
						'data-wpds-root-provider',
						'true'
					);
					expect( root ).toHaveAttribute(
						'data-wpds-corner-radius',
						'moderate'
					);

					await unmount();
					unmount = undefined;

					expect( root ).toHaveAttribute(
						'data-wpds-root-provider',
						'previous'
					);
					expect( root ).toHaveAttribute(
						'data-wpds-corner-radius',
						'none'
					);
				} finally {
					unmount?.();
					root.removeAttribute( 'data-wpds-root-provider' );
					root.removeAttribute( 'data-wpds-corner-radius' );
				}
			} );

			it( 'does not forward the preset to the document root by default', async () => {
				await render(
					<ThemeProvider cornerRadius="moderate">
						<div data-testid="child">x</div>
					</ThemeProvider>
				);

				const provider = getScopingProvider(
					screen.getByTestId( 'child' )
				);

				// `:root` keeps the base preset rather than the provider's
				// `moderate` one, since the provider is not a root provider.
				expect(
					readProp( document.documentElement, BORDER_RADIUS_SM )
				).not.toBe( readProp( provider, BORDER_RADIUS_SM ) );
				expect( document.documentElement ).not.toHaveAttribute(
					'data-wpds-root-provider'
				);
				expect( document.documentElement ).not.toHaveAttribute(
					'data-wpds-corner-radius'
				);
			} );
		} );
	} );

	describe( 'nested providers', () => {
		it( 'overrides the settings it defines and inherits the rest', async () => {
			await render(
				<ThemeProvider
					color={ { primary: PRIMARY, background: BACKGROUND } }
					cursor={ { control: 'pointer' } }
					cornerRadius="pronounced"
				>
					<ThemeProvider>
						<div data-testid="inheriting">a</div>
					</ThemeProvider>
					<ThemeProvider color={ { primary: OTHER_PRIMARY } }>
						<div data-testid="overriding">b</div>
					</ThemeProvider>
				</ThemeProvider>
			);

			const inheriting = getScopingProvider(
				screen.getByTestId( 'inheriting' )
			);
			const overriding = getScopingProvider(
				screen.getByTestId( 'overriding' )
			);

			// A nested provider with no settings of its own inherits everything
			// and re-applies color tokens so portaled descendants have them.
			expect( readProp( inheriting, BRAND_BG ) ).toBe( PRIMARY );
			expect( readProp( inheriting, SURFACE_BG ) ).toBe( BACKGROUND );
			expect( readProp( inheriting, CURSOR_CONTROL ) ).toBe( 'pointer' );
			expect( inheriting ).toHaveAttribute(
				'data-wpds-corner-radius',
				'pronounced'
			);

			// A nested provider overrides only what it defines (`primary`),
			// inheriting the rest (`background`, `cursor`, `cornerRadius`).
			expect( readProp( overriding, BRAND_BG ) ).toBe( OTHER_PRIMARY );
			expect( readProp( overriding, SURFACE_BG ) ).toBe( BACKGROUND );
			expect( readProp( overriding, CURSOR_CONTROL ) ).toBe( 'pointer' );
			expect( overriding ).toHaveAttribute(
				'data-wpds-corner-radius',
				'pronounced'
			);
		} );
	} );
} );
