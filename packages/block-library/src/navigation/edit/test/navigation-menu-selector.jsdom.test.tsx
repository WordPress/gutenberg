import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEntityRecords } from '@wordpress/core-data';
import NavigationMenuSelector from '../navigation-menu-selector';
import useNavigationMenu from '../../use-navigation-menu';
import useNavigationMenuActions from '../use-navigation-menu-actions';

vi.mock( import( '../../use-navigation-menu' ), () => {
	// This allows us to tweak the returned value on each test.
	const mock = vi.fn();
	return { default: mock };
} );

vi.mock( import( '../use-navigation-menu-actions' ), () => ( {
	default: vi.fn(),
} ) );

vi.mock( import( '@wordpress/core-data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useEntityRecords: vi.fn(),
} ) );

const navigationMenu1 = {
	id: 1,
	title: {
		rendered: 'Menu 1',
	},
	status: 'publish',
};
const navigationMenu2 = {
	id: 2,
	title: {
		rendered: 'Menu 2',
	},
	status: 'publish',
};
const navigationMenu3 = {
	id: 3,
	title: {
		rendered: 'Menu 3',
	},
	status: 'publish',
};

const navigationMenusFixture = [
	navigationMenu1,
	navigationMenu2,
	navigationMenu3,
];

// The label that the Navigation block passes to the selector.
const actionLabel = "Switch to '%s'";

const classicMenusFixture = [
	{
		id: 1,
		name: 'Classic Menu 1',
	},
	{
		id: 2,
		name: 'Classic Menu 2',
	},
	{
		id: 3,
		name: 'Classic Menu 3',
	},
];

/**
 * Mocks the value returned by `useNavigationMenu`.
 *
 * @param value Value returned by `useNavigationMenu`.
 */
function mockNavigationMenu( value: Record< string, unknown > ) {
	vi.mocked( useNavigationMenu ).mockReturnValue( value as never );
}

/**
 * Mocks the value returned by `useNavigationMenuActions`.
 *
 * @param value Value returned by `useNavigationMenuActions`.
 * @return The mocked value.
 */
function mockNavigationMenuActions( value: Record< string, unknown > = {} ) {
	const actions = {
		canRename: false,
		canDelete: false,
		renameMenu: vi.fn().mockResolvedValue( true ),
		duplicateMenu: vi.fn().mockResolvedValue( undefined ),
		deleteMenu: vi.fn().mockResolvedValue( true ),
		...value,
	};
	vi.mocked( useNavigationMenuActions ).mockReturnValue( actions as never );
	return actions;
}

function mockUseEntityRecords(
	value: Partial< ReturnType< typeof useEntityRecords > >
) {
	vi.mocked( useEntityRecords ).mockReturnValue(
		value as ReturnType< typeof useEntityRecords >
	);
}

describe( 'NavigationMenuSelector', () => {
	beforeEach( () => {
		mockNavigationMenu( {
			navigationMenus: [],
			hasResolvedNavigationMenus: true,
			canUserCreateNavigationMenus: true,
			canSwitchNavigationMenu: true,
		} );
		mockUseEntityRecords( {
			records: [],
		} );
		mockNavigationMenuActions();
	} );

	describe( 'Toggle', () => {
		it( 'should show dropdown toggle with loading message when menus have not resolved', async () => {
			mockNavigationMenu( {
				navigationMenus: [],
				isResolvingNavigationMenus: true,
				hasResolvedNavigationMenus: false,
				canSwitchNavigationMenu: true,
			} );

			render( <NavigationMenuSelector /> );

			expect(
				screen.getByRole( 'button', {
					name: /Loading/,
				} )
			).toBeInTheDocument();
		} );

		it( 'should show correct dropdown toggle prompt to choose a menu when Navigation Menus have resolved', async () => {
			mockNavigationMenu( {
				navigationMenus: [],
				hasResolvedNavigationMenus: true,
				canUserCreateNavigationMenus: true,
				canSwitchNavigationMenu: true,
			} );

			render( <NavigationMenuSelector /> );

			expect(
				screen.getByRole( 'button', {
					name: 'Choose or create a Navigation Menu',
				} )
			).toBeInTheDocument();
		} );

		it( 'should show the title of the current menu without decoding it again', async () => {
			mockNavigationMenu( {
				navigationMenu: {
					id: navigationMenu1.id,
					title: 'Fish &amp; Chips',
					status: 'publish',
				},
				navigationMenus: navigationMenusFixture,
				hasResolvedNavigationMenus: true,
				canSwitchNavigationMenu: true,
			} );

			render(
				<NavigationMenuSelector currentMenuId={ navigationMenu1.id } />
			);

			expect(
				screen.getByRole( 'button', { name: 'Fish &amp; Chips' } )
			).toBeInTheDocument();
		} );
	} );

	describe( 'Dropdown', () => {
		it( 'should show in loading state with no options when menus have not resolved and user cannot create menus', async () => {
			const user = userEvent.setup();

			mockNavigationMenu( {
				navigationMenus: [],
				isResolvingNavigationMenus: true,
				hasResolvedNavigationMenus: false,
				canUserCreateNavigationMenus: false,
				canSwitchNavigationMenu: true,
			} );

			render( <NavigationMenuSelector /> );

			const toggleButton = screen.getByRole( 'button' );
			await user.click( toggleButton );

			expect(
				screen.getByRole( 'menu', {
					name: /Loading/,
				} )
			).toBeInTheDocument();

			// Check that all the option groups are *not* present.
			const menusGroup = screen.queryByRole( 'group', { name: 'Menus' } );
			expect( menusGroup ).not.toBeInTheDocument();

			const classicMenusGroup = screen.queryByRole( 'group', {
				name: 'Import Classic Menus',
			} );
			expect( classicMenusGroup ).not.toBeInTheDocument();

			const toolsGroup = screen.queryByRole( 'group', {
				name: 'Tools',
			} );
			expect( toolsGroup ).not.toBeInTheDocument();
		} );

		describe( 'Creating new menus', () => {
			it( 'should show option to create a menu when no menus exist but user can create menus', async () => {
				const user = userEvent.setup();

				mockNavigationMenu( {
					navigationMenus: [],
					hasResolvedNavigationMenus: true,
					canUserCreateNavigationMenus: true,
					canSwitchNavigationMenu: true,
				} );

				render( <NavigationMenuSelector /> );

				const toggleButton = screen.getByRole( 'button', {
					name: 'Choose or create a Navigation Menu',
				} );

				await user.click( toggleButton );

				const menuPopover = screen.getByRole( 'menu' );

				expect( menuPopover ).toHaveAttribute(
					'aria-label',
					expect.stringContaining(
						'Choose or create a Navigation Menu'
					)
				);

				// Check that all the option groups are *not* present.
				const menusGroup = screen.queryByRole( 'group', {
					name: 'Menus',
				} );
				expect( menusGroup ).not.toBeInTheDocument();

				const classicMenusGroup = screen.queryByRole( 'group', {
					name: 'Import Classic Menus',
				} );
				expect( classicMenusGroup ).not.toBeInTheDocument();

				// Check the Tools Group and Create Menu Button are present.
				const toolsGroup = screen.queryByRole( 'group', {
					name: 'Tools',
				} );
				expect( toolsGroup ).toBeInTheDocument();

				const createMenuButton = screen.getByRole( 'menuitem', {
					name: 'Create new Menu',
				} );

				expect( createMenuButton ).toBeInTheDocument();
			} );

			it( 'should not show option to create a menu when user does not have permission to create menus', async () => {
				const user = userEvent.setup();

				mockNavigationMenu( {
					navigationMenus: [],
					hasResolvedNavigationMenus: true,
					canUserCreateNavigationMenus: false,
					canSwitchNavigationMenu: true,
				} );

				render( <NavigationMenuSelector /> );

				const toggleButton = screen.getByRole( 'button' );
				await user.click( toggleButton );

				// Check the Tools Group and Create Menu Button are not present.
				const toolsGroup = screen.queryByRole( 'group', {
					name: 'Tools',
				} );
				expect( toolsGroup ).not.toBeInTheDocument();
				expect(
					screen.queryByRole( 'menuitem', {
						name: 'Create new Menu',
					} )
				).not.toBeInTheDocument();
			} );

			it( 'should call handler callback and close popover when create menu button is clicked', async () => {
				const user = userEvent.setup();
				const handler = vi.fn();

				mockNavigationMenu( {
					navigationMenus: [],
					hasResolvedNavigationMenus: true,
					canUserCreateNavigationMenus: true,
					canSwitchNavigationMenu: true,
				} );

				render( <NavigationMenuSelector onCreateNew={ handler } /> );

				const toggleButton = screen.getByRole( 'button' );
				await user.click( toggleButton );

				const createMenuButton = screen.getByRole( 'menuitem', {
					name: 'Create new Menu',
				} );

				await user.click( createMenuButton );

				expect( handler ).toHaveBeenCalled();

				expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument();
			} );

			it( 'should handle disabled state of the create menu button during the creation process', async () => {
				const user = userEvent.setup();
				const handler = vi.fn();

				// at the start we have the menus and we're not waiting on network
				mockNavigationMenu( {
					navigationMenus: [],
					hasResolvedNavigationMenus: true,
					canUserCreateNavigationMenus: true,
					canSwitchNavigationMenu: true,
				} );

				const { rerender } = render(
					<NavigationMenuSelector onCreateNew={ handler } />
				);

				const toggleButton = screen.getByRole( 'button' );

				await user.click( toggleButton );

				await user.click(
					screen.getByRole( 'menuitem', {
						name: 'Create new Menu',
					} )
				);

				// creating a menu is a network activity
				// so we have to wait on it
				mockNavigationMenu( {
					navigationMenus: [],
					hasResolvedNavigationMenus: false,
					isResolvingNavigationMenus: true,
					canUserCreateNavigationMenus: true,
					canSwitchNavigationMenu: true,
				} );

				rerender( <NavigationMenuSelector onCreateNew={ handler } /> );

				// Re-open the dropdown (it's closed when the "Create menu" button is clicked).
				await user.click( toggleButton );

				// Check the dropdown is open again.
				expect( screen.getByRole( 'menu' ) ).toBeInTheDocument();

				// Check the "Create menu" button is disabled.
				expect(
					screen.queryByRole( 'menuitem', {
						name: 'Create new Menu',
					} )
				).toHaveAttribute( 'aria-disabled', 'true' );

				// once the menu is created
				// no more network activity to wait on
				mockNavigationMenu( {
					navigationMenus: [],
					hasResolvedNavigationMenus: true,
					isResolvingNavigationMenus: false,
					canUserCreateNavigationMenus: true,
					canSwitchNavigationMenu: true,
				} );

				// Simulate the menu being created and component being re-rendered.
				rerender( <NavigationMenuSelector onCreateNew={ handler } /> );

				// Check the button is enabled again.
				expect(
					screen.queryByRole( 'menuitem', {
						name: 'Create new Menu',
					} )
				).toBeEnabled();
			} );
		} );

		describe( 'Navigation Menus', () => {
			it( 'should not show a list of menus when menus exist but user does not have permission to switch menus', async () => {
				const user = userEvent.setup();

				mockNavigationMenu( {
					navigationMenus: navigationMenusFixture,
					hasResolvedNavigationMenus: true,
					canUserCreateNavigationMenus: true,
					canSwitchNavigationMenu: false,
				} );

				render( <NavigationMenuSelector /> );

				const toggleButton = screen.getByRole( 'button' );
				await user.click( toggleButton );

				const menusGroup = screen.queryByRole( 'group', {
					name: 'Menus',
				} );
				expect( menusGroup ).not.toBeInTheDocument();
			} );

			it( 'should show a list of menus when menus exist', async () => {
				const user = userEvent.setup();

				mockNavigationMenu( {
					navigationMenus: navigationMenusFixture,
					hasResolvedNavigationMenus: true,
					canUserCreateNavigationMenus: false,
					canSwitchNavigationMenu: true,
				} );

				render(
					<NavigationMenuSelector actionLabel={ actionLabel } />
				);

				const toggleButton = screen.getByRole( 'button' );
				await user.click( toggleButton );

				const menusGroup = screen.queryByRole( 'group', {
					name: 'Menus',
				} );
				expect( menusGroup ).toBeInTheDocument();

				navigationMenusFixture.forEach( ( item ) => {
					const menuItem = screen.queryByRole( 'menuitemradio', {
						name: `Switch to '${ item?.title?.rendered }'`,
					} );
					expect( menuItem ).toBeInTheDocument();
				} );
			} );

			it( 'should label the menus with the action label', async () => {
				const user = userEvent.setup();

				mockNavigationMenu( {
					navigationMenus: [ navigationMenu1 ],
					hasResolvedNavigationMenus: true,
					canSwitchNavigationMenu: true,
				} );

				render(
					<NavigationMenuSelector actionLabel="Switch to '%s'" />
				);

				await user.click( screen.getByRole( 'button' ) );

				expect(
					screen.getByRole( 'menuitemradio', {
						name: `Switch to '${ navigationMenu1.title.rendered }'`,
					} )
				).toBeInTheDocument();
			} );

			it( 'should render fallback title when menu has no title', async () => {
				const user = userEvent.setup();

				const menusWithNoTitle = [
					{
						id: 1,
						status: 'publish',
					},
					{
						id: 2,
						status: 'publish',
					},
				];

				mockNavigationMenu( {
					navigationMenus: menusWithNoTitle,
					hasResolvedNavigationMenus: true,
					canUserCreateNavigationMenus: true,
					canSwitchNavigationMenu: true,
				} );

				render(
					<NavigationMenuSelector actionLabel={ actionLabel } />
				);

				const toggleButton = screen.getByRole( 'button' );
				await user.click( toggleButton );

				const menusGroup = screen.queryByRole( 'group', {
					name: 'Menus',
				} );
				expect( menusGroup ).toBeInTheDocument();

				// Check for sequentially named fallback titles.
				expect(
					screen.getByRole( 'menuitemradio', {
						name: "Switch to '(no title 1)'",
					} )
				).toBeInTheDocument();

				expect(
					screen.getByRole( 'menuitemradio', {
						name: "Switch to '(no title 2)'",
					} )
				).toBeInTheDocument();
			} );

			it( 'should pre-select the correct menu in the menu list if a menu ID is passed', async () => {
				const user = userEvent.setup();

				mockNavigationMenu( {
					navigationMenus: navigationMenusFixture,
					hasResolvedNavigationMenus: true,
					canUserCreateNavigationMenus: true,
					canSwitchNavigationMenu: true,
				} );

				render(
					<NavigationMenuSelector
						actionLabel={ actionLabel }
						currentMenuId={ navigationMenusFixture[ 0 ].id }
					/>
				);

				const toggleButton = screen.getByRole( 'button' );
				await user.click( toggleButton );

				const menuItem = screen.getByRole( 'menuitemradio', {
					name: `Switch to '${ navigationMenusFixture[ 0 ].title.rendered }'`,
				} );

				expect( menuItem ).toBeChecked();
			} );

			it( 'should let a user without create permission switch the Navigation Menu', async () => {
				const user = userEvent.setup();

				const handler = vi.fn();

				mockNavigationMenu( {
					navigationMenus: navigationMenusFixture,
					hasResolvedNavigationMenus: true,
					canUserCreateNavigationMenus: false,
					canSwitchNavigationMenu: true,
				} );

				render(
					<NavigationMenuSelector
						actionLabel={ actionLabel }
						onSelectNavigationMenu={ handler }
					/>
				);
				const toggleButton = screen.getByRole( 'button' );

				await user.click( toggleButton );

				await user.click(
					screen.getByRole( 'menuitemradio', {
						name: `Switch to '${ navigationMenusFixture[ 0 ].title.rendered }'`,
					} )
				);

				expect( handler ).toHaveBeenCalledWith(
					navigationMenusFixture[ 0 ].id
				);

				//  Check the dropdown has been closed.
				expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument();
			} );
		} );

		describe( 'Classic menus', () => {
			it( 'should not show classic menus if there are no classic menus', async () => {
				const user = userEvent.setup();

				mockUseEntityRecords( {
					records: [],
				} );

				render( <NavigationMenuSelector /> );

				const toggleButton = screen.getByRole( 'button' );
				await user.click( toggleButton );

				const classicMenusGroup = screen.queryByRole( 'group', {
					name: 'Import Classic Menus',
				} );
				expect( classicMenusGroup ).not.toBeInTheDocument();
			} );

			it( 'should not show classic menus if there are classic menus but the user does not have permission to create menus', async () => {
				const user = userEvent.setup();

				mockNavigationMenu( {
					canUserCreateNavigationMenus: false,
				} );

				mockUseEntityRecords( {
					records: classicMenusFixture,
				} );

				render( <NavigationMenuSelector /> );

				const toggleButton = screen.getByRole( 'button' );
				await user.click( toggleButton );

				const classicMenusGroup = screen.queryByRole( 'group', {
					name: 'Import Classic Menus',
				} );
				expect( classicMenusGroup ).not.toBeInTheDocument();
			} );

			it( 'should show classic menus if there are classic menus and the user has permission to create menus', async () => {
				const user = userEvent.setup();

				mockNavigationMenu( {
					canUserCreateNavigationMenus: true,
				} );

				mockUseEntityRecords( {
					records: classicMenusFixture,
				} );

				render( <NavigationMenuSelector /> );

				const toggleButton = screen.getByRole( 'button' );
				await user.click( toggleButton );

				const classicMenusGroup = screen.queryByRole( 'group', {
					name: 'Import Classic Menus',
				} );

				expect( classicMenusGroup ).toBeInTheDocument();

				// Check for classic menuitems
				classicMenusFixture.forEach( ( item ) => {
					const menuItem = screen.getByRole( 'menuitem', {
						name: `Create from '${ item.name }'`,
					} );
					expect( menuItem ).toBeInTheDocument();
				} );
			} );

			it( 'should call the handler when the classic menu item is selected and disable all options during the import/creation process', async () => {
				const user = userEvent.setup();
				const handler = vi.fn( async () => {} );

				// initially we have the menus, and we're not waiting on network
				mockNavigationMenu( {
					navigationMenus: [],
					isResolvingNavigationMenus: false,
					hasResolvedNavigationMenus: true,
					canSwitchNavigationMenu: true,
					canUserCreateNavigationMenus: true,
				} );

				mockUseEntityRecords( {
					records: classicMenusFixture,
				} );

				const { rerender } = render(
					<NavigationMenuSelector onSelectClassicMenu={ handler } />
				);

				const toggleButton = screen.getByRole( 'button' );

				await user.click( toggleButton );

				await user.click(
					screen.getByRole( 'menuitem', {
						name: `Create from '${ classicMenusFixture[ 0 ].name }'`,
					} )
				);

				expect( handler ).toHaveBeenCalled();

				// Check the dropdown has been closed.
				expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument();

				// since we're importing we are doing network activity
				// so we have to wait on it
				mockNavigationMenu( {
					navigationMenus: [],
					isResolvingNavigationMenus: true,
					hasResolvedNavigationMenus: false,
					canUserCreateNavigationMenus: true,
				} );

				mockUseEntityRecords( {
					records: classicMenusFixture,
				} );

				rerender(
					<NavigationMenuSelector onSelectClassicMenu={ handler } />
				);

				// // Re-open the dropdown (it's closed when the "Create menu" button is clicked).
				await user.click( screen.getByRole( 'button' ) );

				// Check the dropdown is open and is in the "loading" state.
				expect(
					screen.getByRole( 'menu', {
						name: /Loading/,
					} )
				).toBeInTheDocument();

				// Check all menu items are present but disabled.
				screen.getAllByRole( 'menuitem' ).forEach( ( item ) => {
					// // Check all menu items are present but disabled.
					expect( item ).toHaveAttribute( 'aria-disabled', 'true' );
				} );

				// once the menu is imported
				// no more network activity to wait on
				mockNavigationMenu( {
					navigationMenus: [],
					isResolvingNavigationMenus: false,
					hasResolvedNavigationMenus: true,
					canUserCreateNavigationMenus: true,
				} );

				mockUseEntityRecords( {
					records: classicMenusFixture,
				} );

				// Simulate the menu being created and component being re-rendered.
				rerender( <NavigationMenuSelector /> );

				// Todo: fix bug where aria label is not updated.
				// expect(
				// 	screen.getByRole( 'menu', {
				// 		name: `You are currently editing ${ classicMenusFixture[ 0 ].name }`,
				// 	} )
				// ).toBeInTheDocument();

				// Check all menu items are re-enabled.
				screen.getAllByRole( 'menuitem' ).forEach( ( item ) => {
					// // Check all menu items are present but disabled.
					expect( item ).toBeEnabled();
				} );
			} );
		} );
	} );

	describe( 'Current Menu actions', () => {
		const currentMenu = {
			id: navigationMenu1.id,
			title: 'Menu 1',
			status: 'publish',
		};

		beforeEach( () => {
			mockNavigationMenu( {
				navigationMenu: currentMenu,
				navigationMenus: navigationMenusFixture,
				hasResolvedNavigationMenus: true,
				canUserCreateNavigationMenus: true,
				canSwitchNavigationMenu: true,
			} );
		} );

		async function openDropdown() {
			const user = userEvent.setup();
			render(
				<NavigationMenuSelector
					currentMenuId={ currentMenu.id }
					onSelectNavigationMenu={ onSelectNavigationMenu }
					onDeleteNavigationMenu={ onDeleteNavigationMenu }
				/>
			);
			await user.click(
				screen.getByRole( 'button', { name: currentMenu.title } )
			);
			return user;
		}

		const onSelectNavigationMenu = vi.fn();
		const onDeleteNavigationMenu = vi.fn();

		beforeEach( () => {
			onSelectNavigationMenu.mockClear();
			onDeleteNavigationMenu.mockClear();
		} );

		it( 'should show rename, duplicate and delete when the user has permission', async () => {
			mockNavigationMenuActions( { canRename: true, canDelete: true } );

			await openDropdown();

			const group = screen.getByRole( 'group', {
				name: 'Current Menu',
			} );
			expect( group ).toBeInTheDocument();
			expect(
				screen.getByRole( 'menuitem', { name: 'Rename' } )
			).toBeInTheDocument();
			expect(
				screen.getByRole( 'menuitem', { name: 'Duplicate' } )
			).toBeInTheDocument();
			expect(
				screen.getByRole( 'menuitem', { name: 'Delete' } )
			).toBeInTheDocument();
		} );

		it( 'should not show the actions when the user cannot change or create menus', async () => {
			mockNavigationMenu( {
				navigationMenu: currentMenu,
				navigationMenus: navigationMenusFixture,
				hasResolvedNavigationMenus: true,
				canUserCreateNavigationMenus: false,
				canSwitchNavigationMenu: true,
			} );

			await openDropdown();

			expect(
				screen.queryByRole( 'group', { name: 'Current Menu' } )
			).not.toBeInTheDocument();
		} );

		it( 'should only show duplicate when the user can create but not change the menu', async () => {
			await openDropdown();

			expect(
				screen.getByRole( 'menuitem', { name: 'Duplicate' } )
			).toBeInTheDocument();
			expect(
				screen.queryByRole( 'menuitem', { name: 'Rename' } )
			).not.toBeInTheDocument();
			expect(
				screen.queryByRole( 'menuitem', { name: 'Delete' } )
			).not.toBeInTheDocument();
		} );

		it( 'should not show the actions when the menu is missing', async () => {
			mockNavigationMenuActions( { canRename: true, canDelete: true } );
			mockNavigationMenu( {
				navigationMenu: null,
				isNavigationMenuMissing: true,
				navigationMenus: navigationMenusFixture,
				hasResolvedNavigationMenus: true,
				canUserCreateNavigationMenus: true,
				canSwitchNavigationMenu: true,
			} );

			const user = userEvent.setup();
			render(
				<NavigationMenuSelector currentMenuId={ currentMenu.id } />
			);
			await user.click( screen.getByRole( 'button' ) );

			expect(
				screen.queryByRole( 'group', { name: 'Current Menu' } )
			).not.toBeInTheDocument();
			expect( useNavigationMenuActions ).toHaveBeenLastCalledWith( null );
		} );

		it( 'should rename the menu from a modal', async () => {
			const { renameMenu } = mockNavigationMenuActions( {
				canRename: true,
			} );

			const user = await openDropdown();
			await user.click(
				screen.getByRole( 'menuitem', { name: 'Rename' } )
			);

			const dialog = screen.getByRole( 'dialog', {
				name: 'Rename menu',
			} );
			const nameInput = screen.getByRole( 'textbox', { name: 'Name' } );
			expect( nameInput ).toHaveValue( currentMenu.title );
			// Focus moves to the modal. jsdom has no layout, so the modal can't
			// find its first field: the end-to-end tests check the field.
			await waitFor( () => expect( dialog ).toHaveFocus() );

			// The title must change before it can be saved.
			const saveButton = screen.getByRole( 'button', { name: 'Save' } );
			expect( saveButton ).toHaveAttribute( 'aria-disabled', 'true' );

			await user.clear( nameInput );
			await user.type( nameInput, 'Main menu{Enter}' );

			expect( renameMenu ).toHaveBeenCalledWith( 'Main menu' );
			expect( dialog ).not.toBeInTheDocument();
		} );

		it( 'should not save a blank name', async () => {
			const { renameMenu } = mockNavigationMenuActions( {
				canRename: true,
			} );

			const user = await openDropdown();
			await user.click(
				screen.getByRole( 'menuitem', { name: 'Rename' } )
			);
			const nameInput = screen.getByRole( 'textbox', { name: 'Name' } );
			await user.clear( nameInput );
			await user.type( nameInput, '   {Enter}' );

			expect( renameMenu ).not.toHaveBeenCalled();
			expect(
				screen.getByRole( 'dialog', { name: 'Rename menu' } )
			).toBeInTheDocument();
		} );

		it( 'should switch to the copy after duplicating the menu', async () => {
			const { duplicateMenu } = mockNavigationMenuActions( {
				duplicateMenu: vi.fn().mockResolvedValue( 42 ),
			} );

			const user = await openDropdown();
			await user.click(
				screen.getByRole( 'menuitem', { name: 'Duplicate' } )
			);

			expect( duplicateMenu ).toHaveBeenCalledTimes( 1 );
			expect( onSelectNavigationMenu ).toHaveBeenCalledWith( 42 );
			expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument();
		} );

		it( 'should keep the current menu when duplicating fails', async () => {
			mockNavigationMenuActions();

			const user = await openDropdown();
			await user.click(
				screen.getByRole( 'menuitem', { name: 'Duplicate' } )
			);

			expect( onSelectNavigationMenu ).not.toHaveBeenCalled();
		} );

		it( 'should delete the menu after confirmation', async () => {
			const { deleteMenu } = mockNavigationMenuActions( {
				canDelete: true,
			} );

			const user = await openDropdown();
			await user.click(
				screen.getByRole( 'menuitem', { name: 'Delete' } )
			);

			expect( deleteMenu ).not.toHaveBeenCalled();
			await user.click(
				screen.getByRole( 'button', { name: 'Delete' } )
			);

			expect( deleteMenu ).toHaveBeenCalledTimes( 1 );
			expect( onDeleteNavigationMenu ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'should not delete the menu when the confirmation is cancelled', async () => {
			const { deleteMenu } = mockNavigationMenuActions( {
				canDelete: true,
			} );

			const user = await openDropdown();
			await user.click(
				screen.getByRole( 'menuitem', { name: 'Delete' } )
			);
			await user.click(
				screen.getByRole( 'button', { name: 'Cancel' } )
			);

			expect( deleteMenu ).not.toHaveBeenCalled();
			expect( onDeleteNavigationMenu ).not.toHaveBeenCalled();
		} );

		it( 'should not reset the block when deleting fails', async () => {
			mockNavigationMenuActions( {
				canDelete: true,
				deleteMenu: vi.fn().mockResolvedValue( false ),
			} );

			const user = await openDropdown();
			await user.click(
				screen.getByRole( 'menuitem', { name: 'Delete' } )
			);
			await user.click(
				screen.getByRole( 'button', { name: 'Delete' } )
			);

			expect( onDeleteNavigationMenu ).not.toHaveBeenCalled();
		} );
	} );
} );
