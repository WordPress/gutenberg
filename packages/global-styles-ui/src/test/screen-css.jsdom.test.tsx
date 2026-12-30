import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { GlobalStylesConfig } from '@wordpress/global-styles-engine';
import { GlobalStylesContext } from '../context';
import ScreenCSS from '../screen-css';

globalThis.wpVitest.mockMatchMedia();

function renderScreenCSS( user: GlobalStylesConfig ) {
	const onChange = vi.fn();
	const base = { styles: { css: 'body { margin: 0; }' }, settings: {} };
	render(
		<GlobalStylesContext.Provider
			value={ {
				user,
				base,
				merged: {
					...base,
					styles: { ...base.styles, ...user.styles },
				},
				onChange,
			} }
		>
			<ScreenCSS />
		</GlobalStylesContext.Provider>
	);
	return { onChange };
}

async function openMenu() {
	fireEvent.click( screen.getByRole( 'button', { name: 'CSS options' } ) );
	return screen.findByRole( 'menuitem', { name: 'Reset' } );
}

describe( 'ScreenCSS Reset', () => {
	it( 'is disabled when the user has not saved any CSS', async () => {
		renderScreenCSS( { styles: {}, settings: {} } );

		const reset = await openMenu();

		expect( reset ).toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( 'is enabled when the user CSS is an empty string', async () => {
		renderScreenCSS( { styles: { css: '' }, settings: {} } );

		const reset = await openMenu();

		expect( reset ).not.toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( 'is enabled when the user CSS matches the theme CSS', async () => {
		renderScreenCSS( {
			styles: { css: 'body { margin: 0; }' },
			settings: {},
		} );

		const reset = await openMenu();

		expect( reset ).not.toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( 'removes only the user CSS', async () => {
		const { onChange } = renderScreenCSS( {
			styles: { css: 'p { color: red; }', color: { text: 'blue' } },
			settings: {},
		} );

		fireEvent.click( await openMenu() );

		expect( onChange ).toHaveBeenCalledTimes( 1 );
		const [ newConfig ] = onChange.mock.calls[ 0 ];
		expect( newConfig.styles ).not.toHaveProperty( 'css' );
		expect( newConfig.styles.color ).toEqual( { text: 'blue' } );
	} );
} );
