/**
 * Shows ColorVariations with given `variations`, the way a host outside the
 * Site Editor, such as a chat, would use it.
 */
import { useState } from '@wordpress/element';
import type {
	GlobalStylesConfig,
	StyleVariation,
} from '@wordpress/global-styles-engine';
import { ColorVariations } from '../color-variations';

export default {
	// The `editsite-` prefix makes Storybook load the Site Editor's styles,
	// which include this package's.
	id: 'editsite-variation-pickers',
	title: 'Editor/Global Styles/Variation Pickers',
	args: { showTitles: true },
	argTypes: { showTitles: { control: 'boolean' } },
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

// Suggested palettes.
const AGENT_PALETTES: StyleVariation[] = [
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
	showTitles,
}: {
	initialValue: GlobalStylesConfig;
	showTitles: boolean;
} ) {
	const [ value, setValue ] = useState( initialValue );
	return (
		<div style={ { maxWidth: 320 } }>
			<ColorVariations
				value={ value }
				baseValue={ BASE }
				onChange={ setValue }
				variations={ AGENT_PALETTES }
				showTitles={ showTitles }
				title="Suggested palettes"
			/>
			<Readout value={ value } />
		</div>
	);
}

export const AgentColors = ( { showTitles }: { showTitles: boolean } ) => (
	<Demo initialValue={ UNCUSTOMIZED } showTitles={ showTitles } />
);

export const CustomizedSiteColors = ( {
	showTitles,
}: {
	showTitles: boolean;
} ) => <Demo initialValue={ CUSTOMIZED } showTitles={ showTitles } />;
