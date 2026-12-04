import { describe, expect, it, vi } from 'vitest';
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

describe( 'NoteByline', () => {
	it( 'shows the full note date when the date gets keyboard focus', async () => {
		// The byline reads only optional site and user data.
		( useSelect as Mock ).mockReturnValue( {} );
		const user = userEvent.setup();
		render(
			<Tooltip.Provider delay={ 0 } closeDelay={ 0 }>
				<NoteByline
					avatar={ undefined }
					name="Jane Doe"
					date="2020-01-02T15:04:00"
					userId={ 1 }
				/>
			</Tooltip.Provider>
		);

		expect( screen.queryByText( /\d:\d\d/ ) ).not.toBeInTheDocument();

		await user.tab();

		expect( screen.getByRole( 'time' ) ).toHaveFocus();
		expect( await screen.findByText( /\d:\d\d/ ) ).toBeVisible();
	} );
} );
