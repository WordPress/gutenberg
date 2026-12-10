/**
 * Shows ColorVariations and TypographyVariations with given `variations`,
 * the way a host outside the Site Editor, such as a chat, would use them.
 */
import { useState } from '@wordpress/element';
import type {
	GlobalStylesConfig,
	StyleVariation,
} from '@wordpress/global-styles-engine';
import { ColorVariations } from '../color-variations';
import type { ColorVariationsProps } from '../color-variations';
import { TypographyVariations } from '../typography-variations';

export default {
	// The `editsite-` prefix makes Storybook load the Site Editor's styles,
	// which include this package's.
	id: 'editsite-variation-pickers',
	title: 'Editor/Global Styles/Variation Pickers',
	args: { showTitles: true, disabled: false },
	argTypes: {
		showTitles: { control: 'boolean' },
		disabled: { control: 'boolean' },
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

const font = ( slug: string, name: string, fontFamily: string ) => ( {
	slug,
	name,
	fontFamily,
} );

const FONTS = [
	font(
		'system-sans',
		'System Sans',
		'-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
	),
	font( 'georgia', 'Georgia', 'Georgia, serif' ),
	font( 'courier', 'Courier New', '"Courier New", monospace' ),
	font( 'trebuchet', 'Trebuchet MS', '"Trebuchet MS", sans-serif' ),
	font( 'palatino', 'Palatino', '"Palatino Linotype", Palatino, serif' ),
];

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
		typography: { fontFamilies: { theme: FONTS } },
	},
	styles: {
		color: {
			background: 'var(--wp--preset--color--base)',
			text: 'var(--wp--preset--color--contrast)',
		},
		typography: {
			fontFamily: 'var(--wp--preset--font-family--system-sans)',
		},
		elements: {
			heading: {
				typography: {
					fontFamily: 'var(--wp--preset--font-family--system-sans)',
				},
			},
		},
	},
};

// Suggested variations. Each font pairing carries its own font families, as
// theme variations do, so that its sample can show its fonts.
const AGENT_PALETTES = [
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

const pairing = ( title: string, heading: string, body: string ) => ( {
	title,
	settings: { typography: { fontFamilies: { theme: FONTS } } },
	styles: {
		typography: {
			fontFamily: `var(--wp--preset--font-family--${ body })`,
		},
		elements: {
			heading: {
				typography: {
					fontFamily: `var(--wp--preset--font-family--${ heading })`,
				},
			},
		},
	},
} );

const AGENT_PAIRINGS = [
	pairing( 'Georgia and System Sans', 'georgia', 'system-sans' ),
	pairing( 'Courier New and Georgia', 'courier', 'georgia' ),
	pairing( 'Trebuchet MS and Palatino', 'trebuchet', 'palatino' ),
];

// The site's own saved styles: an unrelated setting the picks must keep.
const UNCUSTOMIZED: GlobalStylesConfig = {
	settings: {},
	styles: { spacing: { blockGap: '2rem' } },
};

// A site whose owner already picked colors by hand.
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

function Readout( { value }: { value: GlobalStylesConfig } ) {
	const colors = (
		( value.settings?.color?.palette as any )?.theme ?? []
	).map( ( item: any ) => `${ item.slug }: ${ item.color }` );
	const body = ( value.styles?.typography as any )?.fontFamily;
	const heading = ( value.styles?.elements?.heading?.typography as any )
		?.fontFamily;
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
				<li>body font: { body ?? '(theme default)' }</li>
				<li>heading font: { heading ?? '(theme default)' }</li>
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

// The controls every story takes.
interface Controls {
	showTitles: boolean;
	disabled: boolean;
}

function Demo( {
	Picker,
	initialValue,
	variations,
	showTitles,
	disabled,
	title,
}: Controls & {
	// Both pickers take the same props.
	Picker: React.ComponentType< ColorVariationsProps >;
	initialValue: GlobalStylesConfig;
	variations: StyleVariation[];
	title: string;
} ) {
	const [ value, setValue ] = useState( initialValue );
	return (
		<div style={ { maxWidth: 320 } }>
			<Picker
				value={ value }
				baseValue={ BASE }
				onChange={ setValue }
				variations={ variations }
				showTitles={ showTitles }
				disabled={ disabled }
				title={ title }
			/>
			<Readout value={ value } />
		</div>
	);
}

export const AgentColors = ( controls: Controls ) => (
	<Demo
		{ ...controls }
		Picker={ ColorVariations }
		initialValue={ UNCUSTOMIZED }
		variations={ AGENT_PALETTES }
		title="Suggested palettes"
	/>
);

export const AgentFonts = ( controls: Controls ) => (
	<Demo
		{ ...controls }
		Picker={ TypographyVariations }
		initialValue={ UNCUSTOMIZED }
		variations={ AGENT_PAIRINGS }
		title="Suggested fonts"
	/>
);

export const CustomizedSiteColors = ( controls: Controls ) => (
	<Demo
		{ ...controls }
		Picker={ ColorVariations }
		initialValue={ CUSTOMIZED }
		variations={ AGENT_PALETTES }
		title="Suggested palettes"
	/>
);
