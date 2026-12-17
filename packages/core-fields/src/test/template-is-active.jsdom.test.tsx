import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import wpTemplate from '../wp_template';

const Render = wpTemplate.is_active.render as ( props: {
	item: { is_active?: boolean };
} ) => React.ReactElement | null;

describe( 'is_active', () => {
	it( 'shows an "Inactive" badge for inactive templates', () => {
		render( <Render item={ { is_active: false } } /> );

		expect( screen.getByText( 'Inactive' ) ).toBeVisible();
		expect(
			screen.getByRole( 'button', { name: 'What does inactive mean?' } )
		).toBeVisible();
	} );

	it( 'shows nothing for active templates', () => {
		const { container } = render( <Render item={ { is_active: true } } /> );

		expect( container ).toBeEmptyDOMElement();
	} );
} );
