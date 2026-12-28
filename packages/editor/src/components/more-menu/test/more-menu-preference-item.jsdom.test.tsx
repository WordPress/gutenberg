import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { speak } from '@wordpress/a11y';
import { dispatch, select } from '@wordpress/data';
import { store as preferencesStore } from '@wordpress/preferences';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import MoreMenuPreferenceItem from '../more-menu-preference-item';

vi.mock( import( '@wordpress/a11y' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	speak: vi.fn(),
} ) );

const SCOPE = 'core/test';

function renderMenu( children: ReactNode ) {
	return render(
		<Menu.Root>
			<Menu.Trigger>Options</Menu.Trigger>
			<Menu.Popup>{ children }</Menu.Popup>
		</Menu.Root>
	);
}

async function clickItem( user: UserEvent, name: string ) {
	await user.click( screen.getByRole( 'button', { name: 'Options' } ) );
	await user.click( await screen.findByRole( 'menuitemcheckbox', { name } ) );
}

describe( 'MoreMenuPreferenceItem', () => {
	beforeEach( () => {
		vi.mocked( speak ).mockClear();
		dispatch( preferencesStore ).set( SCOPE, 'focusMode', false );
	} );

	it( 'shows whether the preference is active', async () => {
		const user = userEvent.setup();
		dispatch( preferencesStore ).set( SCOPE, 'focusMode', true );
		renderMenu(
			<MoreMenuPreferenceItem
				scope={ SCOPE }
				name="focusMode"
				label="Spotlight mode"
			/>
		);
		await user.click( screen.getByRole( 'button', { name: 'Options' } ) );

		expect(
			await screen.findByRole( 'menuitemcheckbox', {
				name: 'Spotlight mode',
			} )
		).toBeChecked();
	} );

	it( 'toggles the preference and announces the change', async () => {
		const user = userEvent.setup();
		renderMenu(
			<MoreMenuPreferenceItem
				scope={ SCOPE }
				name="focusMode"
				label="Spotlight mode"
				messageActivated="Spotlight mode activated"
			/>
		);
		await clickItem( user, 'Spotlight mode' );

		expect( select( preferencesStore ).get( SCOPE, 'focusMode' ) ).toBe(
			true
		);
		expect( speak ).toHaveBeenCalledWith( 'Spotlight mode activated' );
	} );

	it( 'announces the label when no message is given', async () => {
		const user = userEvent.setup();
		dispatch( preferencesStore ).set( SCOPE, 'focusMode', true );
		renderMenu(
			<MoreMenuPreferenceItem
				scope={ SCOPE }
				name="focusMode"
				label="Spotlight mode"
			/>
		);
		await clickItem( user, 'Spotlight mode' );

		expect( speak ).toHaveBeenCalledWith(
			'Preference deactivated - Spotlight mode'
		);
	} );

	it( 'leaves the preference to onToggle when handleToggling is false', async () => {
		const user = userEvent.setup();
		const onToggle = vi.fn();
		renderMenu(
			<MoreMenuPreferenceItem
				scope={ SCOPE }
				name="focusMode"
				label="Spotlight mode"
				handleToggling={ false }
				onToggle={ onToggle }
			/>
		);
		await clickItem( user, 'Spotlight mode' );

		expect( onToggle ).toHaveBeenCalledTimes( 1 );
		expect( select( preferencesStore ).get( SCOPE, 'focusMode' ) ).toBe(
			false
		);
		expect( speak ).toHaveBeenCalledWith(
			'Preference activated - Spotlight mode'
		);
	} );
} );
