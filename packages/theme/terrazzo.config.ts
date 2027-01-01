import { defineConfig, type Config } from '@terrazzo/parser';
import pluginCSS from '@terrazzo/plugin-css';
import { makeCSSVar } from '@terrazzo/token-tools/css';
import pluginTokenData from './bin/terrazzo-plugin-token-data/index.ts';
import pluginDsTokenDocs from './bin/terrazzo-plugin-ds-tokens-docs/index.ts';
import inlineAliasValues from './bin/terrazzo-plugin-inline-alias-values/index.ts';
import typescriptTypes from './bin/terrazzo-plugin-typescript-types/index.ts';
import pluginBreakpoints from './bin/terrazzo-plugin-breakpoints/index.ts';
import { SEMANTIC_COLOR_CONTRAST_PAIRS } from './src/semantic-color-contrast-pairs.ts';

const cornerRadiusPermutations = [
	'none',
	'subtle',
	'moderate',
	'pronounced',
].map( ( cornerRadius ) => ( {
	input: { 'corner-radius': cornerRadius },
	only: {
		sets: [ 'base' ],
		modifiers: [ 'corner-radius' ],
	},
	include: [ 'wpds-border.radius.*' ],
	prepare: ( contents: string ) =>
		`[data-wpds-corner-radius="${ cornerRadius }"],\n:root[data-wpds-root-provider="true"][data-wpds-corner-radius="${ cornerRadius }"] {\n\t${ contents }\n}`,
} ) );

// Plugins can bundle an older `ThemeProvider` that sets the normal text color but
// doesn't know the strong one. Use the normal color for headings there, so they
// don't turn dark on a dark background. Current providers set both colors inline,
// which wins over this rule. `:root` covers providers that theme the whole page.
const OLDER_PROVIDER_ALIASES = `:is(:root, [data-wpds-corner-radius])[style*="--wpds-color-foreground-content-neutral:"] {
	--wpds-color-foreground-content-neutral-strong: var(--wpds-color-foreground-content-neutral);
}`;

const config: Config = {
	tokens: [ './tokens/wpds.resolver.json' ],
	outDir: '.',

	// Preserve source ordering in generated documentation and JavaScript/TypeScript
	// artifacts. The CSS plugin alphabetizes custom properties independently.
	alphabetize: false,

	plugins: [
		inlineAliasValues( {
			pattern: /^wpds-color\.primitive\./,
			filename: 'src/prebuilt/ts/color-tokens.ts',
			tokenId: ( tokenId ) =>
				tokenId
					.replace( /\.primitive/, '' )
					.replace( /^wpds-color\./, '' )
					.replace( /\./g, '-' ),
		} ),
		inlineAliasValues( { pattern: /^wpds-dimension\.primitive\./ } ),
		pluginCSS( {
			filename: 'prebuilt/css/design-tokens.css',
			variableName: ( token ) => makeCSSVar( token.id ),
			permutations: [
				{
					input: {},
					prepare: ( contents ) =>
						`:root {\n\t${ contents }\n}\n\n${ OLDER_PROVIDER_ALIASES }`,
				},
				{
					input: { 'pixel-density': 'high-dpi' },
					only: {
						sets: [ 'base' ],
						modifiers: [ 'pixel-density' ],
					},
					include: [ 'wpds-border.width.focus' ],
					prepare: ( contents ) =>
						`@media ( -webkit-min-device-pixel-ratio: 2 ), ( min-resolution: 192dpi ) {\n\t:root {\n\t\t${ contents }\n\t}\n}`,
				},
				// Each corner-radius preset is applied via the
				// `data-wpds-corner-radius` attribute that `ThemeProvider`
				// sets on its scoping element. A root `ThemeProvider` mirrors
				// its preset attributes directly to the document element so
				// the whole token surface stays consistent on `<html>` (e.g.
				// for PHP-rendered admin UI outside the React app).
				...cornerRadiusPermutations,
			],
			legacyHex: true,
		} ),
		pluginTokenData( {
			filename: 'prebuilt/js/design-tokens.mjs',
			fallbacksFilename: 'prebuilt/js/design-token-fallbacks.mjs',
			scssFilename: false,
			additionalScssFilenames: [
				'../base-styles/internal/_wpds-token-fallbacks.scss',
			],
		} ),
		pluginDsTokenDocs( {
			filename: 'docs/tokens.md',
		} ),
		pluginBreakpoints( {
			tsFilename: 'src/prebuilt/ts/breakpoints.ts',
			cssFilename: 'prebuilt/css/breakpoints.css',
		} ),
		typescriptTypes( {
			filename: 'src/prebuilt/ts/token-types.ts',
			types: [
				{
					name: 'Breakpoint',
					description:
						'Size scale for viewport and container breakpoint tokens.',
					patterns: [ /^wpds-breakpoint\.([^.]+)$/ ],
				},
				{
					name: 'PaddingSize',
					description: 'Size scale for padding tokens.',
					patterns: [ /^wpds-dimension\.padding\.([^.]+)$/ ],
				},
				{
					name: 'GapSize',
					description: 'Size scale for gap tokens.',
					patterns: [ /^wpds-dimension\.gap\.([^.]+)$/ ],
				},
				{
					name: 'ElementSize',
					description: 'Size scale for element sizing tokens.',
					patterns: [ /^wpds-dimension\.size\.([^.]+)$/ ],
				},
				{
					name: 'SurfaceWidthSize',
					description: 'Size scale for surface width tokens.',
					patterns: [ /^wpds-dimension\.surface-width\.([^.]+)$/ ],
				},
				{
					name: 'DurationSize',
					description: 'Size scale for duration tokens.',
					patterns: [ /^wpds-motion\.duration\.([^.]+)$/ ],
				},
				{
					name: 'Easing',
					description: 'Easing curve variants.',
					patterns: [ /^wpds-motion\.easing\.([^.]+)$/ ],
				},
				{
					name: 'BorderRadiusSize',
					description: 'Size scale for border radius tokens.',
					patterns: [ /^wpds-border\.radius\.([^.]+)$/ ],
				},
				{
					name: 'BorderWidthSize',
					description: 'Size scale for border width tokens.',
					patterns: [ /^wpds-border\.width\.([^.]+)$/ ],
				},
				{
					name: 'Target',
					description:
						'Target elements that tokens can be applied to.',
					patterns: [
						/^wpds-color\.[^.]+\.([^.]+)\./,
						/^wpds-dimension\.[^.]+\.([^.]+)\./,
						/^wpds-border\.[^.]+\.([^.]+)\./,
					],
				},
				{
					name: 'SurfaceBackgroundColor',
					description:
						'Background color variants for surface elements.',
					patterns: [
						{
							pattern: /^wpds-color\.background\.surface\.(.+)$/,
							transform: ( variant ) =>
								variant.split( '.' ).join( '-' ),
						},
					],
				},
				{
					name: 'InteractiveBackgroundColor',
					description:
						'Background color variants for interactive elements.',
					patterns: [
						{
							pattern:
								/^wpds-color\.background\.interactive\.(.+)$/,
							transform: ( variant ) =>
								variant
									.split( '.' )
									.join( '-' )
									.replace( /-(active|disabled)$/, '' ),
						},
					],
				},
				{
					name: 'ContentForegroundColor',
					description:
						'Foreground color variants for content text and icons.',
					patterns: [
						{
							pattern: /^wpds-color\.foreground\.content\.(.+)$/,
							transform: ( variant ) =>
								variant.split( '.' ).join( '-' ),
						},
					],
				},
				{
					name: 'InteractiveForegroundColor',
					description:
						'Foreground color variants for interactive element text and icons.',
					patterns: [
						{
							pattern:
								/^wpds-color\.foreground\.interactive\.(.+)$/,
							transform: ( variant ) =>
								variant
									.split( '.' )
									.join( '-' )
									.replace( /-(active|disabled)$/, '' ),
						},
					],
				},
				{
					name: 'SurfaceStrokeColor',
					description: 'Stroke color variants for surface borders.',
					patterns: [
						{
							pattern: /^wpds-color\.stroke\.surface\.(.+)$/,
							transform: ( variant ) =>
								variant.split( '.' ).join( '-' ),
						},
					],
				},
				{
					name: 'InteractiveStrokeColor',
					description:
						'Stroke color variants for interactive element borders.',
					patterns: [
						{
							pattern: /^wpds-color\.stroke\.interactive\.(.+)$/,
							transform: ( variant ) =>
								variant
									.split( '.' )
									.join( '-' )
									.replace( /-(active|disabled)$/, '' ),
						},
					],
				},
				{
					name: 'ForegroundColor',
					description: 'Foreground color variants for text elements.',
					patterns: [
						{
							pattern: /^wpds-color\.foreground\.[^.]+\.(.+)$/,
							transform: ( variant ) =>
								variant.split( '.' ).join( '-' ),
						},
					],
				},
				{
					name: 'FontFamily',
					description: 'Font family variants.',
					patterns: [ /^wpds-typography\.font-family\.([^.]+)$/ ],
				},
				{
					name: 'FontSize',
					description: 'Font size scale.',
					patterns: [ /^wpds-typography\.font-size\.([^.]+)$/ ],
				},
				{
					name: 'FontWeight',
					description: 'Font weight variants.',
					patterns: [ /^wpds-typography\.font-weight\.([^.]+)$/ ],
				},
				{
					name: 'LineHeight',
					description: 'Line height scale.',
					patterns: [ /^wpds-typography\.line-height\.([^.]+)$/ ],
				},
			],
		} ),
	],
	lint: {
		rules: {
			'a11y/min-contrast': [
				'error',
				{
					level: 'AA',
					pairs: SEMANTIC_COLOR_CONTRAST_PAIRS.map(
						( { foreground, background } ) => ( {
							foreground: `wpds-color.${ foreground }`,
							background: `wpds-color.${ background }`,
						} )
					),
				},
			],
			// Primitive color names are generated outside this package and use
			// camelCase names that do not match Terrazzo's kebab-case default.
			'core/consistent-naming': [ 'off', {} ],
		},
	},
};

export default defineConfig( config, {
	cwd: new URL( './', import.meta.url ),
} );
