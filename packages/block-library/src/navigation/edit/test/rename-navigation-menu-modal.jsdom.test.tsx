import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import RenameNavigationMenuModal from '../rename-navigation-menu-modal';
import type { NavigationMenuRecord } from '../../types';

const headerMenu: NavigationMenuRecord = {
	id: 10,
	slug: 'header',
	status: 'publish',
	title: { rendered: 'Header Menu' },
};

const footerMenu: NavigationMenuRecord = {
	id: 11,
	slug: 'footer',
	status: 'publish',
	title: { rendered: 'Footer Menu' },
};

// The Save button stays focusable while disabled, so it carries
// `aria-disabled` rather than `disabled`. A notice renders its message both
// in place and in a live region, hence `getAllByText`.
async function renderModal( {
	menuSlug = 'header',
}: { menuSlug?: string } = {} ) {
	const user = userEvent.setup();
	const onSave = vi.fn();
	const onClose = vi.fn();

	render(
		<RenameNavigationMenuModal
			menuId={ headerMenu.id }
			menuTitle="Header Menu"
			menuSlug={ menuSlug }
			navigationMenus={ [ headerMenu, footerMenu ] }
			onSave={ onSave }
			onClose={ onClose }
		/>
	);

	// The slug lives behind a disclosure, as it is not what renaming is for.
	await user.click( screen.getByRole( 'button', { name: 'Advanced' } ) );

	return {
		user,
		onSave,
		onClose,
		nameInput: screen.getByRole( 'textbox', { name: /Name/ } ),
		slugInput: screen.getByRole( 'textbox', { name: /Slug/ } ),
		saveButton: screen.getByRole( 'button', { name: 'Save' } ),
	};
}

describe( 'RenameNavigationMenuModal', () => {
	it( 'prefills the name and slug and cannot save until something changes', async () => {
		const { nameInput, slugInput, saveButton } = await renderModal();

		expect( nameInput ).toHaveValue( 'Header Menu' );
		expect( slugInput ).toHaveValue( 'header' );
		expect( saveButton ).toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( 'saves a new name without touching the slug', async () => {
		const { user, nameInput, saveButton, onSave, onClose } =
			await renderModal();

		await user.clear( nameInput );
		await user.type( nameInput, 'Primary Menu' );
		await user.click( saveButton );

		expect( onSave ).toHaveBeenCalledWith( { title: 'Primary Menu' } );
		expect( onClose ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'saves a normalized slug without touching the name', async () => {
		const { user, slugInput, saveButton, onSave } = await renderModal();

		await user.clear( slugInput );
		await user.type( slugInput, 'Primary Menu' );
		await user.click( saveButton );

		expect( onSave ).toHaveBeenCalledWith( { slug: 'primary-menu' } );
	} );

	it( 'rejects a slug another loaded menu already uses', async () => {
		const { user, slugInput, saveButton, onSave } = await renderModal();

		await user.clear( slugInput );
		await user.type( slugInput, 'footer' );

		expect(
			screen.getAllByText(
				'This slug is already used by another Navigation Menu.'
			).length
		).toBeGreaterThan( 0 );
		expect( saveButton ).toHaveAttribute( 'aria-disabled', 'true' );

		await user.click( saveButton );
		expect( onSave ).not.toHaveBeenCalled();
	} );

	it( 'rejects a slug that normalizes to nothing', async () => {
		const { user, slugInput, saveButton } = await renderModal();

		await user.clear( slugInput );
		await user.type( slugInput, '!!!' );

		expect(
			screen.getAllByText( 'Enter a valid slug.' ).length
		).toBeGreaterThan( 0 );
		expect( saveButton ).toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( 'does not let a valid slug carry an emptied name through', async () => {
		const { user, nameInput, slugInput, saveButton } = await renderModal();

		await user.clear( slugInput );
		await user.type( slugInput, 'primary' );
		await user.clear( nameInput );

		expect( saveButton ).toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( 'lets a menu with no slug yet be given one', async () => {
		const { user, slugInput, saveButton, onSave } = await renderModal( {
			menuSlug: '',
		} );

		expect( slugInput ).toHaveValue( '' );

		await user.type( slugInput, 'header-2' );
		await user.click( saveButton );

		expect( onSave ).toHaveBeenCalledWith( { slug: 'header-2' } );
	} );
} );
