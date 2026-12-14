import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
	createReduxStore,
	createRegistry,
	RegistryProvider,
} from '@wordpress/data';
import type { StyleVariation } from '@wordpress/global-styles-engine';
import { ColorVariations } from '../color-variations';

globalThis.wpVitest.mockMatchMedia();
globalThis.wpVitest.mockResizeObserver();

const value = { settings: {}, styles: {} };

const baseValue = {
	settings: {
		color: {
			palette: {
				theme: [ { slug: 'base', color: '#ffffff', name: 'Base' } ],
			},
		},
	},
	styles: {},
};

const warm: StyleVariation = {
	title: 'Warm',
	settings: {
		color: {
			palette: {
				theme: [ { slug: 'base', color: '#fbf7f0', name: 'Base' } ],
			},
		},
	},
};

const themeVariations = [ warm ];

/**
 * Renders the color picker, with the active theme offering one variation.
 *
 * @param onChange Called with the chosen styles.
 */
function setUpDisabledPicker( onChange = vi.fn() ) {
	const registry = createRegistry();
	registry.register(
		createReduxStore( 'core', {
			reducer: ( state = null ) => state,
			selectors: {
				__experimentalGetCurrentThemeGlobalStylesVariations: () =>
					themeVariations,
			},
		} )
	);

	render(
		<RegistryProvider value={ registry }>
			<ColorVariations
				value={ value }
				baseValue={ baseValue }
				onChange={ onChange }
				disabled
			/>
		</RegistryProvider>
	);
}

describe( 'ColorVariations', () => {
	it( 'marks every card as disabled and takes it out of the Tab order when disabled', () => {
		setUpDisabledPicker();

		const cards = screen.getAllByRole( 'button' );

		expect( cards ).toHaveLength( 2 );
		for ( const card of cards ) {
			expect( card ).toHaveAttribute( 'aria-disabled', 'true' );
			expect( card ).toHaveAttribute( 'tabindex', '-1' );
		}
	} );

	it( 'ignores clicks and Enter when disabled', () => {
		const onChange = vi.fn();
		setUpDisabledPicker( onChange );

		const card = screen.getByRole( 'button', { name: 'Warm' } );
		fireEvent.click( card );
		fireEvent.keyDown( card, { key: 'Enter', keyCode: 13 } );

		expect( onChange ).not.toHaveBeenCalled();
	} );

	it( 'still shows which card is selected when disabled', () => {
		setUpDisabledPicker();

		expect(
			screen.getByRole( 'button', { name: 'Default' } )
		).toHaveAttribute( 'aria-current', 'true' );
	} );
} );
