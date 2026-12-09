import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SingleNavigationMenu from '../single-navigation-menu';

const navigate = vi.fn();

vi.mock( import( '../../../lock-unlock' ), () => ( {
	unlock: () => ( { useHistory: () => ( { navigate } ) } ),
} ) );

vi.mock( import( '../../sidebar-navigation-screen-navigation-menus' ), () => ( {
	SidebarNavigationScreenWrapper: ( {
		children,
		actions,
	}: {
		children: React.ReactNode;
		actions?: React.ReactNode;
	} ) => (
		<div>
			{ actions }
			{ children }
		</div>
	),
} ) );

vi.mock( import( '../more-menu' ), () => ( { default: () => null } ) );
vi.mock( import( '../navigation-menu-editor' ), () => ( {
	default: () => null,
} ) );

function createMenu( {
	count,
	lastRevisionId,
}: {
	count: number;
	lastRevisionId?: number;
} ) {
	return {
		id: 7,
		status: 'publish',
		title: { rendered: 'Header' },
		_links: {
			'version-history': [ { count } ],
			...( lastRevisionId && {
				'predecessor-version': [ { id: lastRevisionId } ],
			} ),
		},
	};
}

describe( 'SingleNavigationMenu', () => {
	beforeEach( () => {
		navigate.mockClear();
	} );

	it( 'does not render a Revisions button with fewer than two revisions', () => {
		render(
			<SingleNavigationMenu
				navigationMenu={ createMenu( { count: 1, lastRevisionId: 3 } ) }
			/>
		);

		expect(
			screen.queryByRole( 'button', { name: 'Revisions' } )
		).not.toBeInTheDocument();
	} );

	it( 'does not render a Revisions button without a last revision', () => {
		render(
			<SingleNavigationMenu
				navigationMenu={ createMenu( { count: 4 } ) }
			/>
		);

		expect(
			screen.queryByRole( 'button', { name: 'Revisions' } )
		).not.toBeInTheDocument();
	} );

	it( 'opens the latest revision in the editor', async () => {
		render(
			<SingleNavigationMenu
				navigationMenu={ createMenu( {
					count: 4,
					lastRevisionId: 12,
				} ) }
			/>
		);

		await userEvent.click(
			screen.getByRole( 'button', { name: 'Revisions' } )
		);

		expect( navigate ).toHaveBeenCalledWith(
			'/wp_navigation/7?canvas=edit&revision=12'
		);
	} );
} );
