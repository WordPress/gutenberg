import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { screen, waitFor } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { mergeGlobalStyles } from '@wordpress/global-styles-engine';
import { GlobalStylesContext } from '../context';
import ColorPalettePanel from '../color-palette-panel';

vi.mock( import( '../variations/variations-color' ), () => ( {
	default: () => null,
} ) );

describe( 'ColorPalettePanel', () => {
	it.each( [ 'swatches', 'details' ] )(
		'resolves theme colors in the %s view and preserves untouched references',
		async ( view ) => {
			const theme = [
				{
					name: 'Primary',
					slug: 'primary',
					color: 'var(--wp--custom--colors--brand)',
				},
				{
					name: 'Link',
					slug: 'link',
					color: 'var(--wp--custom--colors--link)',
				},
				{
					name: 'Missing',
					slug: 'missing',
					color: 'var(--wp--custom--colors--missing)',
				},
				{
					name: 'Circular',
					slug: 'circular',
					color: 'var(--wp--preset--color--circular)',
				},
			];
			const base = {
				settings: {
					color: { palette: { theme } },
					custom: { colors: { brand: '#ffffff', link: '#123456' } },
				},
			};
			const user = {
				settings: { custom: { colors: { brand: '#123456' } } },
			};
			const onChange = vi.fn();
			await render(
				<GlobalStylesContext.Provider
					value={ {
						base,
						user,
						merged: mergeGlobalStyles( base, user ),
						onChange,
					} }
				>
					<ColorPalettePanel />
				</GlobalStylesContext.Provider>
			);

			if ( view === 'details' ) {
				await userEvent.click(
					screen.getByRole( 'button', { name: 'Color options' } )
				);
				await userEvent.click(
					await screen.findByRole( 'menuitem', {
						name: 'Show details',
					} )
				);
			}

			await userEvent.click(
				screen.getByRole( 'button', {
					name: view === 'details' ? 'Edit: Primary' : 'Primary',
				} )
			);
			const input = await screen.findByRole( 'textbox', {
				name: 'Hex color',
			} );
			expect( input ).toHaveValue( '123456' );
			expect( onChange ).not.toHaveBeenCalled();

			await userEvent.fill( input, '654321' );
			await waitFor( () => expect( onChange ).toHaveBeenCalled() );
			const [ config ] = onChange.mock.calls[ 0 ];
			expect( config.settings.color.palette.theme ).toEqual( [
				{ ...theme[ 0 ], color: '#654321' },
				...theme.slice( 1 ),
			] );
		}
	);
} );
