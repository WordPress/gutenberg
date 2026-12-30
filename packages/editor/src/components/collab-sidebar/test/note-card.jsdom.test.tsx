import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tooltip } from '@wordpress/ui';
import { NoteCard } from '../note-card';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn( () => ( {} ) ) as any,
} ) );

const FULL_DATE = 'January 2, 2020 3:04\xa0pm';

function renderCard( {
	describedBy,
	onClick,
	onKeyDown,
}: {
	describedBy?: string;
	onClick?: () => void;
	onKeyDown?: () => void;
} = {} ) {
	return render(
		<Tooltip.Provider delay={ 0 } closeDelay={ 0 }>
			<NoteCard
				note={ {
					author: 1,
					author_name: 'Jane Doe',
					date: '2020-01-02T15:04:00',
				} }
				toggleProps={ {
					'aria-expanded': false,
					'aria-describedby': describedBy,
					onClick,
				} }
				onKeyDown={ onKeyDown }
			>
				<p id="note-text">Note text</p>
			</NoteCard>
		</Tooltip.Provider>
	);
}

describe( 'NoteCard with a toggle', () => {
	it( 'describes the toggle by the note text, then the full date', () => {
		renderCard( { describedBy: 'note-text' } );

		const toggle = screen.getByRole( 'button' );
		expect( toggle ).toHaveAccessibleDescription(
			`Note text ${ FULL_DATE }`
		);
		expect( toggle ).not.toHaveAccessibleName( /3:04/ );
	} );

	it( 'keeps the full date in the description without the note text', () => {
		renderCard();

		expect( screen.getByRole( 'button' ) ).toHaveAccessibleDescription(
			FULL_DATE
		);
	} );

	it( 'shows the full date when the toggle gets keyboard focus', async () => {
		const user = userEvent.setup();
		const onClick = vi.fn();
		renderCard( { onClick } );
		// Skip the hidden description, so only the tooltip can match.
		const visibleOnly = { ignore: '[hidden]' };

		expect(
			screen.queryByText( FULL_DATE, visibleOnly )
		).not.toBeInTheDocument();

		await user.tab();
		expect( screen.getByRole( 'button' ) ).toHaveFocus();
		expect(
			await screen.findByText( /^January 2, 2020 3:04\spm$/, visibleOnly )
		).toBeVisible();

		await user.keyboard( '{Enter}' );
		expect( onClick ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'closes the tooltip on the first Escape, and lets the next one through', async () => {
		const user = userEvent.setup();
		const onKeyDown = vi.fn();
		renderCard( { onKeyDown } );
		const visibleOnly = { ignore: '[hidden]' };

		await user.tab();
		await screen.findByText( /^January 2, 2020 3:04\spm$/, visibleOnly );

		await user.keyboard( '{Escape}' );
		await waitFor( () =>
			expect(
				screen.queryByText( /^January 2, 2020 3:04\spm$/, visibleOnly )
			).not.toBeInTheDocument()
		);
		expect( onKeyDown ).not.toHaveBeenCalled();

		await user.keyboard( '{Escape}' );
		expect( onKeyDown ).toHaveBeenCalledTimes( 1 );
	} );
} );
