import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import '@wordpress/theme/design-tokens.css';
import CollaboratorAvatar from '..';

const indicator = <svg data-testid="indicator" viewBox="0 0 24 24" />;

describe( 'CollaboratorAvatar', () => {
	it( 'renders the Avatar at full opacity by default', async () => {
		await render(
			<CollaboratorAvatar
				name="Alex Morgan"
				color="#008a20"
				statusIndicator={ indicator }
			/>
		);
		const avatar = screen.getByRole( 'img', { name: 'Alex Morgan' } );

		expect( getComputedStyle( avatar ).opacity ).toBe( '1' );
		expect( getComputedStyle( avatar ).filter ).toBe( 'none' );
		expect( screen.queryByTestId( 'indicator' ) ).not.toBeInTheDocument();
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

	it( 'keeps the status indicator out of the accessible name', async () => {
		await render(
			<button>
				<CollaboratorAvatar
					name="Alex Morgan"
					dimmed
					statusIndicator={ <span>Offline</span> }
				/>
			</button>
		);

		expect( screen.getByText( 'Offline' ) ).toBeVisible();
		expect( screen.getByRole( 'button' ) ).toHaveAccessibleName(
			'Alex Morgan'
		);
	} );

	it( 'shows the status indicator over a dimmed avatar at full opacity', async () => {
		// A grid cell stretches its item in both directions by default.
		await render(
			<div style={ { display: 'grid', width: 120, height: 120 } }>
				<CollaboratorAvatar
					name="Alex Morgan"
					dimmed
					statusIndicator={ indicator }
				/>
			</div>
		);
		const avatar = screen.getByRole( 'img', { name: 'Alex Morgan' } );
		const indicatorElement = screen.getByTestId( 'indicator' );
		const avatarRect = avatar.getBoundingClientRect();
		const indicatorRect = indicatorElement.getBoundingClientRect();

		expect( avatar ).not.toContainElement( indicatorElement );
		// Opacity applies to a whole group, so check every ancestor too.
		let element: Element | null = indicatorElement;
		while ( element ) {
			expect( getComputedStyle( element ).opacity ).toBe( '1' );
			// eslint-disable-next-line testing-library/no-node-access -- No query reaches the ancestors, which can fade the indicator.
			element = element.parentElement;
		}
		expect( indicatorRect.left + indicatorRect.width / 2 ).toBeCloseTo(
			avatarRect.left + avatarRect.width / 2
		);
		expect( indicatorRect.top + indicatorRect.height / 2 ).toBeCloseTo(
			avatarRect.top + avatarRect.height / 2
		);
	} );

	it( 'passes other props to the Avatar', async () => {
		await render(
			<CollaboratorAvatar
				name="Alex Morgan"
				className="custom"
				data-testid="avatar"
				size="sm"
			/>
		);
		const avatar = screen.getByTestId( 'avatar' );

		expect( avatar ).toHaveAccessibleName( 'Alex Morgan' );
		expect( avatar ).toHaveClass( 'custom' );
	} );
} );
