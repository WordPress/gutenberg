import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GlobalStylesContext } from '../context';
import FontSizes from '../font-sizes/font-sizes';
import ScreenTextShadows from '../screen-text-shadows';
import ShadowsPanel from '../shadows-panel';

globalThis.wpVitest.mockMatchMedia();

describe.each( [
	{
		label: 'Add shadow',
		Panel: ShadowsPanel,
		path: 'shadow.presets',
		value: { shadow: '1px 2px 3px black' },
		originalSlug: 'shadow-1',
	},
	{
		label: 'Add text shadow',
		Panel: ScreenTextShadows,
		path: 'typography.textShadowPresets',
		value: { textShadow: '1px 2px 3px black' },
		originalSlug: 'text-shadow-1',
	},
	{
		label: 'Add font size',
		Panel: FontSizes,
		path: 'typography.fontSizes',
		value: { size: '20px' },
		originalSlug: 'large',
	},
] )( '$label', ( { label, Panel, path, value, originalSlug } ) => {
	function addPreset( themeSlugs: string[], customSlugs: string[] ) {
		const [ section, key ] = path.split( '.' );
		const preset = ( slug: string ) => ( { slug, name: slug, ...value } );
		const theme = themeSlugs.map( preset );
		const custom = customSlugs.map( preset );
		const onChange = vi.fn();
		render(
			<GlobalStylesContext.Provider
				value={ {
					base: { settings: { [ section ]: { [ key ]: { theme } } } },
					user: {
						settings: { [ section ]: { [ key ]: { custom } } },
					},
					merged: {
						settings: {
							[ section ]: { [ key ]: { theme, custom } },
						},
					},
					onChange,
				} }
			>
				<Panel />
			</GlobalStylesContext.Provider>
		);

		fireEvent.click( screen.getByRole( 'button', { name: label } ) );

		expect( onChange ).toHaveBeenCalledTimes( 1 );
		return onChange.mock.calls[ 0 ][ 0 ].settings[ section ][ key ].custom;
	}

	it( 'starts at custom-1 when the theme uses other prefixes', () => {
		expect( addPreset( [ originalSlug ], [] ) ).toEqual( [
			expect.objectContaining( { slug: 'custom-1' } ),
		] );
	} );

	it( 'skips custom slugs already used by the theme', () => {
		expect( addPreset( [ 'custom-2' ], [ 'custom-1' ] )[ 1 ].slug ).toBe(
			'custom-3'
		);
	} );

	it( 'keeps saved presets and numbers the new one after them', () => {
		expect(
			addPreset( [ 'custom-1' ], [ originalSlug, 'custom-2' ] )
		).toEqual( [
			{ slug: originalSlug, name: originalSlug, ...value },
			{ slug: 'custom-2', name: 'custom-2', ...value },
			expect.objectContaining( { slug: 'custom-3' } ),
		] );
	} );
} );

describe.each( [
	{
		label: 'Add shadow',
		Panel: ShadowsPanel,
		section: 'shadow',
		key: 'presets',
		value: { shadow: '1px 2px 3px black' },
		legacySlug: 'shadow-1',
		legacyName: 'Shadow 1',
		newName: 'Shadow 2',
	},
	{
		label: 'Add text shadow',
		Panel: ScreenTextShadows,
		section: 'typography',
		key: 'textShadowPresets',
		value: { textShadow: '1px 2px 3px black' },
		legacySlug: 'text-shadow-1',
		legacyName: 'Text Shadow 1',
		newName: 'Text Shadow 2',
	},
] )(
	'$label after a custom preset saved without the custom- prefix',
	( {
		label,
		Panel,
		section,
		key,
		value,
		legacySlug,
		legacyName,
		newName,
	} ) => {
		it( 'does not reuse the number of the saved preset', () => {
			const custom = [ { slug: legacySlug, name: legacyName, ...value } ];
			const onChange = vi.fn();
			render(
				<GlobalStylesContext.Provider
					value={ {
						base: { settings: { [ section ]: { [ key ]: {} } } },
						user: {
							settings: { [ section ]: { [ key ]: { custom } } },
						},
						merged: {
							settings: { [ section ]: { [ key ]: { custom } } },
						},
						onChange,
					} }
				>
					<Panel />
				</GlobalStylesContext.Provider>
			);

			fireEvent.click( screen.getByRole( 'button', { name: label } ) );

			expect(
				onChange.mock.calls[ 0 ][ 0 ].settings[ section ][ key ].custom
			).toEqual( [
				custom[ 0 ],
				expect.objectContaining( { slug: 'custom-2', name: newName } ),
			] );
		} );
	}
);
