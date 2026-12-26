import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import type { ReactNode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSelect, useDispatch } from '@wordpress/data';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import PostPreviewButton, { PostPreviewMenuItem } from '..';

function renderMenu( children: ReactNode ) {
	return render(
		<Menu.Root>
			<Menu.Trigger>View test menu</Menu.Trigger>
			<Menu.Popup>{ children }</Menu.Popup>
		</Menu.Root>
	);
}

async function openMenu( user: ReturnType< typeof userEvent.setup > ) {
	await user.click(
		screen.getByRole( 'button', { name: 'View test menu' } )
	);
	await screen.findByRole( 'menu', { name: 'View test menu' } );
}

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

vi.useRealTimers();

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useDispatch: vi.fn(),
	useSelect: vi.fn(),
} ) );

function mockUseSelect( overrides: Record< string, unknown > = {} ) {
	( useSelect as Mock ).mockImplementation(
		( map: ( s: () => unknown ) => unknown ) =>
			map( () => ( {
				getPostType: () => ( { viewable: true } ),
				getCurrentPostId: () => 123,
				getCurrentPostType: () => 'post',
				getCurrentPostAttribute: () => undefined,
				getEditedPostPreviewLink: () => undefined,
				isEditedPostSaveable: () => false,
				...overrides,
			} ) )
	);
	( useDispatch as Mock ).mockImplementation( () => ( {
		__unstableSaveForPreview: () => Promise.resolve(),
	} ) );
}

describe( 'PostPreviewButton', () => {
	const documentWrite = vi.fn();
	const documentTitle = vi.fn();
	const documentClose = vi.fn();
	const setLocation = vi.fn();

	beforeEach( () => {
		global.open = vi.fn( () => ( {
			focus: vi.fn(),
			document: {
				write: documentWrite,
				close: documentClose,
				get title() {
					return '';
				},
				set title( value: string ) {
					documentTitle( value );
				},
			},
			get location() {
				return '';
			},
			set location( value: string ) {
				setLocation( value );
			},
		} ) ) as unknown as typeof global.open;
	} );

	afterEach( () => {
		vi.mocked( global.open ).mockRestore();
		documentWrite.mockReset();
		documentTitle.mockReset();
		documentClose.mockReset();
		setLocation.mockReset();
	} );

	it( 'should render with `editor-post-preview` class if no `className` is specified.', () => {
		mockUseSelect();

		render( <PostPreviewButton /> );

		const button = screen.getByRole( 'button' );
		expect( button ).toHaveClass( 'editor-post-preview' );
	} );

	it( 'should render with a custom class and not `editor-post-preview` if `className` is specified.', () => {
		mockUseSelect();

		render( <PostPreviewButton className="foo-bar" /> );

		const button = screen.getByRole( 'button' );
		expect( button ).toHaveClass( 'foo-bar' );
		expect( button ).not.toHaveClass( 'editor-post-preview' );
	} );

	it( 'should render a tertiary button if no classname is specified.', () => {
		mockUseSelect();

		render( <PostPreviewButton /> );

		const button = screen.getByRole( 'button' );
		expect( button ).toHaveClass( 'is-tertiary' );
	} );

	it( 'should render the button in its default variant if a custom classname is specified.', () => {
		mockUseSelect();

		render( <PostPreviewButton className="foo-bar" /> );

		const button = screen.getByRole( 'button' );
		expect( button ).not.toHaveClass( 'is-primary' );
		expect( button ).not.toHaveClass( 'is-secondary' );
		expect( button ).not.toHaveClass( 'is-tertiary' );
		expect( button ).not.toHaveClass( 'is-link' );
	} );

	it( 'should render `textContent` if specified.', () => {
		mockUseSelect();

		const textContent = 'Foo bar';

		render( <PostPreviewButton textContent={ textContent } /> );

		const button = screen.getByRole( 'button' );
		expect( button ).toHaveTextContent( textContent );
		expect(
			within( button ).queryByText( 'Preview' )
		).not.toBeInTheDocument();
		expect(
			within( button ).queryByText( '(opens in a new tab)' )
		).not.toBeInTheDocument();
	} );

	it( 'should render `Preview` with accessibility text if `textContent` not specified.', () => {
		mockUseSelect();

		render( <PostPreviewButton /> );

		const button = screen.getByRole( 'button' );
		expect( within( button ).getByText( 'Preview' ) ).toBeVisible();
		expect(
			within( button ).getByText( '(opens in a new tab)' )
		).toBeInTheDocument();
	} );

	it( 'should render the menu variant as a link with the shared menu item pattern.', async () => {
		const user = userEvent.setup();
		const url = 'https://wordpress.org';
		mockUseSelect( {
			getEditedPostPreviewLink: () => url,
			isEditedPostSaveable: () => true,
		} );

		renderMenu( <PostPreviewMenuItem /> );
		await openMenu( user );

		const menuItem = screen.getByRole( 'menuitem', {
			// TODO: jsdom-only name; browsers separate the notice with a space.
			name: 'Preview(opens in a new tab)',
		} );
		expect( menuItem.tagName ).toBe( 'A' );
		expect( menuItem ).toHaveAttribute( 'href', url );
		expect( menuItem ).toHaveAttribute( 'target', 'wp-preview-123' );
	} );

	it( 'should be accessibly disabled if post is not saveable.', () => {
		mockUseSelect( { isEditedPostSaveable: () => false } );

		render( <PostPreviewButton /> );

		expect( screen.getByRole( 'button' ) ).toBeEnabled();
		expect( screen.getByRole( 'button' ) ).toHaveAttribute(
			'aria-disabled',
			'true'
		);
	} );

	it( 'should not be disabled if post is saveable.', () => {
		mockUseSelect( { isEditedPostSaveable: () => true } );

		render( <PostPreviewButton /> );

		expect( screen.getByRole( 'button' ) ).toBeEnabled();
		expect( screen.getByRole( 'button' ) ).not.toHaveAttribute(
			'aria-disabled',
			'true'
		);
	} );

	it( 'should set `href` to edited post preview link if specified.', () => {
		const url = 'https://wordpress.org';
		mockUseSelect( {
			getEditedPostPreviewLink: () => url,
			isEditedPostSaveable: () => true,
		} );

		render( <PostPreviewButton /> );

		expect( screen.getByRole( 'link' ) ).toHaveAttribute( 'href', url );
	} );

	it( 'should set `href` to current post link if specified.', () => {
		const url = 'https://wordpress.org';
		mockUseSelect( {
			getCurrentPostAttribute: () => url,
			isEditedPostSaveable: () => true,
		} );

		render( <PostPreviewButton /> );

		expect( screen.getByRole( 'link' ) ).toHaveAttribute( 'href', url );
	} );

	it( 'should prioritize preview link if both preview link and link attribute are specified.', () => {
		const url1 = 'https://wordpress.org';
		const url2 = 'https://wordpress.com';
		mockUseSelect( {
			getEditedPostPreviewLink: () => url1,
			getCurrentPostAttribute: () => url2,
			isEditedPostSaveable: () => true,
		} );

		render( <PostPreviewButton /> );

		expect( screen.getByRole( 'link' ) ).toHaveAttribute( 'href', url1 );
	} );

	it( 'should properly set link target', () => {
		mockUseSelect( {
			getEditedPostPreviewLink: () => 'https://wordpress.org',
			isEditedPostSaveable: () => true,
		} );

		render( <PostPreviewButton /> );

		expect( screen.getByRole( 'link' ) ).toHaveAttribute(
			'target',
			'wp-preview-123'
		);
	} );

	it( 'should open a window with the specified target', async () => {
		const user = userEvent.setup();

		mockUseSelect( {
			getEditedPostPreviewLink: () => 'https://wordpress.org',
			isEditedPostSaveable: () => true,
		} );

		render( <PostPreviewButton /> );

		await user.click( screen.getByRole( 'link' ) );

		expect( global.open ).toHaveBeenCalledWith( '', 'wp-preview-123' );
	} );

	it( 'should display a `Generating preview` message while waiting for autosaving', async () => {
		const user = userEvent.setup();

		mockUseSelect( {
			getEditedPostPreviewLink: () => 'https://wordpress.org',
			isEditedPostSaveable: () => true,
		} );

		render( <PostPreviewButton /> );

		await user.click( screen.getByRole( 'link' ) );

		const previewText = 'Generating preview…';

		expect( documentWrite ).toHaveBeenCalledWith(
			expect.stringContaining( previewText )
		);
		expect( documentTitle ).toHaveBeenCalledWith( previewText );
		expect( documentClose ).toHaveBeenCalled();
	} );

	it( 'should navigate the preview window when a preview link is returned', async () => {
		const user = userEvent.setup();
		const previewUrl = 'https://wordpress.org/?preview=true';

		mockUseSelect( {
			getEditedPostPreviewLink: () => 'https://wordpress.org',
			isEditedPostSaveable: () => true,
		} );
		( useDispatch as Mock ).mockImplementation( () => ( {
			__unstableSaveForPreview: () => Promise.resolve( previewUrl ),
		} ) );

		render( <PostPreviewButton /> );

		await user.click( screen.getByRole( 'link' ) );

		expect( setLocation ).toHaveBeenCalledWith( previewUrl );
	} );

	it( 'should not navigate the preview window when the preview link is undefined', async () => {
		const user = userEvent.setup();

		mockUseSelect( {
			getEditedPostPreviewLink: () => 'https://wordpress.org',
			isEditedPostSaveable: () => true,
		} );
		( useDispatch as Mock ).mockImplementation( () => ( {
			__unstableSaveForPreview: () => Promise.resolve( undefined ),
		} ) );

		render( <PostPreviewButton /> );

		await user.click( screen.getByRole( 'link' ) );

		expect( setLocation ).not.toHaveBeenCalled();
	} );
} );
