import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSelect } from '@wordpress/data';
import { getSettings, setSettings } from '@wordpress/date';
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
		// Skip the hidden description, so only the tooltip can match.
		const visibleOnly = { ignore: '[hidden]' };

		expect(
			screen.queryByText( /^January 2, 2020 3:04\spm$/, visibleOnly )
		).not.toBeInTheDocument();

		await user.tab();

		expect( screen.getByRole( 'time' ) ).toHaveFocus();
		expect(
			await screen.findByText( /^January 2, 2020 3:04\spm$/, visibleOnly )
		).toBeVisible();
	} );

	// A root note's byline is its thread's disclosure toggle.
	it( 'keeps the date out of the tab order inside a button', async () => {
		const user = userEvent.setup();
		render(
			<button type="button">
				<NoteByline
					avatar={ undefined }
					name="Jane Doe"
					date="2020-01-02T15:04:00"
					userId={ 1 }
					isDateFocusable={ false }
				/>
			</button>
		);

		await user.tab();
		expect( screen.getByRole( 'button' ) ).toHaveFocus();
		await user.tab();
		expect( screen.getByRole( 'button' ) ).not.toHaveFocus();
		expect( screen.getByRole( 'button' ) ).not.toHaveAccessibleName(
			/3:04/
		);
	} );

	it( 'describes a recent note date with the full date', () => {
		const twoHoursAgo = new Date( Date.now() - 2 * 60 * 60 * 1000 );
		renderByline( twoHoursAgo.toISOString() );

		const time = screen.getByRole( 'time' );
		expect( time ).toHaveTextContent( '2 hours ago' );
		// HTML-ARIA prohibits naming a `time` element.
		expect( time ).not.toHaveAttribute( 'aria-label' );
		expect( time ).toHaveAccessibleDescription(
			/^\w+ \d+, \d{4} \d+:\d\d\s[ap]m$/
		);
	} );

	it( 'describes an older note date with the full date', () => {
		renderByline( '2020-01-02T15:04:00' );

		expect( screen.getByRole( 'time' ) ).toHaveTextContent(
			'January 2, 2020'
		);
		expect( screen.getByRole( 'time' ) ).toHaveAccessibleDescription(
			'January 2, 2020 3:04\xa0pm'
		);
	} );

	describe( 'in a site time zone that differs from the browser', () => {
		const originalSettings = getSettings();

		beforeEach( () => {
			setSettings( {
				...originalSettings,
				timezone: {
					...originalSettings.timezone,
					offset: -5,
					string: 'America/New_York',
				},
			} );
		} );

		afterEach( () => {
			setSettings( originalSettings );
		} );

		// The REST API gives the note date in the site time zone, with no offset.
		it( 'describes the note date in the site time zone', () => {
			renderByline( '2020-01-02T00:30:00' );

			expect( screen.getByRole( 'time' ) ).toHaveAccessibleDescription(
				'January 2, 2020 12:30\xa0am'
			);
		} );
	} );
} );
