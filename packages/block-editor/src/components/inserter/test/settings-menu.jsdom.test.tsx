import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsMenu from '../settings-menu';

const sources = [
	{ value: 'directory', label: 'Pattern Directory' },
	{ value: 'theme', label: 'Theme & Plugins' },
	{ value: 'user', label: 'Site patterns' },
];
const types = [
	{ value: 'all', label: 'All types' },
	{ value: 'fully', label: 'Synced', disabled: true },
	{ value: 'unsynced', label: 'Not synced', disabled: true },
];

describe( 'SettingsMenu', () => {
	it( 'lists the options of every group and reports the one chosen', async () => {
		const user = userEvent.setup();
		const onChangeSource = vi.fn();
		const onChangeType = vi.fn();
		render(
			<SettingsMenu
				groups={ [
					{
						label: 'Source',
						options: sources,
						value: 'theme',
						onChange: onChangeSource,
					},
					{
						label: 'Type',
						options: types,
						value: 'all',
						onChange: onChangeType,
					},
				] }
			/>
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Search settings' } )
		);

		expect( await screen.findAllByRole( 'menuitemradio' ) ).toHaveLength(
			6
		);
		expect(
			screen.getByRole( 'menuitemradio', { name: 'Theme & Plugins' } )
		).toBeChecked();
		expect(
			screen.getByRole( 'menuitemradio', { name: 'All types' } )
		).toBeChecked();

		await user.click(
			screen.getByRole( 'menuitemradio', { name: 'Site patterns' } )
		);

		expect( onChangeSource ).toHaveBeenCalledTimes( 1 );
		expect( onChangeSource ).toHaveBeenCalledWith( 'user' );
		expect( onChangeType ).not.toHaveBeenCalled();
	} );

	it( 'keeps an option that does not apply in its place, disabled', async () => {
		const user = userEvent.setup();
		const onChangeType = vi.fn();
		render(
			<SettingsMenu
				groups={ [
					{
						label: 'Type',
						options: types,
						value: 'all',
						onChange: onChangeType,
					},
				] }
			/>
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Search settings' } )
		);

		const synced = await screen.findByRole( 'menuitemradio', {
			name: 'Synced',
		} );
		expect( synced ).toHaveAttribute( 'aria-disabled', 'true' );

		await user.click( synced );

		expect( onChangeType ).not.toHaveBeenCalled();
	} );

	it( 'leaves out a group without a choice to make', async () => {
		const user = userEvent.setup();
		render(
			<SettingsMenu
				groups={ [
					{
						label: 'Source',
						options: sources,
						value: 'theme',
						onChange: () => {},
					},
					{
						label: 'Type',
						options: [],
						value: 'all',
						onChange: () => {},
					},
				] }
			/>
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Search settings' } )
		);

		expect( await screen.findAllByRole( 'menuitemradio' ) ).toHaveLength(
			3
		);
		expect( screen.queryByText( 'Type' ) ).not.toBeInTheDocument();
	} );

	it( 'renders nothing when no group offers a choice', () => {
		render(
			<SettingsMenu
				groups={ [
					{
						label: 'Source',
						options: [ sources[ 0 ] ],
						value: 'directory',
						onChange: () => {},
					},
				] }
			/>
		);

		expect(
			screen.queryByRole( 'button', { name: 'Search settings' } )
		).not.toBeInTheDocument();
	} );
} );
