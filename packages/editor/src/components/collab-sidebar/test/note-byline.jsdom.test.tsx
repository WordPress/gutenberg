import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSelect } from '@wordpress/data';
import { Tooltip } from '@wordpress/ui';
import { NoteByline } from '../note-byline';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
} ) );

function renderByline( date: string ) {
	return render(
		<Tooltip.Provider delay={ 0 } closeDelay={ 0 }>
			<NoteByline
				avatar={ undefined }
				name="Jane Doe"
				date={ date }
				userId={ 1 }
			/>
		</Tooltip.Provider>
	);
}

describe( 'NoteByline', () => {
	beforeEach( () => {
		// The byline reads only optional site and user data.
		( useSelect as Mock ).mockReturnValue( {} );
	} );

	it( 'shows the full note date when the date gets keyboard focus', async () => {
		const user = userEvent.setup();
		renderByline( '2020-01-02T15:04:00' );

		expect( screen.queryByText( /\d:\d\d/ ) ).not.toBeInTheDocument();

		await user.tab();

		expect( screen.getByRole( 'time' ) ).toHaveFocus();
		expect( await screen.findByText( /\d:\d\d/ ) ).toBeVisible();
	} );

	it( 'names a recent note date with its visible text and the full date', () => {
		const twoHoursAgo = new Date( Date.now() - 2 * 60 * 60 * 1000 );
		renderByline( twoHoursAgo.toISOString() );

		expect( screen.getByRole( 'time' ) ).toHaveTextContent( '2 hours ago' );
		expect( screen.getByRole( 'time' ) ).toHaveAccessibleName(
			/^2 hours ago, \w+ \d+, \d{4} \d+:\d\d\s[ap]m$/
		);
	} );

	it( 'names an older note date with the full date', () => {
		renderByline( '2020-01-02T15:04:00' );

		expect( screen.getByRole( 'time' ) ).toHaveTextContent(
			'January 2, 2020'
		);
		expect( screen.getByRole( 'time' ) ).toHaveAccessibleName(
			'January 2, 2020 3:04\xa0pm'
		);
	} );
} );
