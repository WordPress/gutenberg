/**
 * Shows the color variation picker with a theme's color variations, as the
 * Site Editor's Styles → Colors → Palette screen offers them.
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
	// The `editsite-` prefix makes Storybook load the Site Editor's styles,
	// which include this package's.
	id: 'editsite-color-variations',
	title: 'Editor/Global Styles/Color Variations',
	component: ColorVariations,
	args: {
		title: 'Palette',
	},
	argTypes: {
		title: { control: 'text' },
		gap: { control: { type: 'number', min: 0, max: 8 } },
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

// The theme's color variations, like the files in a block theme's styles folder.
const THEME_VARIATIONS: StyleVariation[] = [
	[ 'Ocean', [ '#f4f8fb', '#0b2638', '#1f7a8c', '#bfdbe7', '#e07a5f' ] ],
	[ 'Terracotta', [ '#fbf4ee', '#2b1d16', '#c8553d', '#f2d0a4', '#588b8b' ] ],
	[ 'Forest', [ '#f3f5ef', '#1c2b1f', '#3a6b35', '#cbd5c0', '#e3b23c' ] ],
	[ 'Midnight', [ '#14141f', '#f2f2f7', '#8e7dff', '#2a2a3d', '#ff8fa3' ] ],
].map( ( [ title, colors ] ) => ( {
	title: title as string,
	settings: {
		color: {
			palette: { theme: palette( title as string, colors as string[] ) },
		},
	},
} ) );

// A site with no colors of its own, and a setting every pick must keep.
const UNCUSTOMIZED: GlobalStylesConfig = {
	settings: {},
	styles: { spacing: { blockGap: '2rem' } },
};

// A site whose owner already set its colors by hand.
const CUSTOMIZED: GlobalStylesConfig = {
	settings: {
		color: {
			palette: {
				theme: palette( 'Custom', [
					'#fff8e1',
					'#3e2723',
					'#ff7043',
					'#ffe0b2',
					'#6d4c41',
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
	title?: string;
	gap?: number;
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

type StoryArgs = { title?: string; gap?: number };

export const ThemeVariations = ( args: StoryArgs ) => (
	<Demo { ...args } initialValue={ UNCUSTOMIZED } />
);

export const CustomizedSite = ( args: StoryArgs ) => (
	<Demo { ...args } initialValue={ CUSTOMIZED } />
);
