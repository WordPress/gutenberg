// `useThemeProviderStyles` is the resolution layer behind `ThemeProvider`. These
// tests focus on what the hook uniquely owns:
//
// - `resolvedSettings`: how each setting is resolved (local prop > inherited from
//   a parent provider > built-in default when generating), which is the value
//   propagated through context to descendant providers. Color stays unset when
//   neither local nor inherited seeds are present.
// - when color custom properties are emitted (any resolved color) vs omitted
//   (total default only)
// - the legacy `wp-admin` / `wp-components` bridge in `themeProviderStyles`, which
//   the `ThemeProvider` tests intentionally do not cover.
//
// The resolved values of the semantic `--wpds-*` tokens are covered by the
// `ThemeProvider` tests (which read them as computed CSS custom properties).

import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { type ReactNode } from 'react';
import { ThemeProvider } from '../theme-provider';
import { useThemeProviderStyles } from '../use-theme-provider-styles';
import { DEFAULT_SEED_COLORS } from '../color-ramps';
import { DEFAULT_THEME_SETTINGS } from '../default-theme-settings';
import { shadowTokensCSS } from '../shadow';
import fallbacks from '../../prebuilt/js/design-token-fallbacks.mjs';

describe( 'useThemeProviderStyles', () => {
	describe( 'resolvedSettings', () => {
		it( 'leaves color unset by default, expecting that CSS or build fallbacks apply', () => {
			const { result } = renderHook( () => useThemeProviderStyles() );

			expect( result.current.resolvedSettings.color ).toEqual( {} );
			expect( result.current.resolvedSettings.cursor ).toBeUndefined();
			// `cornerRadius` falls back to the prebuilt default.
			expect( result.current.resolvedSettings.cornerRadius ).toBe(
				'subtle'
			);
		} );

		it( 'uses locally provided settings', () => {
			const { result } = renderHook( () =>
				useThemeProviderStyles( {
					color: { primary: '#1e90ff', background: '#f8f8f8' },
					cursor: { control: 'pointer' },
					cornerRadius: 'moderate',
				} )
			);

			expect( result.current.resolvedSettings.color ).toEqual( {
				primary: '#1e90ff',
				background: '#f8f8f8',
			} );
			expect( result.current.resolvedSettings.cursor ).toEqual( {
				control: 'pointer',
			} );
			expect( result.current.resolvedSettings.cornerRadius ).toBe(
				'moderate'
			);
		} );

		describe( 'within a parent provider', () => {
			const wrapper = ( { children }: { children: ReactNode } ) => (
				<ThemeProvider
					color={ { primary: '#abcdef', background: '#222222' } }
					cursor={ { control: 'pointer' } }
					cornerRadius="pronounced"
				>
					{ children }
				</ThemeProvider>
			);

			it( 'inherits every unset setting from the parent', () => {
				const { result } = renderHook( () => useThemeProviderStyles(), {
					wrapper,
				} );

				expect( result.current.resolvedSettings.color ).toEqual( {
					primary: '#abcdef',
					background: '#222222',
				} );
				expect( result.current.resolvedSettings.cursor ).toEqual( {
					control: 'pointer',
				} );
				expect( result.current.resolvedSettings.cornerRadius ).toBe(
					'pronounced'
				);
			} );

			it( 'resolves each setting independently: local wins, unset inherits', () => {
				const { result } = renderHook(
					() =>
						useThemeProviderStyles( {
							color: { primary: '#00ff00' },
						} ),
					{ wrapper }
				);

				expect( result.current.resolvedSettings.color ).toEqual( {
					// Provided locally.
					primary: '#00ff00',
					// `background` keeps inheriting from the parent.
					background: '#222222',
				} );
				// `cursor` and `cornerRadius` keep inheriting from the parent.
				expect( result.current.resolvedSettings.cursor ).toEqual( {
					control: 'pointer',
				} );
				expect( result.current.resolvedSettings.cornerRadius ).toBe(
					'pronounced'
				);
			} );

			it( 'resets a setting to its default when given the default value', () => {
				const { result } = renderHook(
					() =>
						useThemeProviderStyles( {
							color: {
								background:
									DEFAULT_THEME_SETTINGS.color.background,
							},
							cornerRadius: DEFAULT_THEME_SETTINGS.cornerRadius,
						} ),
					{ wrapper }
				);

				expect( result.current.resolvedSettings.color ).toEqual( {
					primary: '#abcdef',
					background: DEFAULT_THEME_SETTINGS.color.background,
				} );
				expect( result.current.resolvedSettings.cornerRadius ).toBe(
					DEFAULT_THEME_SETTINGS.cornerRadius
				);
			} );
		} );

		it( 'matches the published defaults when a setting is neither set nor inherited', () => {
			// Setting one color seed makes the provider resolve the other one
			// to its default.
			const { result } = renderHook( () =>
				useThemeProviderStyles( {
					color: {
						background: DEFAULT_THEME_SETTINGS.color.background,
					},
				} )
			);

			expect( result.current.resolvedSettings.color ).toEqual(
				DEFAULT_THEME_SETTINGS.color
			);
			expect( result.current.resolvedSettings.cornerRadius ).toBe(
				DEFAULT_THEME_SETTINGS.cornerRadius
			);
			expect( Object.isFrozen( DEFAULT_THEME_SETTINGS.color ) ).toBe(
				true
			);
		} );
	} );

	describe( 'color styles', () => {
		it( 'omits color custom properties by default', () => {
			const { result } = renderHook( () => useThemeProviderStyles() );

			expect( result.current.themeProviderStyles ).not.toHaveProperty(
				'--wp-admin-theme-color'
			);
			expect( result.current.themeProviderStyles ).not.toHaveProperty(
				'--wpds-color-background-interactive-brand-strong'
			);
		} );

		it( 'emits color properties when at least one setting is provided', () => {
			const { result } = renderHook( () =>
				useThemeProviderStyles( { color: { primary: '#1e90ff' } } )
			);

			expect( result.current.resolvedSettings.color ).toEqual( {
				primary: '#1e90ff',
				background: DEFAULT_SEED_COLORS.background,
			} );
			expect(
				result.current.themeProviderStyles[
					'--wpds-color-background-interactive-brand-strong'
				]
			).toBe( '#1189f8' );
		} );

		it( 'keeps white legacy accent text when it fits the legacy accent', () => {
			const { result } = renderHook( () =>
				useThemeProviderStyles( {
					color: { primary: '#007cba', background: '#aaa' },
				} )
			);
			const styles = result.current.themeProviderStyles;

			// The semantic text color does not fit the legacy accent.
			expect(
				styles[ '--wpds-color-foreground-interactive-brand-strong' ]
			).not.toBe( '#fff' );
			expect( styles[ '--wp-components-color-accent-inverted' ] ).toBe(
				'#fff'
			);
		} );

		it( 'emits neutral interactive background state properties from the background ramp', () => {
			const { result } = renderHook( () =>
				useThemeProviderStyles( { color: { background: '#222222' } } )
			);
			const styles = result.current.themeProviderStyles;

			expect(
				styles[ '--wpds-color-background-interactive-neutral' ]
			).toBe(
				styles[ '--wpds-color-background-surface-neutral-strong' ]
			);
			expect(
				styles[ '--wpds-color-background-interactive-neutral-active' ]
			).toBe(
				styles[ '--wpds-color-background-surface-neutral-strong' ]
			);
			expect(
				styles[ '--wpds-color-background-interactive-neutral-disabled' ]
			).toBe(
				styles[ '--wpds-color-background-surface-neutral-strong' ]
			);
		} );

		it( 'scales the shadows for the neutral surface color, not the seed', () => {
			// Both seeds generate the same neutral surface color, `#9d9d9d`.
			const expected = Object.fromEntries( shadowTokensCSS( '#9d9d9d' ) )[
				'--wpds-shadow-outer-md'
			];

			for ( const background of [ '#777777', '#999999' ] ) {
				const styles = renderHook( () =>
					useThemeProviderStyles( { color: { background } } )
				).result.current.themeProviderStyles;

				expect(
					styles[ '--wpds-color-background-surface-neutral' ]
				).toBe( '#9d9d9d' );
				expect( styles[ '--wpds-shadow-outer-md' ] ).toBe( expected );
			}
		} );

		it( 're-emits inherited color tokens so portaled subtrees can re-apply them', () => {
			const wrapper = ( { children }: { children: ReactNode } ) => (
				<ThemeProvider
					color={ { primary: '#abcdef', background: '#222222' } }
				>
					{ children }
				</ThemeProvider>
			);

			const { result } = renderHook( () => useThemeProviderStyles(), {
				wrapper,
			} );

			expect( result.current.resolvedSettings.color ).toEqual( {
				primary: '#abcdef',
				background: '#222222',
			} );
			expect( result.current.themeProviderStyles ).toHaveProperty(
				'--wp-admin-theme-color',
				'#abcdef'
			);
			expect( result.current.themeProviderStyles ).toHaveProperty(
				'--wpds-color-background-interactive-brand-strong',
				'#abcdef'
			);
		} );
	} );

	describe( 'legacy wp-admin / wp-components bridge', () => {
		it( 'derives the wp-admin theme color from the primary seed', () => {
			const { result } = renderHook( () =>
				useThemeProviderStyles( { color: { primary: '#1e90ff' } } )
			);
			const styles = result.current.themeProviderStyles;

			expect( styles[ '--wp-admin-theme-color' ] ).toBe( '#1e90ff' );
			expect( styles[ '--wp-admin-theme-color--rgb' ] ).toBe(
				'30, 144, 255'
			);
		} );

		it( 'aliases the wp-components colors onto the wp-admin and semantic tokens', () => {
			const { result } = renderHook( () =>
				useThemeProviderStyles( { color: { primary: '#1e90ff' } } )
			);
			const styles = result.current.themeProviderStyles;

			expect( styles[ '--wp-components-color-accent' ] ).toBe(
				'var(--wp-admin-theme-color)'
			);
			expect( styles[ '--wp-components-color-accent-inverted' ] ).toBe(
				'var(--wpds-color-foreground-interactive-brand-strong)'
			);
			expect( styles[ '--wp-components-color-background' ] ).toBe(
				'var(--wpds-color-background-surface-neutral-strong)'
			);
		} );
	} );

	describe( 'contrast', () => {
		it( 'resolves to standard by default and leaves color unset', () => {
			const { result } = renderHook( () => useThemeProviderStyles() );

			expect( result.current.resolvedSettings.contrast ).toBe(
				'standard'
			);
			expect( result.current.themeProviderStyles ).not.toHaveProperty(
				'--wpds-color-foreground-content-neutral'
			);
		} );

		it( 'treats an unknown value as standard', () => {
			const { result } = renderHook( () =>
				useThemeProviderStyles( {
					// @ts-expect-error Testing an invalid value.
					contrast: 'high',
				} )
			);

			expect( result.current.resolvedSettings.contrast ).toBe(
				'standard'
			);
			expect( result.current.themeProviderStyles ).not.toHaveProperty(
				'--wpds-color-foreground-content-neutral'
			);
		} );

		it( 'generates colors from the default seeds when only contrast is set', () => {
			const { result: standard } = renderHook( () =>
				useThemeProviderStyles( {
					color: { background: DEFAULT_SEED_COLORS.background },
				} )
			);
			const { result } = renderHook( () =>
				useThemeProviderStyles( { contrast: 'more' } )
			);

			expect( result.current.resolvedSettings.color ).toEqual( {
				primary: DEFAULT_SEED_COLORS.primary,
				background: DEFAULT_SEED_COLORS.background,
			} );
			const key = '--wpds-color-foreground-content-neutral';
			expect( result.current.themeProviderStyles ).toHaveProperty( key );
			expect( result.current.themeProviderStyles[ key ] ).not.toBe(
				standard.current.themeProviderStyles[ key ]
			);
		} );

		it( 'inherits the parent value', () => {
			const wrapper = ( { children }: { children: ReactNode } ) => (
				<ThemeProvider contrast="less">{ children }</ThemeProvider>
			);

			const { result } = renderHook( () => useThemeProviderStyles(), {
				wrapper,
			} );

			expect( result.current.resolvedSettings.contrast ).toBe( 'less' );
			expect( result.current.themeProviderStyles ).toHaveProperty(
				'--wpds-color-foreground-content-neutral'
			);
		} );

		it.each( [ 'less', 'more' ] as const )(
			'reports no color warnings for the default seeds at %s',
			( contrast ) => {
				const { result } = renderHook( () =>
					useThemeProviderStyles( { contrast } )
				);

				expect( result.current.colorWarnings ).toEqual( [] );
			}
		);
	} );

	describe( 'cursor', () => {
		it( 'sets the cursor control custom property when provided', () => {
			const { result } = renderHook( () =>
				useThemeProviderStyles( { cursor: { control: 'pointer' } } )
			);

			expect(
				result.current.themeProviderStyles[ '--wpds-cursor-control' ]
			).toBe( 'pointer' );
		} );

		it( 'omits the cursor control custom property by default', () => {
			const { result } = renderHook( () => useThemeProviderStyles() );

			expect( result.current.themeProviderStyles ).not.toHaveProperty(
				'--wpds-cursor-control'
			);
		} );

		it( 'has a published default that matches the cursor control design token', () => {
			// The provider sets no cursor by default, so the default cursor
			// is the value of the design token.
			expect( DEFAULT_THEME_SETTINGS.cursor.control ).toBe(
				fallbacks[ '--wpds-cursor-control' ]
			);
		} );
	} );
} );
