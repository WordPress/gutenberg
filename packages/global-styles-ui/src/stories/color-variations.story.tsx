/**
 * Shows the color variation picker with a theme's color variations, as the
 * Site Editor's Styles → Colors → Palette screen offers them, and with
 * variations given through the `variations` prop.
 */
import { useMemo, useState } from '@wordpress/element';
import {
	createReduxStore,
	createRegistry,
	RegistryProvider,
} from '@wordpress/data';
import type {
	GlobalStylesConfig,
	StyleVariation,
} from '@wordpress/global-styles-engine';
import { ColorVariations } from '../color-variations';

export default {
	// The `globalstylesui-` prefix makes Storybook load this package's styles.
	id: 'globalstylesui-color-variations',
	title: 'Editor/Global Styles/Color Variations',
	component: ColorVariations,
	args: {
		showCurrent: true,
	},
	argTypes: {
		title: { control: 'text' },
		gap: { control: { type: 'number', min: 0, max: 8 } },
		showCurrent: { control: 'boolean' },
		value: { control: false },
		baseValue: { control: false },
		onChange: { control: false },
	},
};

const palette = ( name: string, colors: string[] ) =>
	[ 'base', 'contrast', 'accent-1', 'accent-2', 'accent-3' ].map(
		( slug, index ) => ( {
			slug,
			name: `${ name } ${ slug }`,
			color: colors[ index ],
		} )
	);

// The theme's own styles, like a block theme's theme.json.
const BASE: GlobalStylesConfig = {
	settings: {
		color: {
			palette: {
				theme: palette( 'Theme', [
					'#ffffff',
					'#111111',
					'#ffee58',
					'#f6cff4',
					'#503aa8',
				] ),
			},
		},
	},
	styles: {
		color: {
			background: 'var(--wp--preset--color--base)',
			text: 'var(--wp--preset--color--contrast)',
		},
	},
};

const colorVariations = (
	variations: Array< [ string, string[] ] >
): StyleVariation[] =>
	variations.map( ( [ title, colors ] ) => ( {
		title,
		settings: { color: { palette: { theme: palette( title, colors ) } } },
	} ) );

// The theme's color variations, like the files in a block theme's styles folder.
const THEME_VARIATIONS = colorVariations( [
	[ 'Ocean', [ '#f4f8fb', '#0b2638', '#1f7a8c', '#bfdbe7', '#e07a5f' ] ],
	[ 'Terracotta', [ '#fbf4ee', '#2b1d16', '#c8553d', '#f2d0a4', '#588b8b' ] ],
	[ 'Forest', [ '#f3f5ef', '#1c2b1f', '#3a6b35', '#cbd5c0', '#e3b23c' ] ],
	[ 'Midnight', [ '#14141f', '#f2f2f7', '#8e7dff', '#2a2a3d', '#ff8fa3' ] ],
] );

// Palettes a host suggests in place of the theme's, such as an AI chat would.
const SUGGESTED_PALETTES = colorVariations( [
	[ 'Sunrise', [ '#fff7ed', '#3b1d0f', '#f97316', '#fed7aa', '#0f766e' ] ],
	[ 'Lagoon', [ '#f0fdfa', '#042f2e', '#0d9488', '#99f6e4', '#be123c' ] ],
	[ 'Orchard', [ '#fefce8', '#1a2e05', '#65a30d', '#d9f99d', '#9333ea' ] ],
	[ 'Slate', [ '#0f172a', '#f1f5f9', '#38bdf8', '#1e293b', '#fbbf24' ] ],
] );

// A site with no colors of its own, and a setting every pick must keep.
const UNCUSTOMIZED: GlobalStylesConfig = {
	settings: {},
	styles: { spacing: { blockGap: '2rem' } },
};

// A site whose owner already set its colors by hand, unlike any suggestion.
const CUSTOMIZED: GlobalStylesConfig = {
	settings: {
		color: {
			palette: {
				theme: palette( 'Custom', [
					'#fdf2f8',
					'#500724',
					'#db2777',
					'#fbcfe8',
					'#0369a1',
				] ),
			},
		},
	},
	styles: { spacing: { blockGap: '2rem' } },
};

/**
 * Creates a registry whose core data store offers the theme's color
 * variations, which the picker reads when it's given none.
 *
 * @return The registry.
 */
function createThemeRegistry() {
	const registry = createRegistry();
	registry.register(
		createReduxStore( 'core', {
			reducer: ( state = null ) => state,
			selectors: {
				__experimentalGetCurrentThemeGlobalStylesVariations: () =>
					THEME_VARIATIONS,
			},
		} )
	);
	return registry;
}

function Readout( { value }: { value: GlobalStylesConfig } ) {
	const colors = (
		( value.settings?.color?.palette as any )?.theme ?? []
	).map( ( item: any ) => `${ item.slug }: ${ item.color }` );
	return (
		<div style={ { marginTop: 24, fontSize: 12 } }>
			<strong>
				Saved styles after the pick (what onChange returned)
			</strong>
			<ul style={ { fontFamily: 'monospace', paddingLeft: 16 } }>
				<li>
					palette:{ ' ' }
					{ colors.length ? colors.join( ', ' ) : '(theme default)' }
				</li>
				<li>
					blockGap (must survive every pick):{ ' ' }
					{ ( value.styles?.spacing as any )?.blockGap ?? 'LOST' }
				</li>
			</ul>
			<details>
				<summary>Full value</summary>
				<pre>{ JSON.stringify( value, null, 2 ) }</pre>
			</details>
		</div>
	);
}

function Demo( {
	initialValue,
	...props
}: {
	initialValue: GlobalStylesConfig;
	variations?: StyleVariation[];
	title?: string;
	gap?: number;
	showCurrent?: boolean;
} ) {
	const registry = useMemo( createThemeRegistry, [] );
	const [ value, setValue ] = useState( initialValue );
	return (
		<RegistryProvider value={ registry }>
			<div style={ { maxWidth: 320 } }>
				<ColorVariations
					{ ...props }
					value={ value }
					baseValue={ BASE }
					onChange={ setValue }
				/>
				<Readout value={ value } />
			</div>
		</RegistryProvider>
	);
}

type StoryArgs = { title?: string; gap?: number; showCurrent?: boolean };

/**
 * No `variations` prop, so the picker shows Default and the theme's color
 * variations, as the Site Editor does. The site has no colors of its own.
 */
export const ThemeVariations = ( args: StoryArgs ) => (
	<Demo { ...args } initialValue={ UNCUSTOMIZED } />
);
ThemeVariations.args = { title: 'Palette' };

/**
 * Shows the passed variation combinations.
 */
export const GivenVariations = ( args: StoryArgs ) => (
	<Demo
		{ ...args }
		initialValue={ UNCUSTOMIZED }
		variations={ SUGGESTED_PALETTES }
	/>
);
GivenVariations.args = { title: 'Suggested palettes' };

export const GivenVariationsOnACustomizedSite = ( args: StoryArgs ) => (
	<Demo
		{ ...args }
		initialValue={ CUSTOMIZED }
		variations={ SUGGESTED_PALETTES }
	/>
);
GivenVariationsOnACustomizedSite.args = { title: 'Suggested palettes' };

// A site whose colors are one of the suggestions.
const USING_LAGOON: GlobalStylesConfig = {
	settings: { color: SUGGESTED_PALETTES[ 1 ].settings?.color },
	styles: { spacing: { blockGap: '2rem' } },
};

export const GivenVariationsIncludingTheSiteColors = ( args: StoryArgs ) => (
	<Demo
		{ ...args }
		initialValue={ USING_LAGOON }
		variations={ SUGGESTED_PALETTES }
	/>
);
GivenVariationsIncludingTheSiteColors.args = { title: 'Suggested palettes' };
