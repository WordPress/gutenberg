import { beforeAll, describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { SlotFillProvider } from '@wordpress/components';
import { dispatch } from '@wordpress/data';
import Router from '../../app/router';
import Navigation from '..';
import { store as bootStore } from '../../../store';

function NavigationRoot() {
	return (
		<SlotFillProvider>
			<Navigation />
		</SlotFillProvider>
	);
}

describe( 'DropdownItem', () => {
	beforeAll( () => {
		const { registerMenuItem } = dispatch( bootStore );
		registerMenuItem( 'design', {
			id: 'design',
			label: 'Design',
			to: '/design',
			parent_type: 'dropdown',
		} );
		registerMenuItem( 'styles', {
			id: 'styles',
			label: 'Styles',
			to: '/styles',
			parent: 'design',
		} );
	} );

	it( 'exposes whether it is expanded', async () => {
		window.history.replaceState( null, '', '?p=/' );
		await render(
			<Router routes={ [] } rootComponent={ NavigationRoot } />
		);

		const button = await screen.findByRole( 'button', { name: 'Design' } );
		expect( button ).toHaveAttribute( 'aria-expanded', 'false' );

		await userEvent.click( button );
		expect( button ).toHaveAttribute( 'aria-expanded', 'true' );
		// Unlike `toBeVisible`, this fails if the collapsed dropdown clips it.
		const link = await screen.findByRole( 'link', { name: 'Styles' } );
		await expect.element( link ).toBeInViewport( { ratio: 1 } );

		await userEvent.click( button );
		expect( button ).toHaveAttribute( 'aria-expanded', 'false' );
		await waitFor( () => expect( link ).not.toBeInTheDocument() );
	} );
} );
