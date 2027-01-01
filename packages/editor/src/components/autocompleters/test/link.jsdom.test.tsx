import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import linkCompleter from '../link';

describe( 'link', () => {
	it( 'should highlight the search term in the title', () => {
		render(
			linkCompleter.getOptionLabel(
				{
					title: 'Caf&eacute; menu',
					subtype: 'page',
					url: 'https://example.com',
				},
				'cafe'
			)
		);

		expect(
			screen.getByText( 'Café', { selector: 'mark' } )
		).toBeInTheDocument();
	} );
} );
