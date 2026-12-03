import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import '@wordpress/theme/design-tokens.css';
import CollaboratorAvatar from '..';

describe( 'CollaboratorAvatar', () => {
	it( 'renders the Avatar at full opacity by default', async () => {
		await render(
			<CollaboratorAvatar name="Alex Morgan" color="#008a20" />
		);
		const avatar = screen.getByRole( 'img', { name: 'Alex Morgan' } );

		expect( getComputedStyle( avatar ).opacity ).toBe( '1' );
		expect( getComputedStyle( avatar ).filter ).toBe( 'none' );
	} );

	it( 'fades a dimmed avatar, turns it gray and drops its color', async () => {
		await render(
			<>
				<CollaboratorAvatar name="Reference" />
				<CollaboratorAvatar name="Colored" color="#008a20" />
				<CollaboratorAvatar name="Dimmed" color="#008a20" dimmed />
			</>
		);
		const avatar = screen.getByRole( 'img', { name: 'Dimmed' } );
		const reference = getComputedStyle( screen.getByText( 'R' ) );
		const colored = getComputedStyle( screen.getByText( 'C' ) );
		const fallback = getComputedStyle( screen.getByText( 'D' ) );

		expect( getComputedStyle( avatar ).opacity ).toBe( '0.5' );
		expect( getComputedStyle( avatar ).filter ).toBe( 'grayscale(1)' );
		expect( colored.backgroundColor ).not.toBe( reference.backgroundColor );
		expect( fallback.backgroundColor ).toBe( reference.backgroundColor );
		expect( fallback.color ).toBe( reference.color );
	} );

	it( 'passes other props to the Avatar', async () => {
		await render(
			<CollaboratorAvatar
				name="Alex Morgan"
				className="custom"
				data-testid="avatar"
				size="sm"
				dimmed
			/>
		);
		const avatar = screen.getByTestId( 'avatar' );

		expect( avatar ).toHaveAccessibleName( 'Alex Morgan' );
		expect( avatar ).toHaveClass( 'custom' );
		expect( getComputedStyle( avatar ).opacity ).toBe( '0.5' );
	} );
} );
