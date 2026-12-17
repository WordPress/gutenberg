import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { createRegistry, RegistryProvider, useSelect } from '@wordpress/data';
import { useRef, useState } from '@wordpress/element';
import { store as keyboardShortcutsStore } from '@wordpress/keyboard-shortcuts';
import { store as preferencesStore } from '@wordpress/preferences';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import ModeSwitcher from '../../mode-switcher';
import { store as editorStore } from '../../../store';
import MenuFocusSync from '../menu-focus-sync';

type HarnessProps = {
	withSync?: boolean;
};

/**
 * A menu whose items can be added or removed from outside while it is open,
 * like the "Notes" item or the items plugins add.
 *
 * @param props          Component props.
 * @param props.withSync Whether the menu mounts `MenuFocusSync`.
 */
function Harness( { withSync = true }: HarnessProps ) {
	const popupRef = useRef< HTMLDivElement >( null );
	const [ hasAbove, setHasAbove ] = useState( true );
	const [ hasBelow, setHasBelow ] = useState( true );
	const [ hasExtra, setHasExtra ] = useState( false );

	return (
		<>
			<button onClick={ () => setHasAbove( ( value ) => ! value ) }>
				Toggle above
			</button>
			<button onClick={ () => setHasBelow( ( value ) => ! value ) }>
				Toggle below
			</button>
			<button onClick={ () => setHasExtra( ( value ) => ! value ) }>
				Toggle extra
			</button>
			<Menu.Root>
				<Menu.Trigger>Options</Menu.Trigger>
				<Menu.Popup ref={ popupRef }>
					{ withSync && <MenuFocusSync popupRef={ popupRef } /> }
					<Menu.Item>
						<Menu.ItemLabel>First</Menu.ItemLabel>
					</Menu.Item>
					{ hasAbove && (
						<Menu.Item>
							<Menu.ItemLabel>Above</Menu.ItemLabel>
						</Menu.Item>
					) }
					{ hasExtra && (
						<Menu.Item>
							<Menu.ItemLabel>Extra</Menu.ItemLabel>
						</Menu.Item>
					) }
					<Menu.Item>
						<Menu.ItemLabel>Chosen</Menu.ItemLabel>
					</Menu.Item>
					{ hasBelow && (
						<Menu.Item>
							<Menu.ItemLabel>Below</Menu.ItemLabel>
						</Menu.Item>
					) }
					<Menu.Item>
						<Menu.ItemLabel>Last</Menu.ItemLabel>
					</Menu.Item>
				</Menu.Popup>
			</Menu.Root>
		</>
	);
}

function getItem( name: string ) {
	return screen.getByRole( 'menuitem', { name } );
}

// The menu makes the rest of the page inert while it is open, so the buttons
// are reached with a plain event, which keeps focus where it is.
async function toggle( name: string ) {
	fireEvent.click(
		screen.getByRole( 'button', { name: `Toggle ${ name }`, hidden: true } )
	);
	// Let the menu settle: it updates its items after the render.
	await waitFor( () => expect( screen.getByRole( 'menu' ) ).toBeVisible() );
}

async function openMenu( user: UserEvent ) {
	await user.click( screen.getByRole( 'button', { name: 'Options' } ) );
	await screen.findByRole( 'menu' );
}

/**
 * Opens the menu and moves focus to the "Chosen" item with the arrow keys.
 *
 * @param user The user to act as.
 */
async function focusChosen( user: UserEvent ) {
	await openMenu( user );
	await user.keyboard( '{ArrowDown}' );
	expect( getItem( 'First' ) ).toHaveFocus();
	await user.keyboard( '{ArrowDown}{ArrowDown}' );
	expect( getItem( 'Chosen' ) ).toHaveFocus();
}

describe( 'MenuFocusSync', () => {
	describe( 'when items change above the focused item', () => {
		it( 'keeps focus on the focused item when an item is removed', async () => {
			const user = userEvent.setup();
			render( <Harness /> );
			await focusChosen( user );

			await toggle( 'above' );

			expect( getItem( 'Chosen' ) ).toHaveFocus();
		} );

		it( 'moves to the previous item with the up arrow after a removal', async () => {
			const user = userEvent.setup();
			render( <Harness /> );
			await focusChosen( user );

			await toggle( 'above' );
			await user.keyboard( '{ArrowUp}' );

			expect( getItem( 'First' ) ).toHaveFocus();
		} );

		it( 'moves to the next item with the down arrow after a removal', async () => {
			const user = userEvent.setup();
			render( <Harness /> );
			await focusChosen( user );

			await toggle( 'above' );
			await user.keyboard( '{ArrowDown}' );

			expect( getItem( 'Below' ) ).toHaveFocus();
		} );

		it( 'navigates from the focused item after an item is added', async () => {
			const user = userEvent.setup();
			render( <Harness /> );
			await focusChosen( user );

			await toggle( 'extra' );
			expect( getItem( 'Chosen' ) ).toHaveFocus();

			await user.keyboard( '{ArrowUp}' );
			expect( getItem( 'Extra' ) ).toHaveFocus();
		} );

		it( 'navigates from the focused item after several changes', async () => {
			const user = userEvent.setup();
			render( <Harness /> );
			await focusChosen( user );

			await toggle( 'above' );
			await toggle( 'extra' );
			await toggle( 'extra' );
			await toggle( 'above' );
			await user.keyboard( '{ArrowUp}' );

			expect( getItem( 'Above' ) ).toHaveFocus();
		} );

		it( 'starts from a stale position without it', async () => {
			const user = userEvent.setup();
			render( <Harness withSync={ false } /> );
			await focusChosen( user );

			await toggle( 'above' );
			await user.keyboard( '{ArrowUp}' );

			expect( getItem( 'First' ) ).not.toHaveFocus();
		} );
	} );

	describe( 'when items change below the focused item', () => {
		it( 'keeps focus and navigation unchanged', async () => {
			const user = userEvent.setup();
			render( <Harness /> );
			await focusChosen( user );

			await toggle( 'below' );
			expect( getItem( 'Chosen' ) ).toHaveFocus();

			await user.keyboard( '{ArrowDown}' );
			expect( getItem( 'Last' ) ).toHaveFocus();

			await user.keyboard( '{ArrowUp}{ArrowUp}' );
			expect( getItem( 'Above' ) ).toHaveFocus();
		} );
	} );

	describe( 'when focus is not on an item', () => {
		it( 'does not move focus to an item', async () => {
			const user = userEvent.setup();
			render( <Harness /> );
			await openMenu( user );
			// Focus moves from the trigger to the menu itself.
			await waitFor( () =>
				expect( screen.getByRole( 'menu' ) ).toHaveFocus()
			);

			await toggle( 'above' );
			await toggle( 'extra' );

			expect( screen.getByRole( 'menu' ) ).toHaveFocus();
		} );
	} );

	describe( 'lifecycle', () => {
		it( 'observes the menu only while it is open', async () => {
			const user = userEvent.setup();
			const disconnect = vi.spyOn(
				window.MutationObserver.prototype,
				'disconnect'
			);
			render( <Harness /> );
			await openMenu( user );
			disconnect.mockClear();

			await user.keyboard( '{Escape}' );

			await vi.waitFor( () =>
				expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument()
			);
			expect( disconnect ).toHaveBeenCalled();
			disconnect.mockRestore();
		} );

		it( 'keeps working when the menu is opened again', async () => {
			const user = userEvent.setup();
			render( <Harness /> );
			await openMenu( user );
			await user.keyboard( '{Escape}' );
			await vi.waitFor( () =>
				expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument()
			);

			await focusChosen( user );
			await toggle( 'above' );
			await user.keyboard( '{ArrowUp}' );

			expect( getItem( 'First' ) ).toHaveFocus();
		} );
	} );
} );

/**
 * Renders the editor's mode switcher next to an item that, like "Notes", is
 * only there in the visual editor.
 */
function ModeMenu() {
	const popupRef = useRef< HTMLDivElement >( null );
	const mode = useSelect(
		( select ) => select( editorStore ).getEditorMode(),
		[]
	);

	return (
		<Menu.Root>
			<Menu.Trigger>Options</Menu.Trigger>
			<Menu.Popup ref={ popupRef }>
				<MenuFocusSync popupRef={ popupRef } />
				<Menu.Item>
					<Menu.ItemLabel>Appearance</Menu.ItemLabel>
				</Menu.Item>
				{ mode !== 'text' && (
					<Menu.Item>
						<Menu.ItemLabel>Notes</Menu.ItemLabel>
					</Menu.Item>
				) }
				<ModeSwitcher />
				<Menu.Item>
					<Menu.ItemLabel>Keyboard shortcuts</Menu.ItemLabel>
				</Menu.Item>
			</Menu.Popup>
		</Menu.Root>
	);
}

describe( 'Options menu mode switching', () => {
	function renderModeMenu() {
		const registry = createRegistry();
		[
			preferencesStore,
			blockEditorStore,
			keyboardShortcutsStore,
			editorStore,
		].forEach( ( store ) => registry.register( store ) );

		render(
			<RegistryProvider value={ registry }>
				<ModeMenu />
			</RegistryProvider>
		);
		return registry;
	}

	function getRadio( name: string ) {
		return screen.getByRole( 'menuitemradio', { name } );
	}

	it( 'keeps focus on "Code editor" and "Visual editor" once selected', async () => {
		const user = userEvent.setup();
		renderModeMenu();
		await openMenu( user );

		// Appearance, Notes, Visual editor, Code editor.
		await user.keyboard( '{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}' );
		expect( getRadio( 'Code editor' ) ).toHaveFocus();
		await user.keyboard( '{Enter}' );

		await vi.waitFor( () =>
			expect(
				screen.queryByRole( 'menuitem', { name: 'Notes' } )
			).not.toBeInTheDocument()
		);
		expect( getRadio( 'Code editor' ) ).toHaveFocus();

		// Without Notes, "Visual editor" is a single arrow key away.
		await user.keyboard( '{ArrowUp}' );
		expect( getRadio( 'Visual editor' ) ).toHaveFocus();
		await user.keyboard( '{Enter}' );

		await screen.findByRole( 'menuitem', { name: 'Notes' } );
		expect( getRadio( 'Visual editor' ) ).toHaveFocus();
	} );

	it( 'continues from the selected item with the arrow keys', async () => {
		const user = userEvent.setup();
		renderModeMenu();
		await openMenu( user );
		await user.keyboard( '{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}' );
		await user.keyboard( '{Enter}' );
		await vi.waitFor( () =>
			expect(
				screen.queryByRole( 'menuitem', { name: 'Notes' } )
			).not.toBeInTheDocument()
		);

		await user.keyboard( '{ArrowDown}' );

		expect(
			screen.getByRole( 'menuitem', { name: 'Keyboard shortcuts' } )
		).toHaveFocus();
	} );
} );
