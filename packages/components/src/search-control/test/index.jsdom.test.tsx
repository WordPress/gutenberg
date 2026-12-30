import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import SearchControl from '..';

describe( 'SearchControl', () => {
	it( 'should not render a Clear search button for a read-only field', () => {
		render( <SearchControl value="test" onChange={ vi.fn() } readOnly /> );

		expect( screen.getByRole( 'searchbox' ) ).toHaveValue( 'test' );
		expect(
			screen.queryByRole( 'button', { name: 'Clear search' } )
		).not.toBeInTheDocument();
	} );
} );
