import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import apiFetch from '@wordpress/api-fetch';
import { EditScreenVersions } from '../components/edit-screen-versions';
import { GridVersions } from '../components/grid-versions';
import type { ImageVersion } from '../types';
import { getEditCountLabel } from '../utils';

vi.mock( '@wordpress/api-fetch', () => ( { default: vi.fn() } ) );

function createVersion(
	id: number,
	label: string,
	overrides: Partial< ImageVersion > = {}
): ImageVersion {
	return {
		id,
		label,
		title: 'Photo',
		isOriginal: label === 'Original',
		isCurrent: false,
		canSetCurrent: true,
		width: 100,
		height: 50,
		date: 'December 30, 2026',
		thumbnail: 'photo.jpg',
		editLink: `post.php?post=${ id }&action=edit`,
		...overrides,
	};
}

const versions = [
	createVersion( 1, 'Original' ),
	createVersion( 2, 'Edit 1' ),
	createVersion( 3, 'Edit 2', { isCurrent: true } ),
];

describe( 'getEditCountLabel', () => {
	it( 'does not count the original', () => {
		expect( getEditCountLabel( versions ) ).toBe( '2 edits' );
		expect( getEditCountLabel( versions.slice( 0, 2 ) ) ).toBe( '1 edit' );
	} );
} );

describe( 'EditScreenVersions', () => {
	beforeEach( () => {
		vi.mocked( apiFetch ).mockReset();
	} );

	it( 'sets the current version', async () => {
		const user = userEvent.setup();
		vi.mocked( apiFetch ).mockResolvedValue(
			versions.map( ( version ) => ( {
				...version,
				isCurrent: version.id === 1,
			} ) )
		);
		render( <EditScreenVersions versions={ versions } imageId={ 3 } /> );

		await user.click(
			screen.getByRole( 'button', {
				name: 'Set as current version: Original',
			} )
		);

		expect( apiFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/media/1/current-version',
			method: 'POST',
		} );
		const [ original ] = screen.getAllByRole( 'listitem' );
		await waitFor( () =>
			expect( within( original ).getByText( 'Current' ) ).toBeVisible()
		);
	} );

	it( 'shows why a change failed', async () => {
		const user = userEvent.setup();
		// REST errors are plain objects.
		vi.mocked( apiFetch ).mockRejectedValue( {
			code: 'rest_cannot_set_current_version',
			message: 'Not allowed.',
		} );
		render( <EditScreenVersions versions={ versions } imageId={ 3 } /> );

		await user.click(
			screen.getByRole( 'button', {
				name: 'Set as current version: Edit 1',
			} )
		);

		expect(
			( await screen.findAllByText( 'Not allowed.' ) )[ 0 ]
		).toBeInTheDocument();
	} );
} );

describe( 'GridVersions', () => {
	it.each( [
		[ 'the current version', versions, 3 ],
		[
			'a version the user cannot change',
			versions.map( ( version ) => ( {
				...version,
				canSetCurrent: false,
			} ) ),
			1,
		],
	] )( 'has no main action for %s', ( _, items, selectedId ) => {
		render(
			<GridVersions
				versions={ items }
				selectedId={ selectedId }
				actionsElement={ document.body }
				onSelect={ vi.fn() }
				onCurrentChange={ vi.fn() }
			/>
		);

		expect(
			screen.queryByRole( 'button', { name: 'Set as current version' } )
		).not.toBeInTheDocument();
	} );
} );
