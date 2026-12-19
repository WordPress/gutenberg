import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useServerSideRender } from '@wordpress/server-side-render';
import ReadOnlyNavigationInnerBlocks, {
	getMenuItemsHtml,
} from '../read-only-inner-blocks';

vi.mock( import( '@wordpress/server-side-render' ), () => ( {
	useServerSideRender: vi.fn(),
} ) );

const mockUseServerSideRender = vi.mocked( useServerSideRender );

const renderedNavigation = `<nav class="wp-block-navigation" aria-label="Main"><ul class="wp-block-navigation__container"><li class="wp-block-navigation-item"><a href="/">Home</a></li><li class="wp-block-navigation-item has-child"><a href="/about">About</a><button aria-label="About submenu" class="wp-block-navigation-submenu__toggle" aria-expanded="false"></button><ul class="wp-block-navigation__submenu-container"><li class="wp-block-navigation-item"><a href="/about/team">Team</a></li></ul></li></ul><form role="search" class="wp-block-search"><label for="s">Search</label><input id="s" type="search" /></form></nav>`;

describe( 'getMenuItemsHtml', () => {
	it( 'returns the content of the nav element', () => {
		const html = getMenuItemsHtml( renderedNavigation );

		expect( html ).toMatch(
			/^<ul class="wp-block-navigation__container">/
		);
		expect( html ).not.toContain( '<nav' );
	} );

	it( 'returns an empty string when nothing is rendered', () => {
		expect( getMenuItemsHtml( '' ) ).toBe( '' );
	} );
} );

describe( 'ReadOnlyNavigationInnerBlocks', () => {
	beforeEach( () => {
		mockUseServerSideRender.mockReset();
	} );

	it( 'renders the menu without its overlay', () => {
		mockUseServerSideRender.mockReturnValue( {
			status: 'success',
			content: renderedNavigation,
		} );

		render(
			<ReadOnlyNavigationInnerBlocks
				attributes={ { ref: 1, overlayMenu: 'mobile' } }
			/>
		);

		expect( mockUseServerSideRender ).toHaveBeenCalledWith( {
			block: 'core/navigation',
			attributes: { ref: 1, overlayMenu: 'never' },
		} );
		expect( screen.queryByRole( 'navigation' ) ).not.toBeInTheDocument();
		const [ list ] = screen.getAllByRole( 'list' );
		expect( within( list ).getAllByRole( 'listitem' ) ).toHaveLength( 3 );
		expect( screen.getByRole( 'search' ) ).toBeInTheDocument();
	} );

	it( 'removes event handlers', () => {
		mockUseServerSideRender.mockReturnValue( {
			status: 'success',
			content: `<nav><ul><li><a href="/" onclick="alert(1)">Home</a></li></ul></nav>`,
		} );

		render( <ReadOnlyNavigationInnerBlocks attributes={ { ref: 1 } } /> );

		expect(
			screen.getByRole( 'link', { name: 'Home' } )
		).not.toHaveAttribute( 'onclick' );
	} );

	it( 'keeps the menu available to assistive technology', () => {
		mockUseServerSideRender.mockReturnValue( {
			status: 'success',
			content: renderedNavigation,
		} );

		render( <ReadOnlyNavigationInnerBlocks attributes={ { ref: 1 } } /> );

		screen
			.getAllByRole( 'list' )
			.forEach( ( list ) =>
				expect( list ).not.toHaveAttribute( 'inert' )
			);
		expect( screen.getByRole( 'search' ) ).not.toHaveAttribute( 'inert' );
		// Closed submenus are hidden with CSS, which jsdom doesn't load, so
		// this checks that nothing else hides them.
		expect( screen.getByRole( 'link', { name: 'Team' } ) ).toBeVisible();
	} );

	it( 'shows where each link goes, but marks it as unavailable', () => {
		mockUseServerSideRender.mockReturnValue( {
			status: 'success',
			content: renderedNavigation,
		} );

		render( <ReadOnlyNavigationInnerBlocks attributes={ { ref: 1 } } /> );

		const link = screen.getByRole( 'link', { name: 'About' } );
		expect( link ).toHaveAttribute( 'href', '/about' );
		expect( link ).toHaveAccessibleDescription( '/about' );
		expect( link ).toHaveAttribute( 'aria-disabled', 'true' );
		expect( link ).not.toHaveAttribute( 'tabindex' );
	} );

	it( 'disables buttons and form fields', () => {
		mockUseServerSideRender.mockReturnValue( {
			status: 'success',
			content: renderedNavigation,
		} );

		render( <ReadOnlyNavigationInnerBlocks attributes={ { ref: 1 } } /> );

		expect(
			screen.getByRole( 'button', { name: 'About submenu' } )
		).toBeDisabled();
		expect( screen.getByRole( 'searchbox' ) ).toBeDisabled();
	} );

	it( 'keeps the parent item of a submenu that opens on click focusable', () => {
		mockUseServerSideRender.mockReturnValue( {
			status: 'success',
			content: `<nav class="wp-block-navigation"><ul class="wp-block-navigation__container"><li class="wp-block-navigation-item has-child open-on-click"><button class="wp-block-navigation-item__content wp-block-navigation-submenu__toggle" aria-expanded="false"><span class="wp-block-navigation-item__label">About</span></button><ul class="wp-block-navigation__submenu-container"><li class="wp-block-navigation-item"><a href="/about/team">Team</a></li></ul></li></ul></nav>`,
		} );

		render( <ReadOnlyNavigationInnerBlocks attributes={ { ref: 1 } } /> );

		const parentItem = screen.getByRole( 'button', { name: 'About' } );
		expect( parentItem ).toBeEnabled();
		expect( parentItem ).toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( 'keeps the links in the tab order, but not the disabled controls', async () => {
		const user = userEvent.setup();
		mockUseServerSideRender.mockReturnValue( {
			status: 'success',
			content: renderedNavigation,
		} );

		render(
			<>
				<button>Before</button>
				<ReadOnlyNavigationInnerBlocks attributes={ { ref: 1 } } />
				<button>After</button>
			</>
		);

		await user.click( screen.getByRole( 'button', { name: 'Before' } ) );
		await user.tab();
		expect( screen.getByRole( 'link', { name: 'Home' } ) ).toHaveFocus();
		await user.tab();
		expect( screen.getByRole( 'link', { name: 'About' } ) ).toHaveFocus();
		// The submenu toggle is disabled, so focus moves into the submenu.
		await user.tab();
		expect( screen.getByRole( 'link', { name: 'Team' } ) ).toHaveFocus();
		// The search field is disabled too.
		await user.tab();
		expect( screen.getByRole( 'button', { name: 'After' } ) ).toHaveFocus();
	} );

	it( 'stops links from navigating, but lets the block be selected', () => {
		const onClick = vi.fn();
		mockUseServerSideRender.mockReturnValue( {
			status: 'success',
			content: renderedNavigation,
		} );

		render(
			<div onClick={ onClick } role="presentation">
				<ReadOnlyNavigationInnerBlocks attributes={ { ref: 1 } } />
			</div>
		);

		// `fireEvent` returns `false` when the default action was prevented.
		expect(
			fireEvent.click( screen.getByRole( 'link', { name: 'Home' } ) )
		).toBe( false );
		expect( onClick ).toHaveBeenCalledTimes( 1 );
		expect( fireEvent.submit( screen.getByRole( 'search' ) ) ).toBe(
			false
		);
	} );

	it( 'keeps the last preview while a new one loads', () => {
		mockUseServerSideRender.mockReturnValue( {
			status: 'success',
			content: renderedNavigation,
		} );
		const { rerender } = render(
			<ReadOnlyNavigationInnerBlocks attributes={ { ref: 1 } } />
		);

		mockUseServerSideRender.mockReturnValue( { status: 'loading' } );
		rerender(
			<ReadOnlyNavigationInnerBlocks
				attributes={ { ref: 1, showSubmenuIcon: false } }
			/>
		);

		expect( screen.getByRole( 'link', { name: 'Home' } ) ).toBeVisible();
	} );

	it( 'does not show the preview of another menu', () => {
		mockUseServerSideRender.mockReturnValue( {
			status: 'success',
			content: renderedNavigation,
		} );
		const { rerender } = render(
			<ReadOnlyNavigationInnerBlocks attributes={ { ref: 1 } } />
		);

		mockUseServerSideRender.mockReturnValue( { status: 'loading' } );
		rerender( <ReadOnlyNavigationInnerBlocks attributes={ { ref: 2 } } /> );

		expect(
			screen.queryByRole( 'link', { name: 'Home' } )
		).not.toBeInTheDocument();
	} );

	it( 'shows a message when the menu cannot be rendered', () => {
		mockUseServerSideRender.mockReturnValue( {
			status: 'error',
			error: 'Sorry, you are not allowed to do that.',
		} );

		render( <ReadOnlyNavigationInnerBlocks attributes={ { ref: 1 } } /> );

		expect(
			screen.getByText(
				'The Navigation Menu could not be shown. Try reloading the editor.'
			)
		).toBeVisible();
	} );

	it( 'replaces the preview with the message when a later render fails', () => {
		mockUseServerSideRender.mockReturnValue( {
			status: 'success',
			content: renderedNavigation,
		} );
		const { rerender } = render(
			<ReadOnlyNavigationInnerBlocks attributes={ { ref: 1 } } />
		);

		mockUseServerSideRender.mockReturnValue( {
			status: 'error',
			error: 'Sorry, you are not allowed to do that.',
		} );
		rerender(
			<ReadOnlyNavigationInnerBlocks
				attributes={ { ref: 1, showSubmenuIcon: false } }
			/>
		);

		expect(
			screen.getByText(
				'The Navigation Menu could not be shown. Try reloading the editor.'
			)
		).toBeVisible();
		expect(
			screen.queryByRole( 'link', { name: 'Home' } )
		).not.toBeInTheDocument();
	} );

	it( 'shows a spinner in the text color while the menu loads', () => {
		mockUseServerSideRender.mockReturnValue( { status: 'loading' } );

		render( <ReadOnlyNavigationInnerBlocks attributes={ { ref: 1 } } /> );

		const spinner = screen.getByRole( 'presentation' );
		expect( spinner.style.color.toLowerCase() ).toBe( 'currentcolor' );
	} );
} );
