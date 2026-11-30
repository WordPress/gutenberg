import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { dispatch } from '@wordpress/data';
import { plus } from '@wordpress/icons';
import { store as commandsStore } from '../../store';
import { CommandMenu } from '../command-menu';
import { unlock } from '../../lock-unlock';
import type { CommandConfig } from '../../store/types';

const NAME = 'test/command';

async function openWithIcon(
	icon: unknown,
	category?: CommandConfig[ 'category' ]
) {
	dispatch( commandsStore ).registerCommand( {
		name: NAME,
		label: 'Test command',
		icon,
		category,
		callback: () => {},
	} as CommandConfig );
	dispatch( commandsStore ).open();
	await render( <CommandMenu /> );
	await userEvent.fill( page.getByRole( 'combobox' ), 'Test' );

	// The icon is decorative, so there is no role to query it by.
	const item = page
		.getByRole( 'option', { name: /^Test command/ } )
		.element()
		.querySelector( '.commands-command-menu__item' );
	return {
		hasIconClass: !! item?.classList.contains( 'has-icon' ),
		icon: item?.querySelector( 'svg, .dashicon' ),
	};
}

describe( 'CommandMenu', () => {
	afterEach( () => {
		dispatch( commandsStore ).unregisterCommand( NAME );
		dispatch( commandsStore ).close();
	} );

	it( 'renders an element icon', async () => {
		const { hasIconClass, icon } = await openWithIcon( plus );

		expect( hasIconClass ).toBe( true );
		expect( icon?.tagName ).toBe( 'svg' );
	} );

	it( 'renders a dashicon name at the same size as an element icon', async () => {
		const { hasIconClass, icon } = await openWithIcon( 'admin-site' );

		expect( hasIconClass ).toBe( true );
		expect( icon?.classList.contains( 'dashicons-admin-site' ) ).toBe(
			true
		);
		expect( icon?.getBoundingClientRect().width ).toBe( 24 );
	} );

	it.each( [ false, '' ] )(
		'falls back to the category icon for %j',
		async ( value ) => {
			const { hasIconClass, icon } = await openWithIcon( value, 'view' );

			expect( hasIconClass ).toBe( true );
			expect( icon?.tagName ).toBe( 'svg' );
		}
	);

	it( 'renders no icon for an invalid value without a category icon', async () => {
		const { hasIconClass, icon } = await openWithIcon( false );

		expect( hasIconClass ).toBe( false );
		expect( icon ).toBeFalsy();
	} );

	describe( 'selection', () => {
		afterEach( () => {
			unlock( dispatch( commandsStore ) ).setContext( '' );
		} );

		// A contextual command shows as a suggestion while the search is
		// empty, like "Reset template" in the site editor.
		async function openWithSuggestion() {
			const callback = vi.fn();
			unlock( dispatch( commandsStore ) ).setContext( 'test-context' );
			dispatch( commandsStore ).registerCommand( {
				name: NAME,
				label: 'Reset test',
				context: 'test-context',
				callback,
			} );
			dispatch( commandsStore ).open();
			await render( <CommandMenu /> );
			return callback;
		}

		function expectNothingSelected() {
			expect(
				document.querySelectorAll( '[aria-selected="true"]' )
			).toHaveLength( 0 );
		}

		it( 'does not select a suggestion when opened', async () => {
			const callback = await openWithSuggestion();
			await expect
				.element( page.getByRole( 'option', { name: /^Reset test/ } ) )
				.toBeVisible();

			expectNothingSelected();
			await userEvent.keyboard( '{Enter}' );
			expect( callback ).not.toHaveBeenCalled();
		} );

		it( 'does not select a suggestion after the search is cleared', async () => {
			const callback = await openWithSuggestion();
			const input = page.getByRole( 'combobox' );
			await userEvent.fill( input, 'Reset' );
			await expect.element( page.getByText( 'Results' ) ).toBeVisible();
			await userEvent.clear( input );
			await expect
				.element( page.getByText( 'Suggestions' ) )
				.toBeVisible();

			expectNothingSelected();
			await expect.element( input ).toHaveFocus();
			await userEvent.keyboard( '{Enter}' );
			expect( callback ).not.toHaveBeenCalled();
		} );
	} );
} );
