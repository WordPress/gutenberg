import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { dispatch } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { plus } from '@wordpress/icons';
import { store as commandsStore } from '../../store';
import { CommandMenu } from '../command-menu';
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
} );

describe( 'CommandMenu loaders', () => {
	const LOADER = 'test/loader';

	afterEach( () => {
		dispatch( commandsStore ).unregisterCommandLoader( LOADER );
		dispatch( commandsStore ).close();
	} );

	it( 'remounts a loader when it is registered again with a different hook', async () => {
		// The two hooks call a different number of hooks, so swapping them in
		// the same component would break the rules of hooks.
		const useFirstLoader = () => ( {
			isLoading: false,
			commands: [
				{
					name: 'test/first',
					label: 'Loaded by first hook',
					callback: () => {},
				},
			],
		} );
		const useSecondLoader = () => {
			const [ label ] = useState( 'Loaded by second hook' );
			const [ name ] = useState( 'test/second' );
			return {
				isLoading: false,
				commands: [ { name, label, callback: () => {} } ],
			};
		};

		dispatch( commandsStore ).registerCommandLoader( {
			name: LOADER,
			hook: useFirstLoader,
		} );
		dispatch( commandsStore ).open();
		await render( <CommandMenu /> );
		await userEvent.fill( page.getByRole( 'combobox' ), 'Loaded' );
		await expect
			.element( page.getByRole( 'option', { name: /first hook/ } ) )
			.toBeInTheDocument();

		dispatch( commandsStore ).registerCommandLoader( {
			name: LOADER,
			hook: useSecondLoader,
		} );

		await expect
			.element( page.getByRole( 'option', { name: /second hook/ } ) )
			.toBeInTheDocument();
		expect(
			page.getByRole( 'option', { name: /first hook/ } ).query()
		).toBeNull();
	} );
} );
