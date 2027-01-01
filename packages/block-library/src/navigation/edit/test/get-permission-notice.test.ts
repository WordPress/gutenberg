import { describe, expect, it } from 'vitest';
import getPermissionNotice from '../get-permission-notice';

describe( 'getPermissionNotice', () => {
	it( 'says the menu is read-only when the user can view but not edit it', () => {
		expect(
			getPermissionNotice( {
				ref: 1,
				isNavigationMenuReadOnly: true,
				canUserCreateNavigationMenus: false,
			} )
		).toBe(
			'You can view this Menu, but you do not have permission to edit it.'
		);
	} );

	it( 'says menus cannot be created when no menu is selected and the user cannot create one', () => {
		expect(
			getPermissionNotice( {
				isNavigationMenuReadOnly: false,
				canUserCreateNavigationMenus: false,
			} )
		).toBe( 'You do not have permission to create Navigation Menus.' );
	} );

	it( 'returns nothing while the create permission is unresolved', () => {
		expect(
			getPermissionNotice( { isNavigationMenuReadOnly: false } )
		).toBeUndefined();
	} );

	it( 'returns nothing for a user who can edit the selected menu', () => {
		expect(
			getPermissionNotice( {
				ref: 1,
				isNavigationMenuReadOnly: false,
				canUserCreateNavigationMenus: true,
			} )
		).toBeUndefined();
	} );

	it( 'returns nothing when a menu is selected that the user cannot create but can edit', () => {
		expect(
			getPermissionNotice( {
				ref: 1,
				isNavigationMenuReadOnly: false,
				canUserCreateNavigationMenus: false,
			} )
		).toBeUndefined();
	} );

	it( 'returns nothing for a block that references a menu by slug alone', () => {
		expect(
			getPermissionNotice( {
				hasMenuReference: true,
				isNavigationMenuReadOnly: false,
				canUserCreateNavigationMenus: false,
			} )
		).toBeUndefined();
	} );
} );
