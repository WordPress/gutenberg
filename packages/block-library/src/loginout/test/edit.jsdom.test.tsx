import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import {
	createReduxStore,
	createRegistry,
	RegistryProvider,
	useRegistry,
} from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import LoginOutEdit from '../edit';
import type { LoginOutAttributes } from '../types';

globalThis.wpVitest.mockMatchMedia();

/**
 * Provides a stub `core` store with the given active theme. Every other store,
 * such as the block editor store, comes from the default registry.
 */
function WithActiveTheme( {
	isBlockTheme,
	children,
}: {
	isBlockTheme: boolean;
	children: ReactNode;
} ) {
	const parent = useRegistry();
	const registry = useMemo( () => {
		const childRegistry = createRegistry( {}, parent );
		childRegistry.register(
			createReduxStore( 'core', {
				reducer: ( state = {} ) => state,
				selectors: {
					getCurrentTheme: () => ( { is_block_theme: isBlockTheme } ),
				},
			} )
		);
		return childRegistry;
	}, [ parent, isBlockTheme ] );

	return <RegistryProvider value={ registry }>{ children }</RegistryProvider>;
}

function renderEdit(
	attributes: Partial< LoginOutAttributes >,
	{ isBlockTheme = false } = {}
) {
	const props = {
		attributes: {
			displayLoginAsForm: false,
			redirectToCurrent: true,
			...attributes,
		},
		setAttributes: vi.fn(),
	} as unknown as Parameters< typeof LoginOutEdit >[ 0 ];

	return render(
		<WithActiveTheme isBlockTheme={ isBlockTheme }>
			<LoginOutEdit { ...props } />
		</WithActiveTheme>
	);
}

describe( 'LoginOutEdit', () => {
	test( 'shows the log out link when the login form is off', () => {
		renderEdit( {} );

		expect( screen.getByRole( 'link', { name: 'Log out' } ) ).toBeVisible();
		expect( screen.queryByRole( 'form' ) ).not.toBeInTheDocument();
	} );

	test( 'previews the login form when it is on', () => {
		renderEdit( { displayLoginAsForm: true } );

		expect(
			screen.queryByRole( 'link', { name: 'Log out' } )
		).not.toBeInTheDocument();
		expect(
			screen.getByRole( 'textbox', {
				name: 'Username or Email Address',
			} )
		).toHaveAttribute( 'readonly' );
		expect( screen.getByLabelText( 'Password' ) ).toHaveAttribute(
			'readonly'
		);
		expect(
			screen.getByRole( 'checkbox', { name: 'Remember Me' } )
		).not.toBeChecked();
		expect(
			screen.getByRole( 'button', { name: 'Log In' } )
		).toHaveAttribute( 'aria-disabled', 'true' );
	} );

	test( 'styles the submit button as a button element in block themes', () => {
		renderEdit( { displayLoginAsForm: true }, { isBlockTheme: true } );

		expect( screen.getByRole( 'button', { name: 'Log In' } ) ).toHaveClass(
			'button',
			'button-primary',
			'wp-block-button__link',
			'wp-element-button'
		);
	} );

	test( 'leaves the block theme button classes out in classic themes', () => {
		renderEdit( { displayLoginAsForm: true }, { isBlockTheme: false } );

		const button = screen.getByRole( 'button', { name: 'Log In' } );
		expect( button ).toHaveClass( 'button', 'button-primary' );
		expect( button ).not.toHaveClass( 'wp-block-button__link' );
		expect( button ).not.toHaveClass( 'wp-element-button' );
	} );
} );
