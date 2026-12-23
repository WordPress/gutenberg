import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MenuItem } from '@wordpress/components';
import { createRef } from '@wordpress/element';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import { BlockSettingsMenuItem } from '../menu-item';
import { toMenuParts } from '../menu-parts';

function renderMenu( children: ReactNode ) {
	return render(
		<Menu.Root>
			<Menu.Trigger>Options</Menu.Trigger>
			<Menu.Popup>{ children }</Menu.Popup>
		</Menu.Root>
	);
}

async function openMenu( user: UserEvent ) {
	await user.click( screen.getByRole( 'button', { name: 'Options' } ) );
	await screen.findByRole( 'menu' );
}

describe( 'BlockSettingsMenuItem', () => {
	describe( 'checkable roles', () => {
		it( 'keeps a checked checkbox a checkbox', async () => {
			const user = userEvent.setup();
			renderMenu(
				<BlockSettingsMenuItem role="menuitemcheckbox" aria-checked>
					Sidebar
				</BlockSettingsMenuItem>
			);
			await openMenu( user );

			expect(
				screen.getByRole( 'menuitemcheckbox', { name: 'Sidebar' } )
			).toBeChecked();
		} );

		it( 'keeps an unchecked checkbox a checkbox', async () => {
			const user = userEvent.setup();
			renderMenu(
				<BlockSettingsMenuItem
					role="menuitemcheckbox"
					aria-checked={ false }
				>
					Sidebar
				</BlockSettingsMenuItem>
			);
			await openMenu( user );

			expect(
				screen.getByRole( 'menuitemcheckbox', { name: 'Sidebar' } )
			).not.toBeChecked();
		} );

		it( 'keeps a checked radio a radio', async () => {
			const user = userEvent.setup();
			renderMenu(
				<BlockSettingsMenuItem role="menuitemradio" aria-checked>
					Visual editor
				</BlockSettingsMenuItem>
			);
			await openMenu( user );

			expect(
				screen.getByRole( 'menuitemradio', { name: 'Visual editor' } )
			).toBeChecked();
		} );

		it( 'keeps an unchecked radio a radio', async () => {
			const user = userEvent.setup();
			renderMenu(
				<BlockSettingsMenuItem
					role="menuitemradio"
					aria-checked={ false }
				>
					Visual editor
				</BlockSettingsMenuItem>
			);
			await openMenu( user );

			expect(
				screen.getByRole( 'menuitemradio', { name: 'Visual editor' } )
			).not.toBeChecked();
		} );

		it( 'takes the checked state from isSelected', async () => {
			const user = userEvent.setup();
			renderMenu(
				<BlockSettingsMenuItem role="menuitemcheckbox" isSelected>
					Sidebar
				</BlockSettingsMenuItem>
			);
			await openMenu( user );

			expect(
				screen.getByRole( 'menuitemcheckbox', { name: 'Sidebar' } )
			).toBeChecked();
		} );

		it( 'takes the checked state of a radio from isSelected', async () => {
			const user = userEvent.setup();
			renderMenu(
				<BlockSettingsMenuItem role="menuitemradio" isSelected>
					Visual editor
				</BlockSettingsMenuItem>
			);
			await openMenu( user );

			expect(
				screen.getByRole( 'menuitemradio', { name: 'Visual editor' } )
			).toBeChecked();
		} );

		it( 'keeps a checkbox of a mixed state a checkbox', async () => {
			const user = userEvent.setup();
			renderMenu(
				<BlockSettingsMenuItem
					role="menuitemcheckbox"
					aria-checked="mixed"
				>
					Sidebar
				</BlockSettingsMenuItem>
			);
			await openMenu( user );

			const item = screen.getByRole( 'menuitemcheckbox', {
				name: 'Sidebar',
			} );

			// `toBePartiallyChecked` only knows the `checkbox` role.
			// eslint-disable-next-line jest-dom/prefer-checked
			expect( item ).toHaveAttribute( 'aria-checked', 'mixed' );
		} );

		it( 'runs the click handler of a checkbox with the event', async () => {
			const user = userEvent.setup();
			const onClick = vi.fn();
			renderMenu(
				<BlockSettingsMenuItem
					role="menuitemcheckbox"
					aria-checked={ false }
					onClick={ onClick }
				>
					Sidebar
				</BlockSettingsMenuItem>
			);
			await openMenu( user );
			await user.click( screen.getByRole( 'menuitemcheckbox' ) );

			expect( onClick ).toHaveBeenCalledTimes( 1 );
			expect( onClick ).toHaveBeenCalledWith(
				expect.objectContaining( { type: 'click' } )
			);
		} );
	} );

	describe( 'links', () => {
		it( 'renders an item of an empty address as a link', async () => {
			const user = userEvent.setup();
			renderMenu(
				<BlockSettingsMenuItem href="">Help</BlockSettingsMenuItem>
			);
			await openMenu( user );

			expect(
				screen.getByRole( 'menuitem', { name: 'Help' } )
			).toHaveAttribute( 'href', '' );
		} );

		it( 'opens a link of a blank target in a new tab', async () => {
			const user = userEvent.setup();
			renderMenu(
				<BlockSettingsMenuItem href="/help" target="_blank">
					Help
				</BlockSettingsMenuItem>
			);
			await openMenu( user );

			expect( screen.getByRole( 'menuitem' ) ).toHaveAttribute(
				'target',
				'_blank'
			);
		} );

		it( 'renders a disabled link as an inert item', async () => {
			const user = userEvent.setup();
			renderMenu(
				<BlockSettingsMenuItem href="/help" disabled>
					Help
				</BlockSettingsMenuItem>
			);
			await openMenu( user );

			const item = screen.getByRole( 'menuitem', { name: 'Help' } );

			expect( item ).not.toHaveAttribute( 'href' );
			expect( item ).toHaveAttribute( 'aria-disabled', 'true' );
		} );
	} );

	describe( 'shortcuts', () => {
		it( 'displays a shortcut given as a string', async () => {
			const user = userEvent.setup();
			renderMenu(
				<BlockSettingsMenuItem shortcut="Ctrl+S">
					Save
				</BlockSettingsMenuItem>
			);
			await openMenu( user );

			expect( screen.getByText( 'Ctrl+S' ) ).toBeVisible();
		} );

		it( 'displays a shortcut given as a legacy object', async () => {
			const user = userEvent.setup();
			renderMenu(
				<BlockSettingsMenuItem
					shortcut={ { display: 'Ctrl+S', ariaLabel: 'Control S' } }
				>
					Save
				</BlockSettingsMenuItem>
			);
			await openMenu( user );

			expect( screen.getByText( 'Ctrl+S' ) ).toBeVisible();
			expect(
				screen.getByRole( 'menuitem', { name: 'Save' } )
			).toHaveAccessibleDescription( 'Keyboard shortcut: Control S' );
		} );
	} );

	it( 'describes an item with its info', async () => {
		const user = userEvent.setup();
		renderMenu(
			<BlockSettingsMenuItem info="Opens a dialog">
				Rename
			</BlockSettingsMenuItem>
		);
		await openMenu( user );

		expect(
			screen.getByRole( 'menuitem', { name: 'Rename' } )
		).toHaveAccessibleDescription( 'Opens a dialog' );
	} );
} );

describe( 'toMenuParts', () => {
	it( 'keeps the ref of a legacy item', async () => {
		const user = userEvent.setup();
		const ref = createRef< HTMLButtonElement >();
		renderMenu( toMenuParts( <MenuItem ref={ ref }>Copy</MenuItem> ) );
		await openMenu( user );

		expect( ref.current ).toBe(
			screen.getByRole( 'menuitem', { name: 'Copy' } )
		);
	} );

	it( 'keeps the ref of a legacy item of React 18', async () => {
		const user = userEvent.setup();
		const ref = createRef< HTMLButtonElement >();
		// React 18 keeps the ref on the element and not in its props.
		const item = { ...( <MenuItem>Copy</MenuItem> ), ref };
		renderMenu( toMenuParts( item ) );
		await openMenu( user );

		expect( ref.current ).toBe(
			screen.getByRole( 'menuitem', { name: 'Copy' } )
		);
	} );
} );
