import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import type { Mock } from 'vitest';
import type { ReactElement } from 'react';
import {
	fireEvent,
	render as baseRender,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import { SlotFillProvider } from '@wordpress/components';
import { useState, createElement } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import type { useDispatch } from '@wordpress/data';
import { useReducedMotion } from '@wordpress/compose';
import LinkControl from '../';
import {
	fauxEntitySuggestions,
	fetchFauxEntitySuggestions,
	uniqueId,
} from './fixtures';
import { expectValidatedInputControlDeprecationIfCalled } from '../../url-input/test/fixtures/validated-input-control-deprecation';
import { CREATE_TYPE } from '../constants';
import type {
	LinkControlSetting,
	LinkControlSuggestion,
	LinkControlValue,
} from '../types';

globalThis.wpVitest.mockMatchMedia();

globalThis.wpVitest.mockScrollIntoView();
const mockFetchSearchSuggestions = vi.fn();

function getExpectedVisualTypeName( type: string ) {
	const builtInLabels: Record< string, string > = {
		post: 'Post',
		page: 'Page',
		post_tag: 'Tag',
		category: 'Category',
		attachment: 'Attachment',
	};

	return builtInLabels[ type ] || type;
}

/**
 * The call to the real method `fetchRichUrlData` is wrapped in a promise in order to make it cancellable.
 * Therefore if we pass any value as the mock of `fetchRichUrlData` then ALL of the tests will require
 * addition code to handle the async nature of `fetchRichUrlData`. This is unnecessary. Instead we default
 * to an undefined value which will ensure that the code under test does not call `fetchRichUrlData`. Only
 * when we are testing the "rich previews" to we update this value with a true mock.
 */
let mockFetchRichUrlData: Mock | undefined;

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	// The stub stands in for every store's actions.
	useDispatch: ( () => ( {
		saveEntityRecords: vi.fn(),
	} ) ) as typeof useDispatch,
	useSelect: vi.fn(),
} ) );
vi.mock( import( '@wordpress/compose' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useReducedMotion: vi.fn( () => true ),
} ) );

beforeEach( () => {
	( useReducedMotion as Mock ).mockReturnValue( true );
	( useSelect as Mock ).mockImplementation( () => ( {
		fetchSearchSuggestions: mockFetchSearchSuggestions,
		fetchRichUrlData: mockFetchRichUrlData,
	} ) );
	// Setup a DOM element as a render target.
	mockFetchSearchSuggestions.mockImplementation( fetchFauxEntitySuggestions );
} );

afterEach( () => {
	// Cleanup on exiting.
	mockFetchSearchSuggestions.mockReset();
	mockFetchRichUrlData?.mockReset(); // Conditionally reset as it may NOT be a mock.
} );

function render( ui: ReactElement ) {
	return baseRender( ui, { wrapper: SlotFillProvider } );
}

/**
 * Workaround to trigger an arrow up keypress event.
 *
 * @todo Remove this workaround in favor of userEvent.keyboard() or userEvent.type().
 *
 * For some reason, this doesn't work:
 *
 * ```
 * await user.keyboard( '[ArrowDown]' );
 * ```
 *
 * because the event sent has a `keyCode` of `0`.
 *
 * @param element Element to trigger the event on.
 */
function triggerArrowUp( element: Element ) {
	fireEvent.keyDown( element, {
		key: 'ArrowUp',
		keyCode: 38,
	} );
}

/**
 * Workaround to trigger an arrow down keypress event.
 *
 * @todo Remove this workaround in favor of userEvent.keyboard() or userEvent.type().
 *
 * For some reason, this doesn't work:
 *
 * ```
 * await user.keyboard( '[ArrowDown]' );
 * ```
 *
 * because the event sent has a `keyCode` of `0`.
 *
 * @param element Element to trigger the event on.
 */
function triggerArrowDown( element: Element ) {
	fireEvent.keyDown( element, {
		key: 'ArrowDown',
		keyCode: 40,
	} );
}

/**
 * Workaround to trigger an Enter keypress event.
 *
 * @todo Remove this workaround in favor of userEvent.keyboard() or userEvent.type().
 *
 * For some reason, this doesn't work:
 *
 * ```
 * await user.keyboard( '[Enter]' );
 * ```
 *
 * because the event sent has a `keyCode` of `0`.
 *
 * @param element Element to trigger the event on.
 */
function triggerEnter( element: Element ) {
	fireEvent.keyDown( element, {
		key: 'Enter',
		keyCode: 13,
	} );
}

describe( 'Basic rendering', () => {
	it( 'should render', () => {
		render( <LinkControl /> );

		// Search Input UI.
		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		expect( searchInput ).toBeVisible();
	} );

	it( 'should have aria-owns attribute to follow the ARIA 1.0 pattern', () => {
		render( <LinkControl /> );

		// Search Input UI.
		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		expect( searchInput ).toBeVisible();
		// Make sure we use the ARIA 1.0 pattern with aria-owns.
		// See https://github.com/WordPress/gutenberg/issues/47147
		expect( searchInput ).not.toHaveAttribute( 'aria-controls' );
		expect( searchInput ).toHaveAttribute( 'aria-owns' );
	} );

	it( 'should have aria-selected attribute only on the highlighted item', async () => {
		const user = userEvent.setup();

		let resolver: ( ( value?: unknown ) => void ) | undefined;
		mockFetchSearchSuggestions.mockImplementation(
			() =>
				new Promise( ( resolve ) => {
					resolver = resolve;
				} )
		);

		render( <LinkControl /> );

		// Search Input UI.
		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Simulate searching for a term.
		await user.type( searchInput, 'Hello' );

		// Wait for the spinner SVG icon to be rendered.
		expect( await screen.findByRole( 'presentation' ) ).toBeVisible();
		// Check the suggestions list is not rendered yet.
		expect( screen.queryByRole( 'listbox' ) ).not.toBeInTheDocument();

		// Make the search suggestions fetch return a response.
		resolver!( fauxEntitySuggestions );

		const resultsList = await screen.findByRole( 'listbox', {
			name: 'Search results for "Hello"',
		} );

		// Check the suggestions list is rendered.
		expect( resultsList ).toBeVisible();
		// Check the spinner SVG icon is not rendered any longer.
		expect( screen.queryByRole( 'presentation' ) ).not.toBeInTheDocument();

		const searchResultElements =
			within( resultsList ).getAllByRole( 'option' );

		expect( searchResultElements ).toHaveLength(
			fauxEntitySuggestions.length
		);

		// Step down into the search results, highlighting the first result item.
		triggerArrowDown( searchInput );

		const firstSearchSuggestion = searchResultElements[ 0 ];
		const secondSearchSuggestion = searchResultElements[ 1 ];

		let selectedSearchResultElement = screen.getByRole( 'option', {
			selected: true,
		} );

		// We should have highlighted the first item using the keyboard.
		expect( selectedSearchResultElement ).toEqual( firstSearchSuggestion );

		// Check the aria-selected attribute is set only on the highlighted item.
		expect( firstSearchSuggestion ).toHaveAttribute(
			'aria-selected',
			'true'
		);
		// Check the aria-selected attribute is omitted on the non-highlighted items.
		expect( secondSearchSuggestion ).not.toHaveAttribute( 'aria-selected' );

		// Step down into the search results, highlighting the second result item.
		triggerArrowDown( searchInput );

		selectedSearchResultElement = screen.getByRole( 'option', {
			selected: true,
		} );

		// We should have highlighted the first item using the keyboard.
		expect( selectedSearchResultElement ).toEqual( secondSearchSuggestion );

		// Check the aria-selected attribute is omitted on non-highlighted items.
		expect( firstSearchSuggestion ).not.toHaveAttribute( 'aria-selected' );
		// Check the aria-selected attribute is set only on the highlighted item.
		expect( secondSearchSuggestion ).toHaveAttribute(
			'aria-selected',
			'true'
		);

		// Step up into the search results, highlighting the first result item.
		triggerArrowUp( searchInput );

		selectedSearchResultElement = screen.getByRole( 'option', {
			selected: true,
		} );

		// We should be back to highlighting the first search result again.
		expect( selectedSearchResultElement ).toEqual( firstSearchSuggestion );

		// Check the aria-selected attribute is set only on the highlighted item.
		expect( firstSearchSuggestion ).toHaveAttribute(
			'aria-selected',
			'true'
		);
		// Check the aria-selected attribute is omitted on non-highlighted items.
		expect( secondSearchSuggestion ).not.toHaveAttribute( 'aria-selected' );
	} );

	it( 'should not render protocol in links', async () => {
		const user = userEvent.setup();
		mockFetchSearchSuggestions.mockImplementation( () =>
			Promise.resolve( [
				{
					id: uniqueId(),
					title: 'Hello Page',
					type: 'Page',
					info: '2 days ago',
					url: `http://example.com/?p=${ uniqueId() }`,
				},
				{
					id: uniqueId(),
					title: 'Hello Post',
					type: 'Post',
					info: '19 days ago',
					url: `https://example.com/${ uniqueId() }`,
				},
			] )
		);

		const searchTerm = 'Hello';

		render( <LinkControl /> );

		// Search Input UI.
		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Simulate searching for a term.
		await user.type( searchInput, searchTerm );

		expect( screen.queryByText( '://' ) ).not.toBeInTheDocument();
	} );

	describe( 'forceIsEditingLink', () => {
		it( 'undefined', () => {
			render( <LinkControl value={ { url: 'https://example.com' } } /> );

			expect(
				screen.queryByRole( 'combobox', { name: 'Search or type URL' } )
			).not.toBeInTheDocument();
		} );

		it( 'true', () => {
			render(
				<LinkControl
					value={ { url: 'https://example.com' } }
					forceIsEditingLink
				/>
			);

			expect(
				screen.getByRole( 'combobox', { name: 'Search or type URL' } )
			).toBeVisible();
		} );

		it( 'false', async () => {
			const user = userEvent.setup();
			const { rerender } = render(
				<LinkControl value={ { url: 'https://example.com' } } />
			);

			// Click the "Edit" button to trigger into the editing mode.
			const editButton = screen.queryByRole( 'button', {
				name: 'Edit link',
			} );

			await user.click( editButton! );

			expect(
				screen.getByRole( 'combobox', { name: 'Search or type URL' } )
			).toBeVisible();

			// If passed `forceIsEditingLink` of `false` while editing, should
			// forcefully reset to the preview state.
			rerender(
				<LinkControl
					value={ { url: 'https://example.com' } }
					forceIsEditingLink={ false }
				/>
			);

			expect(
				screen.queryByRole( 'combobox', { name: 'Search or type URL' } )
			).not.toBeInTheDocument();
		} );

		it( 'should display human friendly error message if value URL prop is empty when component is forced into no-editing (preview) mode', async () => {
			// Why do we need this test?
			// Occasionally `forceIsEditingLink` is set explicitly to `false` which causes the Link UI to render
			// it's preview even if the `value` has no URL.
			// for an example of this see the usage in the following file whereby forceIsEditingLink is used to start/stop editing mode:
			// https://github.com/WordPress/gutenberg/blob/fa5728771df7cdc86369f7157d6aa763649937a7/packages/format-library/src/link/inline.js#L151.
			// see also: https://github.com/WordPress/gutenberg/issues/17972.

			const valueWithEmptyURL = {
				url: '',
				id: 123,
				type: 'post',
			};

			render(
				<LinkControl
					value={ valueWithEmptyURL }
					forceIsEditingLink={ false }
				/>
			);

			const linkPreview = screen.getByRole( 'group', {
				name: 'Manage link',
			} );

			const isPreviewError = linkPreview.classList.contains( 'is-error' );
			expect( isPreviewError ).toBe( true );

			expect( screen.queryByText( 'Link is empty' ) ).toBeVisible();
		} );
	} );

	describe( 'Unlinking', () => {
		it( 'should not show "Unlink" button if no onRemove handler is provided', () => {
			render( <LinkControl value={ { url: 'https://example.com' } } /> );

			const unLinkButton = screen.queryByRole( 'button', {
				name: 'Remove link',
			} );

			expect( unLinkButton ).not.toBeInTheDocument();
		} );

		it( 'should show "Unlink" button if a onRemove handler is provided', async () => {
			const user = userEvent.setup();
			const mockOnRemove = vi.fn();

			render(
				<LinkControl
					value={ { url: 'https://example.com' } }
					onRemove={ mockOnRemove }
				/>
			);

			const unLinkButton = screen.queryByRole( 'button', {
				name: 'Remove link',
			} );
			expect( unLinkButton ).toBeVisible();

			await user.click( unLinkButton! );

			expect( mockOnRemove ).toHaveBeenCalled();
		} );

		it( 'should revert to "editing" mode when onRemove is triggered', async () => {
			const user = userEvent.setup();
			const mockOnRemove = vi.fn();

			render(
				<LinkControl
					value={ { url: 'https://example.com' } }
					onRemove={ mockOnRemove }
				/>
			);

			const unLinkButton = screen.queryByRole( 'button', {
				name: 'Remove link',
			} );
			expect( unLinkButton ).toBeVisible();

			await user.click( unLinkButton! );

			expect( mockOnRemove ).toHaveBeenCalled();

			// Should revert back to editing mode.
			expect(
				screen.getByRole( 'combobox', { name: 'Search or type URL' } )
			).toBeVisible();
		} );
	} );
} );

describe( 'Searching for a link', () => {
	it( 'should display loading UI when input is valid but search results have yet to be returned', async () => {
		const user = userEvent.setup();
		const searchTerm = 'Hello';

		let resolver: ( ( value?: unknown ) => void ) | undefined;
		mockFetchSearchSuggestions.mockImplementation(
			() =>
				new Promise( ( resolve ) => {
					resolver = resolve;
				} )
		);

		render( <LinkControl /> );

		// Search Input UI.
		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Simulate searching for a term.
		await user.type( searchInput, searchTerm );

		expect( await screen.findByRole( 'presentation' ) ).toBeVisible();
		expect( screen.queryByRole( 'listbox' ) ).not.toBeInTheDocument();

		// make the search suggestions fetch return a response
		resolver!( fauxEntitySuggestions );

		expect( await screen.findByRole( 'listbox' ) ).toBeVisible();
		expect( screen.queryByRole( 'presentation' ) ).not.toBeInTheDocument();
	} );

	it.each( [ 'With spaces', 'Uppercase', 'lowercase' ] )(
		'should display only search suggestions (and not URL result type) when current input value (e.g. %s) is not URL-like',
		async ( searchTerm ) => {
			const user = userEvent.setup();
			const firstSuggestion = fauxEntitySuggestions[ 0 ];

			render( <LinkControl /> );

			// Search Input UI.
			const searchInput = screen.getByRole( 'combobox', {
				name: 'Search or type URL',
			} );

			// Simulate searching for a term.
			await user.type( searchInput, searchTerm );

			const searchResultElements = within(
				await screen.findByRole( 'listbox', {
					name: /Search results for.*/,
				} )
			).getAllByRole( 'option' );

			expect( searchResultElements ).toHaveLength(
				fauxEntitySuggestions.length
			);

			expect( searchInput ).toHaveAttribute( 'aria-expanded', 'true' );

			// Check that a search suggestion shows up corresponding to the data.
			expect( searchResultElements[ 0 ] ).toHaveTextContent(
				firstSuggestion.title
			);
			expect( searchResultElements[ 0 ] ).toHaveTextContent(
				getExpectedVisualTypeName( firstSuggestion.type )
			);

			// The fallback URL suggestion should not be shown when input is not URL-like.
			expect(
				searchResultElements[ searchResultElements.length - 1 ]
			).not.toHaveTextContent( 'Press ENTER to add this link' );
		}
	);

	it.each( [
		[ 'https://wordpress.org', 'link' ],
		[ 'http://wordpress.org', 'link' ],
		[ 'www.wordpress.org', 'link' ],
		[ 'wordpress.org', 'link' ],
		[ 'ftp://wordpress.org', 'link' ],
		[ 'mailto:hello@wordpress.org', 'mailto' ],
		[ 'tel:123456789', 'tel' ],
		[ '#internal', 'internal' ],
	] )(
		'should display only URL result when current input value is URL-like (e.g. %s)',
		async ( searchTerm, type ) => {
			const user = userEvent.setup();

			render( <LinkControl /> );

			// Search Input UI.
			const searchInput = screen.getByRole( 'combobox', {
				name: 'Search or type URL',
			} );

			// Simulate searching for a term.
			await user.type( searchInput, searchTerm );

			const searchResultElement = within(
				await screen.findByRole( 'listbox', {
					name: /Search results for.*/,
				} )
			).getByRole( 'option' );

			expect( searchResultElement ).toBeInTheDocument();

			// Should only be the `URL` suggestion.
			expect( searchInput ).toHaveAttribute( 'aria-expanded', 'true' );

			expect( searchResultElement ).toHaveTextContent( searchTerm );
			expect( searchResultElement ).toHaveTextContent( type );
			expect( searchResultElement ).toHaveTextContent(
				'Press ENTER to add this link'
			);
		}
	);

	it( 'should trim search term', async () => {
		const user = userEvent.setup();
		const searchTerm = '   Hello    ';

		render( <LinkControl /> );

		// Search Input UI.
		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Simulate searching for a term.
		await user.type( searchInput, searchTerm );

		const searchResults = await screen.findByRole( 'listbox', {
			name: /Search results for.*/,
		} );

		const searchResultTextHighlightElements = within( searchResults )
			.getAllByRole( 'option' )
			// TODO: Change to `getByRole( 'mark' )` when officially supported by
			// WAI-ARIA 1.3 - see https://w3c.github.io/aria/#mark
			// eslint-disable-next-line testing-library/no-node-access
			.map( ( searchResult ) => searchResult.querySelector( 'mark' ) )
			.flat()
			.filter( Boolean );

		expect( searchResultTextHighlightElements ).toHaveLength( 3 );

		// Make sure there are no `mark` elements which contain anything other
		// than the trimmed search term (ie: no whitespace).
		expect(
			searchResultTextHighlightElements.every(
				( mark ) => mark!.innerHTML === 'Hello'
			)
		).toBe( true );

		// Implementation detail test to ensure that the fetch handler is called
		// with the trimmed search value. We do this because we are mocking out
		// the fetch handler in our test so we need to assert it would be called
		// correctly in a real world scenario.
		expect( mockFetchSearchSuggestions ).toHaveBeenCalledWith(
			'Hello',
			expect.anything()
		);
	} );

	it( 'should not call search handler when showSuggestions is false', async () => {
		const user = userEvent.setup();
		render( <LinkControl showSuggestions={ false } /> );

		// Search Input UI.
		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Simulate searching for a term.
		await user.type( searchInput, 'anything' );

		const searchResultsField = screen.queryByRole( 'listbox' );

		expect( searchResultsField ).not.toBeInTheDocument();
		expect( mockFetchSearchSuggestions ).not.toHaveBeenCalled();
	} );

	it( 'should not display a URL suggestion when input is not likely to be a URL.', async () => {
		const searchTerm = 'unlikelytobeaURL';
		const user = userEvent.setup();
		render( <LinkControl /> );

		// Search Input UI.
		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Simulate searching for a term.
		await user.type( searchInput, searchTerm );

		const searchResultElements = within(
			await screen.findByRole( 'listbox', {
				name: /Search results for.*/,
			} )
		).getAllByRole( 'option' );

		const lastSearchResultItem =
			searchResultElements[ searchResultElements.length - 1 ];

		// We should see a search result for each of the expect search suggestions.
		expect( searchResultElements ).toHaveLength(
			fauxEntitySuggestions.length
		);

		// The URL search suggestion should not exist.
		expect( lastSearchResultItem ).not.toHaveTextContent(
			'Press ENTER to add this link'
		);
	} );

	it( 'should not display a URL suggestion as a default fallback when noURLSuggestion is passed.', async () => {
		const user = userEvent.setup();
		render( <LinkControl noURLSuggestion /> );

		// Search Input UI.
		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Simulate searching for a term.
		await user.type( searchInput, 'couldbeurlorentitysearchterm' );

		const searchResultElements = within(
			await screen.findByRole( 'listbox', {
				name: /Search results for.*/,
			} )
		).getAllByRole( 'option' );

		// We should see a search result for each of the expect search suggestions and nothing else.
		expect( searchResultElements ).toHaveLength(
			fauxEntitySuggestions.length
		);
	} );
} );

describe( 'Manual link entry', () => {
	it.each( [
		[ 'https://make.wordpress.org' ], // Explicit https.
		[ 'http://make.wordpress.org' ], // Explicit http.
		[ 'www.wordpress.org' ], // Usage of "www".
	] )(
		'should display a single suggestion result when the current input value is URL-like (eg: %s)',
		async ( searchTerm ) => {
			const user = userEvent.setup();
			render( <LinkControl /> );

			// Search Input UI.
			const searchInput = screen.getByRole( 'combobox', {
				name: 'Search or type URL',
			} );

			// Simulate searching for a term.
			await user.type( searchInput, searchTerm );

			const searchResultElements = within(
				await screen.findByRole( 'listbox', {
					name: /Search results for.*/,
				} )
			).getByRole( 'option' );

			expect( searchResultElements ).toBeVisible();
			expect( searchResultElements ).toHaveTextContent( searchTerm );
			expect( searchResultElements ).toHaveTextContent(
				'Press ENTER to add this link'
			);
		}
	);

	describe( 'Handling of empty values', () => {
		const testTable = [
			[ 'containing only spaces', '        ' ],
			[ 'containing only tabs', '[Tab]' ],
			[ 'from strings with no length', '' ],
		];

		it.each( testTable )(
			'should not allow creation of links %s when using the keyboard',
			async ( _desc, searchString ) => {
				const user = userEvent.setup();

				render( <LinkControl /> );

				// Search Input UI.
				const searchInput = screen.getByRole( 'combobox', {
					name: 'Search or type URL',
				} );

				if ( searchString.length ) {
					// Simulate searching for a term.
					await user.type( searchInput, searchString );
				} else {
					// Simulate clearing the search term.
					await user.clear( searchInput );
				}

				// Attempt to submit the empty search value in the input.
				await user.keyboard( '[Enter]' );

				// Verify the UI hasn't allowed submission because
				// the search input is still visible.
				expect( searchInput ).toBeVisible();
			}
		);

		it.each( testTable )(
			'should not allow editing of links to a new link %s via the UI "submit" button',
			async ( _desc, searchString ) => {
				const user = userEvent.setup();

				render(
					<LinkControl
						value={ fauxEntitySuggestions[ 0 ] }
						forceIsEditingLink
					/>
				);

				// Search Input UI.
				const searchInput = screen.getByRole( 'combobox', {
					name: 'Search or type URL',
				} );

				// Remove the existing link.
				await user.clear( searchInput );

				if ( searchString.length ) {
					await user.type( searchInput, searchString );
				} else {
					// Simulate clearing the search term.
					await user.clear( searchInput );
				}

				const submitButton = screen.queryByRole( 'button', {
					name: 'Apply',
				} );

				// Verify the submission UI is disabled.
				expect( submitButton ).toBeVisible();
				expect( submitButton ).toHaveAttribute(
					'aria-disabled',
					'true'
				);

				// Attempt to submit the empty search value in the input.
				await user.click( submitButton! );

				// Verify the UI hasn't allowed submission because
				// the search input is still visible.
				expect( searchInput ).toBeVisible();
			}
		);
	} );

	describe( 'Handling cancellation', () => {
		it( 'should not show cancellation button during link creation', async () => {
			const mockOnRemove = vi.fn();

			render( <LinkControl onRemove={ mockOnRemove } /> );

			const cancelButton = screen.queryByRole( 'button', {
				name: 'Cancel',
			} );

			expect( cancelButton ).not.toBeInTheDocument();
		} );

		it( 'should allow cancellation of the link editing process and reset any entered values', async () => {
			const user = userEvent.setup();
			const initialLink = fauxEntitySuggestions[ 0 ];

			const LinkControlConsumer = () => {
				const [ link, setLink ] =
					useState< LinkControlValue >( initialLink );

				return (
					<LinkControl
						value={ link }
						onChange={ ( suggestion ) => {
							setLink( suggestion );
						} }
						hasTextControl
					/>
				);
			};

			render( <LinkControlConsumer /> );

			let linkPreview = screen.getByRole( 'group', {
				name: 'Manage link',
			} );

			expect( linkPreview ).toBeInTheDocument();

			// Click the "Edit" button to trigger into the editing mode.
			let editButton = screen.queryByRole( 'button', {
				name: 'Edit link',
			} );

			await user.click( editButton! );

			await toggleSettingsDrawer( user );

			let searchInput = screen.getByRole( 'combobox', {
				name: 'Link',
			} );

			let textInput = screen.getByRole( 'textbox', {
				name: 'Text',
			} );

			// Make a change to the search input.
			await user.type( searchInput, 'This URL value was changed!' );

			// Make a change to the text input.
			await user.type( textInput, 'This text value was changed!' );

			const cancelButton = screen.queryByRole( 'button', {
				name: 'Cancel',
			} );

			// Cancel the editing process.
			await user.click( cancelButton! );

			linkPreview = screen.getByRole( 'group', {
				name: 'Manage link',
			} );

			expect( linkPreview ).toBeInTheDocument();

			// Re-query the edit button as it's been replaced.
			editButton = screen.queryByRole( 'button', {
				name: 'Edit link',
			} );

			await user.click( editButton! );

			await toggleSettingsDrawer( user );

			// Re-query the inputs as they have been replaced.
			searchInput = screen.getByRole( 'combobox', {
				name: 'Link',
			} );

			textInput = screen.getByRole( 'textbox', {
				name: 'Text',
			} );

			// Expect to see the original link values and **not** the changed values.
			expect( searchInput ).toHaveValue( initialLink.url );
			expect( textInput ).toHaveValue(
				// @ts-expect-error The fixture has no `text`, so this expects no value.
				initialLink.text
			);
		} );

		it( 'should call onCancel callback when cancelling if provided', async () => {
			const user = userEvent.setup();
			const mockOnCancel = vi.fn();

			render(
				<LinkControl
					value={ fauxEntitySuggestions[ 0 ] }
					onCancel={ mockOnCancel }
					forceIsEditingLink
				/>
			);

			const cancelButton = screen.queryByRole( 'button', {
				name: 'Cancel',
			} );

			await user.click( cancelButton! );

			// Verify the consumer can handle the cancellation.
			expect( mockOnCancel ).toHaveBeenCalled();
		} );
	} );

	describe( 'Alternative link protocols and formats', () => {
		it.each( [
			[ 'mailto:example123456@wordpress.org', 'mailto' ],
			[ 'tel:example123456@wordpress.org', 'tel' ],
			[ '#internal-anchor', 'internal' ],
		] )(
			'should recognise "%s" as a %s link and handle as manual entry by displaying a single suggestion',
			async ( searchTerm, searchType ) => {
				const user = userEvent.setup();
				render( <LinkControl /> );

				// Search Input UI.
				const searchInput = screen.getByRole( 'combobox', {
					name: 'Search or type URL',
				} );

				// Simulate searching for a term.
				await user.type( searchInput, searchTerm );

				const searchResultElements = within(
					await screen.findByRole( 'listbox', {
						name: /Search results for.*/,
					} )
				).getByRole( 'option' );

				expect( searchResultElements ).toBeVisible();
				expect( searchResultElements ).toHaveTextContent( searchTerm );
				expect( searchResultElements ).toHaveTextContent( searchType );
				expect( searchResultElements ).toHaveTextContent(
					'Press ENTER to add this link'
				);
			}
		);
	} );
} );

describe( 'Link submission', () => {
	it( 'should show a submit button when creating a link', async () => {
		const user = userEvent.setup();

		const LinkControlConsumer = () => {
			const [ link, setLink ] = useState( {} );

			return <LinkControl value={ link } onChange={ setLink } />;
		};

		render( <LinkControlConsumer /> );

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		const submitButton = screen.getByRole( 'button', {
			name: 'Apply',
		} );

		expect( submitButton ).toBeVisible();
		expect( submitButton ).toHaveAttribute( 'aria-disabled', 'true' );

		// Click the button and check it's not possible to prematurely submit the link.
		await user.click( submitButton );

		expect( searchInput ).toBeVisible();
		expect( submitButton ).toBeVisible();

		await user.type( searchInput, 'https://wordpress.org' );

		expect( submitButton ).toHaveAttribute( 'aria-disabled', 'false' );
	} );

	it( 'should show a submit button when editing a link', async () => {
		const user = userEvent.setup();

		const LinkControlConsumer = () => {
			const [ link, setLink ] = useState< LinkControlValue >(
				fauxEntitySuggestions[ 0 ]
			);

			return (
				<LinkControl
					forceIsEditingLink
					value={ link }
					onChange={ setLink }
				/>
			);
		};

		render( <LinkControlConsumer /> );

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		const editSubmitButton = screen.getByRole( 'button', {
			name: 'Apply',
		} );

		// Only the visible-text Apply button for editing should exist; the ↵
		// icon button for "creation" of links (named via aria-label) shouldn't.
		expect( editSubmitButton ).toHaveTextContent( 'Apply' );
		expect( editSubmitButton ).not.toHaveAttribute( 'aria-label' );
		expect( editSubmitButton ).toBeVisible();
		expect( editSubmitButton ).toHaveAttribute( 'aria-disabled', 'true' );

		// Click the button and check it's not possible to prematurely submit the link.
		await user.click( editSubmitButton );

		expect( searchInput ).toBeVisible();
		expect( editSubmitButton ).toBeVisible();

		await user.type( searchInput, '#appendtolinktext' );

		// As typing triggers the search handler, we need to wait for the
		// search results to be returned. We can use the presence of the
		// search results listbox as a proxy for this.
		expect( await screen.findByRole( 'listbox' ) ).toBeVisible();

		expect( editSubmitButton ).toHaveAttribute( 'aria-disabled', 'false' );
	} );

	it( 'should disable Apply button when URL is cleared', async () => {
		const user = userEvent.setup();
		const mockOnChange = vi.fn();

		const existingLink = { url: 'https://example.com', title: 'Example' };
		render(
			<LinkControl
				value={ existingLink }
				forceIsEditingLink
				onChange={ mockOnChange }
			/>
		);

		const searchInput = screen.getByRole( 'combobox' );
		// Clear the input
		await user.clear( searchInput );

		// Apply button should be disabled when input is empty
		const submitButton = screen.getByRole( 'button', { name: 'Apply' } );
		expect( submitButton ).toHaveAttribute( 'aria-disabled', 'true' );

		// onChange should not be called
		expect( mockOnChange ).not.toHaveBeenCalled();
	} );
} );

describe( 'Default search suggestions', () => {
	it( 'should display a list of initial search suggestions when there is no search value or suggestions', async () => {
		render( <LinkControl showInitialSuggestions /> );

		expect(
			await screen.findByRole( 'listbox', {
				name: 'Suggestions',
			} )
		).toBeVisible();

		// Verify input has no value has default suggestions should only show
		// when this does not have a value.
		// Search Input UI.
		expect(
			screen.getByRole( 'combobox', { name: 'Search or type URL' } )
		).toHaveValue( '' );

		// Ensure only called once as a guard against potential infinite
		// re-render loop within `componentDidUpdate` calling `updateSuggestions`
		// which has calls to `setState` within it.
		expect( mockFetchSearchSuggestions ).toHaveBeenCalledTimes( 1 );

		// Verify the search results already display the initial suggestions.
		// `LinkControl` internally always limits the number of initial suggestions to 3.
		expect( screen.queryAllByRole( 'option' ) ).toHaveLength( 3 );
	} );

	it( 'should not display initial suggestions when input value is present', async () => {
		const user = userEvent.setup();

		// Render with an initial value an ensure that no initial suggestions are shown.
		const initialValue = fauxEntitySuggestions[ 0 ];
		render( <LinkControl showInitialSuggestions value={ initialValue } /> );

		// Click the "Edit/Change" button and check initial suggestions are not
		// shown.
		const currentLinkUI = screen.getByRole( 'group', {
			name: 'Manage link',
		} );
		const currentLinkBtn = within( currentLinkUI ).getByRole( 'button', {
			name: 'Edit link',
		} );
		await user.click( currentLinkBtn );

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Search input is set to the URL value.
		expect( searchInput ).toHaveValue( initialValue.url );

		// Ensure no initial suggestions are shown.
		expect(
			screen.queryByRole( 'listbox', {
				name: /Search results for.*/,
			} )
		).not.toBeInTheDocument();

		expect( mockFetchSearchSuggestions ).not.toHaveBeenCalled();
	} );

	it( 'should display initial suggestions when input value is manually deleted', async () => {
		const user = userEvent.setup();
		const searchTerm = 'Hello world';

		render( <LinkControl showInitialSuggestions /> );

		// Search Input UI.
		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Simulate searching for a term.
		await user.type( searchInput, searchTerm );

		expect( searchInput ).toHaveValue( searchTerm );

		const searchResultsList = await screen.findByRole( 'listbox', {
			name: /Search results for.*/,
		} );

		expect( searchResultsList ).toBeVisible();

		expect(
			within( searchResultsList ).getAllByRole( 'option' )
		).toHaveLength( 4 );

		// Delete the text.
		await userEvent.clear( searchInput );

		// Check the input is empty now.
		expect( searchInput ).toHaveValue( '' );

		const initialResultsList = await screen.findByRole( 'listbox', {
			name: 'Suggestions',
		} );

		expect(
			within( initialResultsList ).getAllByRole( 'option' )
		).toHaveLength( 3 );
	} );

	it( 'should not display initial suggestions when there are no recently updated pages/posts', async () => {
		// Force API returning empty results for recently updated Pages.
		mockFetchSearchSuggestions.mockImplementation( async () => [] );

		render( <LinkControl showInitialSuggestions /> );

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		const searchResultsField = screen.queryByRole( 'listbox', {
			name: 'Suggestions',
		} );

		expect( searchResultsField ).not.toBeInTheDocument();

		expect( searchInput ).toHaveAttribute( 'aria-expanded', 'false' );
	} );
} );

describe( 'Creating Entities (eg: Posts, Pages)', () => {
	const noResults: LinkControlSuggestion[] = [];
	beforeEach( () => {
		// Force returning empty results for existing Pages. Doing this means that the only item
		// shown should be "Create Page" suggestion because there will be no search suggestions
		// and our input does not conform to a direct entry schema (eg: a URL).
		mockFetchSearchSuggestions.mockImplementation( () =>
			Promise.resolve( noResults )
		);
	} );
	it.each( [
		[ 'HelloWorld', 'without spaces' ],
		[ 'Hello World', 'with spaces' ],
	] )(
		'should allow creating a link for a valid Entity title "%s" (%s)',
		async ( entityNameText ) => {
			const user = userEvent.setup();
			let resolver: ( ( value?: unknown ) => void ) | undefined;
			const createSuggestion = ( title: string ) =>
				new Promise< LinkControlSuggestion >( ( resolve ) => {
					resolver = () =>
						resolve( {
							title,
							id: 123,
							url: '/?p=123',
							type: 'page',
						} );
				} );

			const LinkControlConsumer = () => {
				const [ link, setLink ] = useState< LinkControlValue | null >(
					null
				);

				return (
					<LinkControl
						// @ts-expect-error `null` stands for no link yet.
						value={ link }
						onChange={ ( suggestion ) => {
							setLink( suggestion );
						} }
						createSuggestion={ createSuggestion }
					/>
				);
			};

			render( <LinkControlConsumer /> );

			// Search Input UI.
			const searchInput = screen.getByRole( 'combobox', {
				name: 'Search or type URL',
			} );

			// Simulate searching for a term.
			await user.type( searchInput, entityNameText );

			const searchResults = await screen.findByRole( 'listbox', {
				name: /Search results for.*/,
			} );

			const createButton = within( searchResults ).getByRole( 'option', {
				name: /^Create:/,
			} );

			expect( createButton ).toBeVisible();
			expect( createButton ).toHaveTextContent( entityNameText );

			// No need to wait in this test because we control the Promise
			// resolution manually via the `resolver` reference.
			await user.click( createButton );

			// Check for loading indicator.
			const loadingIndicator = screen.getByText( 'Creating…' );
			const currentLinkLabel = screen.queryByRole( 'group', {
				name: 'Manage link',
			} );

			expect( currentLinkLabel ).not.toBeInTheDocument();
			expect( loadingIndicator ).toBeVisible();
			expect( loadingIndicator ).toHaveClass(
				'block-editor-link-control__loading'
			);

			// Resolve the `createSuggestion` promise.
			resolver!();

			const currentLink = await screen.findByRole( 'group', {
				name: 'Manage link',
			} );

			expect( currentLink ).toHaveTextContent( entityNameText );
			expect( currentLink ).toHaveTextContent( '/?p=123' );
		}
	);

	it( 'should allow createSuggestion prop to return a non-Promise value', async () => {
		const user = userEvent.setup();
		const LinkControlConsumer = () => {
			const [ link, setLink ] = useState< LinkControlValue | null >(
				null
			);

			return (
				<LinkControl
					// @ts-expect-error `null` stands for no link yet.
					value={ link }
					onChange={ ( suggestion ) => {
						setLink( suggestion );
					} }
					createSuggestion={ ( title ) => ( {
						title,
						id: 123,
						url: '/?p=123',
						type: 'page',
					} ) }
				/>
			);
		};

		render( <LinkControlConsumer /> );

		// Search Input UI.
		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Simulate searching for a term.
		await user.type( searchInput, 'Some new page to create' );

		const searchResults = await screen.findByRole( 'listbox', {
			name: /Search results for.*/,
		} );

		const createButton = within( searchResults ).getByRole( 'option', {
			name: /^Create:/,
		} );

		await user.click( createButton );

		const currentLink = screen.getByRole( 'group', {
			name: 'Manage link',
		} );

		expect( currentLink ).toHaveTextContent( 'Some new page to create' );
		expect( currentLink ).toHaveTextContent( '/?p=123' );
	} );

	it( 'should allow creation of entities via the keyboard', async () => {
		const user = userEvent.setup();
		const entityNameText = 'A new page to be created';

		const LinkControlConsumer = () => {
			const [ link, setLink ] = useState< LinkControlValue | null >(
				null
			);

			return (
				<LinkControl
					// @ts-expect-error `null` stands for no link yet.
					value={ link }
					onChange={ ( suggestion ) => {
						setLink( suggestion );
					} }
					createSuggestion={ ( title ) =>
						Promise.resolve( {
							title,
							id: 123,
							url: '/?p=123',
							type: 'page',
						} )
					}
				/>
			);
		};

		render( <LinkControlConsumer /> );

		// Search Input UI.
		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Simulate searching for a term.
		await user.type( searchInput, entityNameText );

		const searchResults = await screen.findByRole( 'listbox', {
			name: /Search results for.*/,
		} );

		// Step down into the search results, selecting the first result item.
		triggerArrowDown( searchInput );

		// Check that the create button is in the results and that it's selected
		const createButton = within( searchResults ).getByRole( 'option', {
			name: /^Create:/,
			selected: true,
		} );
		expect( createButton ).toBeVisible();

		expect( searchInput ).toHaveFocus();
		triggerEnter( searchInput );

		expect(
			await screen.findByRole( 'group', {
				name: 'Manage link',
			} )
		).toHaveTextContent( entityNameText );
	} );

	it( 'should allow customisation of button text', async () => {
		const user = userEvent.setup();
		const entityNameText = 'A new page to be created';

		const LinkControlConsumer = () => {
			return (
				<LinkControl
					// @ts-expect-error Only the presence of a handler matters here.
					createSuggestion={ () => {} }
					createSuggestionButtonText="Custom suggestion text"
				/>
			);
		};

		render( <LinkControlConsumer /> );

		// Search Input UI.
		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Simulate searching for a term.
		await user.type( searchInput, entityNameText );

		const searchResults = await screen.findByRole( 'listbox', {
			name: /Search results for.*/,
		} );

		const createButton = within( searchResults ).getByRole( 'option', {
			name: /Custom suggestion text/,
		} );

		expect( createButton ).toBeVisible();
	} );

	describe( 'Do not show create option', () => {
		it.each( [ [ undefined ], [ null ], [ false ] ] )(
			'should not show not show an option to create an entity when "createSuggestion" handler is %s',
			async ( handler ) => {
				render(
					<LinkControl
						// @ts-expect-error Covers falsy handlers other than `undefined`.
						createSuggestion={ handler }
					/>
				);

				// Search Input UI.
				const searchInput = screen.getByRole( 'combobox', {
					name: 'Search or type URL',
				} );

				const searchResultsField = screen.queryByRole( 'listbox' );

				// Verify input has no value.
				expect( searchInput ).toHaveValue( '' );
				expect( searchResultsField ).not.toBeInTheDocument(); // Shouldn't exist!
			}
		);

		it( 'should not show an option to create an entity when input is empty', async () => {
			render(
				<LinkControl
					showInitialSuggestions // Should show even if we're not showing initial suggestions.
					createSuggestion={ vi.fn() }
				/>
			);

			// Search Input UI.
			const searchInput = screen.getByRole( 'combobox', {
				name: 'Search or type URL',
			} );

			const searchResultsField = screen.queryByRole( 'listbox' );

			// Verify input has no value.
			expect( searchInput ).toHaveValue( '' );
			expect( searchResultsField ).not.toBeInTheDocument(); // Shouldn't exist!
		} );

		it.each( [
			'https://wordpress.org',
			'www.wordpress.org',
			'mailto:example123456@wordpress.org',
			'tel:example123456@wordpress.org',
			'#internal-anchor',
		] )(
			'should not show option to "Create Page" when text is a form of direct entry (eg: %s)',
			async ( inputText ) => {
				const user = userEvent.setup();
				render( <LinkControl createSuggestion={ vi.fn() } /> );

				// Search Input UI.
				const searchInput = screen.getByRole( 'combobox', {
					name: 'Search or type URL',
				} );

				// Simulate searching for a term.
				await user.type( searchInput, inputText );

				const searchResults = await screen.findByRole( 'listbox', {
					name: /Search results for.*/,
				} );

				const createButton = within( searchResults ).queryByRole(
					'option',
					{ name: /New page/ }
				);
				expect( createButton ).not.toBeInTheDocument(); // Shouldn't exist!
			}
		);
	} );

	describe( 'Error handling', () => {
		it( 'should display human-friendly, perceivable error notice and re-show create button and search input if page creation request fails', async () => {
			const user = userEvent.setup();
			const searchText = 'This page to be created';
			let searchInput;

			const throwsError = () => {
				throw new Error( 'API response returned invalid entity.' ); // This can be any error and msg.
			};

			const createSuggestion = () => Promise.reject( throwsError() );

			render( <LinkControl createSuggestion={ createSuggestion } /> );

			// Search Input UI.
			searchInput = screen.getByRole( 'combobox', {
				name: 'Search or type URL',
			} );

			// Simulate searching for a term.
			await user.type( searchInput, searchText );

			const searchResults = await screen.findByRole( 'listbox', {
				name: /Search results for.*/,
			} );

			const createButton = within( searchResults ).getByRole( 'option', {
				name: /^Create:/,
			} );

			await user.click( createButton );

			// Wait for the error message to appear after the async operation fails
			const errorNotice = await screen.findByText(
				'API response returned invalid entity.'
			);

			// Catch the error in the test to avoid test failures.
			expect( throwsError ).toThrow( Error );

			searchInput = screen.getByRole( 'combobox', {
				name: 'Search or type URL',
			} );

			// Check human readable error notice is perceivable.
			expect( errorNotice ).toBeVisible();
			// eslint-disable-next-line testing-library/no-node-access
			expect( errorNotice.parentElement ).toHaveClass(
				'block-editor-link-control__search-error'
			);

			// Verify input is repopulated with original search text.
			expect( searchInput ).toBeVisible();
			expect( searchInput ).toHaveValue( searchText );
		} );
	} );
} );

describe( 'Selecting links', () => {
	it( 'should display a selected link corresponding to the provided "currentLink" prop', () => {
		const selectedLink = fauxEntitySuggestions[ 0 ];

		const LinkControlConsumer = () => {
			const [ link ] = useState< LinkControlValue >( selectedLink );

			return <LinkControl value={ link } />;
		};

		render( <LinkControlConsumer /> );

		const currentLink = screen.getByRole( 'group', {
			name: 'Manage link',
		} );
		const currentLinkAnchor = screen.getByRole( 'link', {
			// TODO: jsdom-only name; browsers separate the notice with a space.
			name: `${ selectedLink.title }(opens in a new tab)`,
		} );

		expect( currentLink ).toBeVisible();
		expect(
			screen.queryByRole( 'button', { name: 'Edit link' } )
		).toBeVisible();
		expect( currentLinkAnchor ).toBeVisible();
	} );

	it( 'should hide "selected" link UI and display search UI prepopulated with previously selected link title when "Change" button is clicked', async () => {
		const user = userEvent.setup();
		const selectedLink = fauxEntitySuggestions[ 0 ];

		const LinkControlConsumer = () => {
			const [ link, setLink ] =
				useState< LinkControlValue >( selectedLink );

			return (
				<LinkControl
					value={ link }
					onChange={ ( suggestion ) => setLink( suggestion ) }
				/>
			);
		};

		render( <LinkControlConsumer /> );

		// Required in order to select the button below.
		let currentLinkUI: HTMLElement | null = screen.getByRole( 'group', {
			name: 'Manage link',
		} );
		const currentLinkBtn = within( currentLinkUI ).getByRole( 'button', {
			name: 'Edit link',
		} );

		// Simulate searching for a term.
		await user.click( currentLinkBtn );

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );
		currentLinkUI = screen.queryByRole( 'group', {
			name: 'Manage link',
		} );

		// We should be back to showing the search input.
		expect( searchInput ).toBeVisible();
		expect( searchInput ).toHaveValue( selectedLink.url ); // Prepopulated with previous link's URL.
		expect( currentLinkUI ).not.toBeInTheDocument();
	} );

	describe( 'Selection using mouse click', () => {
		it.each( [
			[ 'entity', 'hello world', fauxEntitySuggestions[ 0 ] ], // Entity search.
			[
				'url',
				'https://www.wordpress.org',
				{
					id: '1',
					title: 'https://www.wordpress.org',
					url: 'https://www.wordpress.org',
					type: 'link',
				},
			], // Url.
		] )(
			'should display a current selected link UI when a %s suggestion for the search "%s" is clicked',
			async ( type, searchTerm, selectedLink ) => {
				const user = userEvent.setup();
				const LinkControlConsumer = () => {
					const [ link, setLink ] = useState< LinkControlValue >();

					return (
						<LinkControl
							value={ link }
							onChange={ ( suggestion ) => setLink( suggestion ) }
						/>
					);
				};

				render( <LinkControlConsumer /> );

				// Search Input UI.
				const searchInput = screen.getByRole( 'combobox', {
					name: 'Search or type URL',
				} );

				// Simulate searching for a term.
				await user.type( searchInput, searchTerm );

				const searchResultElements = within(
					await screen.findByRole( 'listbox', {
						name: /Search results for.*/,
					} )
				).getAllByRole( 'option' );

				const firstSearchSuggestion = searchResultElements[ 0 ];

				// Simulate selecting the first of the search suggestions.
				await user.click( firstSearchSuggestion );

				const currentLinkAnchor = screen.getByRole( 'link', {
					// TODO: jsdom-only name; browsers separate the notice with a space.
					name: `${ selectedLink.title }(opens in a new tab)`,
				} );

				// Check that this suggestion is now shown as selected.
				expect(
					screen.getByRole( 'button', { name: 'Edit link' } )
				).toBeVisible();
				expect( currentLinkAnchor ).toBeVisible();
			}
		);
	} );

	describe( 'Selection using keyboard', () => {
		it( 'should allow selection of initial search results via the keyboard', async () => {
			render( <LinkControl showInitialSuggestions /> );

			expect(
				await screen.findByRole( 'listbox', {
					name: 'Suggestions',
				} )
			).toBeVisible();

			// Search Input UI.
			const searchInput = screen.getByRole( 'combobox', {
				name: 'Search or type URL',
			} );

			// Step down into the search results, highlighting the first result item.
			triggerArrowDown( searchInput );

			const searchResultElements = within(
				screen.getByRole( 'listbox', {
					name: 'Suggestions',
				} )
			).getAllByRole( 'option' );

			const firstSearchSuggestion = searchResultElements[ 0 ];
			const secondSearchSuggestion = searchResultElements[ 1 ];

			let selectedSearchResultElement = screen.getByRole( 'option', {
				selected: true,
			} );

			// We should have highlighted the first item using the keyboard.
			expect( selectedSearchResultElement ).toEqual(
				firstSearchSuggestion
			);

			// Check we can go down again using the down arrow.
			triggerArrowDown( searchInput );

			selectedSearchResultElement = screen.getByRole( 'option', {
				selected: true,
			} );

			// We should have highlighted the first item using the keyboard.
			expect( selectedSearchResultElement ).toEqual(
				secondSearchSuggestion
			);

			// Check we can go back up via up arrow.
			triggerArrowUp( searchInput );

			selectedSearchResultElement = screen.getByRole( 'option', {
				selected: true,
			} );

			// We should be back to highlighting the first search result again.
			expect( selectedSearchResultElement ).toEqual(
				firstSearchSuggestion
			);

			expect( mockFetchSearchSuggestions ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'should not show search results on URL input focus when the URL has not changed', async () => {
			const selectedLink = fauxEntitySuggestions[ 0 ];

			render( <LinkControl value={ selectedLink } forceIsEditingLink /> );

			// focus the search input
			const searchInput = screen.getByRole( 'combobox', {
				name: 'Search or type URL',
			} );

			fireEvent.focus( searchInput );

			// check that the search results are not visible
			expect(
				screen.queryByRole( 'listbox', {
					name: /Search results for.*/,
				} )
			).not.toBeInTheDocument();

			// check that the mock fetch function was not called
			expect( mockFetchSearchSuggestions ).not.toHaveBeenCalled();

			// check that typing in the search input to make the value dirty
			// does trigger search results
			fireEvent.change( searchInput, { target: { value: 'changes' } } );

			expect(
				await screen.findByRole( 'listbox', {
					name: /Search results for.*/,
				} )
			).toBeVisible();

			// check the mock fetch function was called
			expect( mockFetchSearchSuggestions ).toHaveBeenCalledTimes( 1 );
		} );
	} );
} );

describe( 'Addition Settings UI', () => {
	it( 'should hide advanced link settings and toggle when not editing a link', async () => {
		const selectedLink = fauxEntitySuggestions[ 0 ];

		const LinkControlConsumer = () => {
			const [ link ] = useState< LinkControlValue >( selectedLink );

			return <LinkControl value={ link } />;
		};

		render( <LinkControlConsumer /> );

		const settingsToggle = getSettingsDrawerToggle();

		expect( settingsToggle ).not.toBeInTheDocument();
	} );

	it( 'should provides a means to toggle the advanced link settings when editing a link', async () => {
		const selectedLink = fauxEntitySuggestions[ 0 ];

		const LinkControlConsumer = () => {
			const [ link ] = useState< LinkControlValue >( selectedLink );

			return <LinkControl value={ link } forceIsEditingLink />;
		};

		render( <LinkControlConsumer /> );

		const user = userEvent.setup();

		const settingsToggle = getSettingsDrawerToggle();

		expect( settingsToggle ).toHaveAttribute( 'aria-expanded', 'false' );

		expect( settingsToggle ).toBeVisible();

		await user.click( settingsToggle! );

		expect( settingsToggle ).toHaveAttribute( 'aria-expanded', 'true' );

		const newTabSettingInput = screen.getByRole( 'checkbox', {
			name: 'Open in new tab',
		} );

		expect( newTabSettingInput ).toBeVisible();

		await user.click( settingsToggle! );

		expect( settingsToggle ).toHaveAttribute( 'aria-expanded', 'false' );
		expect( newTabSettingInput ).not.toBeVisible();
	} );

	it( 'should display "New Tab" setting (in "off" mode) by default when a link is edited', async () => {
		const selectedLink = fauxEntitySuggestions[ 0 ];
		const expectedSettingText = 'Open in new tab';

		const LinkControlConsumer = () => {
			const [ link ] = useState< LinkControlValue >( selectedLink );

			return <LinkControl value={ link } forceIsEditingLink />;
		};

		render( <LinkControlConsumer /> );

		const user = userEvent.setup();

		await toggleSettingsDrawer( user );

		const newTabSettingLabel = screen.getByText( expectedSettingText );
		expect( newTabSettingLabel ).toBeVisible();

		const newTabSettingInput = screen.getByRole( 'checkbox', {
			name: expectedSettingText,
			checked: false,
		} );

		expect( newTabSettingInput ).toBeVisible();
	} );

	it( 'should display a setting control with correct default state for each of the custom settings provided', async () => {
		const selectedLink = fauxEntitySuggestions[ 0 ];

		const customSettings = [
			{
				id: 'opensInNewTab',
				title: 'Open in new tab',
			},
			{
				id: 'noFollow',
				title: 'No follow',
			},
		];

		const LinkControlConsumer = () => {
			const [ link ] = useState< LinkControlValue >( selectedLink );

			return (
				<LinkControl
					value={ { ...link, newTab: false, noFollow: true } }
					settings={ customSettings }
					forceIsEditingLink
				/>
			);
		};

		render( <LinkControlConsumer /> );

		const user = userEvent.setup();

		await toggleSettingsDrawer( user );

		expect( screen.queryAllByRole( 'checkbox' ) ).toHaveLength( 2 );

		expect(
			screen.getByRole( 'checkbox', {
				name: customSettings[ 0 ].title,
			} )
		).not.toBeChecked();
		expect(
			screen.getByRole( 'checkbox', {
				name: customSettings[ 1 ].title,
			} )
		).toBeChecked();
	} );

	it( 'should require settings changes to be submitted/applied', async () => {
		const user = userEvent.setup();

		const mockOnChange = vi.fn();

		const selectedLink = {
			...fauxEntitySuggestions[ 0 ],
			// Including a setting here helps to assert on a potential bug
			// whereby settings on the suggestion override the current (internal)
			// settings values set by the user in the UI.
			opensInNewTab: false,
		};

		render(
			<LinkControl
				value={ selectedLink }
				forceIsEditingLink
				hasTextControl
				onChange={ mockOnChange }
			/>
		);

		// check that the "Apply" button is disabled by default.
		const submitButton = screen.queryByRole( 'button', {
			name: 'Apply',
		} );

		expect( submitButton ).toHaveAttribute( 'aria-disabled', 'true' );

		await toggleSettingsDrawer( user );

		const opensInNewTabToggle = screen.queryByRole( 'checkbox', {
			name: 'Open in new tab',
		} );

		// toggle the checkbox
		await user.click( opensInNewTabToggle! );

		// Check settings are **not** directly submitted
		// which would trigger the onChange handler.
		expect( mockOnChange ).not.toHaveBeenCalled();

		// Check Apply button is now enabled because changes
		// have been detected.
		expect( submitButton ).toBeEnabled();

		// Submit the changed setting value using the Apply button
		await user.click( submitButton! );

		// Assert the value is updated.
		expect( mockOnChange ).toHaveBeenCalledWith(
			expect.objectContaining( {
				opensInNewTab: true,
			} )
		);
	} );
} );

describe( 'Post types', () => {
	it( 'should display post type in search results of link', async () => {
		const user = userEvent.setup();
		const searchTerm = 'Hello world';

		render( <LinkControl /> );

		// Search Input UI.
		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Simulate searching for a term.
		await user.type( searchInput, searchTerm );

		const searchResultElements = within(
			await screen.findByRole( 'listbox', {
				name: /Search results for.*/,
			} )
		).getAllByRole( 'option' );

		searchResultElements.forEach( ( resultItem, index ) => {
			expect( resultItem ).toHaveTextContent(
				getExpectedVisualTypeName( fauxEntitySuggestions[ index ].type )
			);
		} );
	} );

	it.each( [ 'page', 'post', 'tag', 'post_tag', 'category' ] )(
		'should NOT display post type in search results of %s',
		async ( postType ) => {
			const user = userEvent.setup();
			const searchTerm = 'Hello world';

			render(
				// @ts-expect-error Any query type hides the type, even one core-data does not search.
				<LinkControl suggestionsQuery={ { type: postType } } />
			);

			// Search Input UI.
			const searchInput = screen.getByRole( 'combobox', {
				name: 'Search or type URL',
			} );

			// Simulate searching for a term.
			await user.type( searchInput, searchTerm );

			const searchResultElements = within(
				await screen.findByRole( 'listbox', {
					name: /Search results for.*/,
				} )
			).getAllByRole( 'option' );

			searchResultElements.forEach( ( resultItem, index ) => {
				expect(
					screen.queryByText(
						// @ts-expect-error `queryByText` takes a matcher, not an element.
						resultItem,
						fauxEntitySuggestions[ index ].type
					)
				).not.toBeInTheDocument();
			} );
		}
	);
} );

describe( 'Rich link previews', () => {
	const selectedLink = {
		id: '1',
		title: 'WordPress.org', // Customize this for differentiation in assertions.
		url: 'https://www.wordpress.org',
		type: 'link',
	};

	beforeAll( () => {
		/**
		 * These tests require that we exercise the `fetchRichUrlData` function.
		 * We are therefore overwriting the mock "placeholder" with a true vi mock
		 * which will cause the code under test to execute the code which fetches
		 * rich previews.
		 */
		mockFetchRichUrlData = vi.fn();
	} );

	it( 'should not fetch or display rich previews by default', async () => {
		mockFetchRichUrlData!.mockImplementation( () =>
			Promise.resolve( {
				title: 'Blog Tool, Publishing Platform, and CMS \u2014 WordPress.org',
				icon: 'https://s.w.org/favicon.ico?2',
				description:
					'Open source software which you can use to easily create a beautiful website, blog, or app.',
				image: 'https://s.w.org/images/home/screen-themes.png?3',
			} )
		);

		render( <LinkControl value={ selectedLink } /> );

		const linkPreview = screen.getByRole( 'group', {
			name: 'Manage link',
		} );

		const isRichLinkPreview = linkPreview.classList.contains( 'is-rich' );

		expect( mockFetchRichUrlData ).not.toHaveBeenCalled();
		expect( isRichLinkPreview ).toBe( false );
	} );

	it( 'should display a rich preview when data is available', async () => {
		mockFetchRichUrlData!.mockImplementation( () =>
			Promise.resolve( {
				title: 'Blog Tool, Publishing Platform, and CMS \u2014 WordPress.org',
				icon: 'https://s.w.org/favicon.ico?2',
				description:
					'Open source software which you can use to easily create a beautiful website, blog, or app.',
				image: 'https://s.w.org/images/home/screen-themes.png?3',
			} )
		);

		render( <LinkControl value={ selectedLink } hasRichPreviews /> );

		const linkPreview = screen.getByRole( 'group', {
			name: 'Manage link',
		} );

		await waitFor( () => expect( linkPreview ).toHaveClass( 'is-rich' ) );
	} );

	it( 'should not display placeholders for the image and description if neither is available in the data', async () => {
		mockFetchRichUrlData!.mockImplementation( () =>
			Promise.resolve( {
				title: '',
				icon: 'https://s.w.org/favicon.ico?2',
				description: '',
				image: '',
			} )
		);

		render( <LinkControl value={ selectedLink } hasRichPreviews /> );

		const linkPreview = screen.getByRole( 'group', {
			name: 'Manage link',
		} );

		await waitFor( () => expect( linkPreview ).toHaveClass( 'is-rich' ) );

		// Todo: refactor to use user-facing queries.
		// eslint-disable-next-line testing-library/no-node-access
		const hasRichImagePreview = linkPreview.querySelector(
			'.block-editor-link-control__preview-image'
		);

		// Todo: refactor to use user-facing queries.
		// eslint-disable-next-line testing-library/no-node-access
		const hasRichDescriptionPreview = linkPreview.querySelector(
			'.block-editor-link-control__preview-description'
		);

		expect( hasRichImagePreview ).not.toBeInTheDocument();
		expect( hasRichDescriptionPreview ).not.toBeInTheDocument();
	} );

	it( 'should display a fallback when title is missing from rich data', async () => {
		mockFetchRichUrlData!.mockImplementation( () =>
			Promise.resolve( {
				icon: 'https://s.w.org/favicon.ico?2',
				description:
					'Open source software which you can use to easily create a beautiful website, blog, or app.',
				image: 'https://s.w.org/images/home/screen-themes.png?3',
			} )
		);

		render( <LinkControl value={ selectedLink } hasRichPreviews /> );

		const linkPreview = screen.getByRole( 'group', {
			name: 'Manage link',
		} );

		await waitFor( () => expect( linkPreview ).toHaveClass( 'is-rich' ) );

		const titlePreview = screen.getByText( selectedLink.title );

		// eslint-disable-next-line testing-library/no-node-access
		expect( titlePreview.parentElement!.parentElement ).toHaveClass(
			'block-editor-link-control__preview-title'
		);
	} );

	it( 'should display a fallback when icon is missing from rich data', async () => {
		mockFetchRichUrlData!.mockImplementation( () =>
			Promise.resolve( {
				title: 'Blog Tool, Publishing Platform, and CMS \u2014 WordPress.org',
				description:
					'Open source software which you can use to easily create a beautiful website, blog, or app.',
				image: 'https://s.w.org/images/home/screen-themes.png?3',
			} )
		);

		render( <LinkControl value={ selectedLink } hasRichPreviews /> );

		const linkPreview = screen.getByRole( 'group', {
			name: 'Manage link',
		} );

		await waitFor( () => expect( linkPreview ).toHaveClass( 'is-rich' ) );

		// eslint-disable-next-line testing-library/no-node-access
		const iconPreview = linkPreview.querySelector(
			`.block-editor-link-control__preview-icon`
		);

		// eslint-disable-next-line testing-library/no-node-access
		const fallBackIcon = iconPreview!.querySelector( 'svg' );
		// eslint-disable-next-line testing-library/no-node-access
		const richIcon = iconPreview!.querySelector( 'img' );

		expect( fallBackIcon ).toBeVisible();
		expect( richIcon ).not.toBeInTheDocument();
	} );

	it.each( [ 'image', 'description' ] )(
		'should not display the rich %s when it is missing from the data',
		async ( dataItem ) => {
			mockFetchRichUrlData!.mockImplementation( () => {
				const data: Record< string, string > = {
					title: 'Blog Tool, Publishing Platform, and CMS \u2014 WordPress.org',
					icon: 'https://s.w.org/favicon.ico?2',
					description:
						'Open source software which you can use to easily create a beautiful website, blog, or app.',
					image: 'https://s.w.org/images/home/screen-themes.png?3',
				};
				delete data[ dataItem ];
				return Promise.resolve( data );
			} );

			render( <LinkControl value={ selectedLink } hasRichPreviews /> );

			const linkPreview = screen.getByRole( 'group', {
				name: 'Manage link',
			} );

			await waitFor( () =>
				expect( linkPreview ).toHaveClass( 'is-rich' )
			);

			// eslint-disable-next-line testing-library/no-node-access
			const missingDataItem = linkPreview.querySelector(
				`.block-editor-link-control__preview-${ dataItem }`
			);

			expect( missingDataItem ).not.toBeInTheDocument();
		}
	);

	it.each( [
		[ 'empty', {} ],
		[ 'null', null ],
	] )(
		'should not display a rich preview when data is %s',
		async ( _descriptor, data ) => {
			mockFetchRichUrlData!.mockImplementation( async () => data );

			render( <LinkControl value={ selectedLink } hasRichPreviews /> );

			const linkPreview = screen.getByRole( 'group', {
				name: 'Manage link',
			} );

			expect( linkPreview ).toHaveClass( 'is-fetching' );

			await waitFor( () =>
				expect( linkPreview ).not.toHaveClass( 'is-fetching' )
			);

			expect( linkPreview ).not.toHaveClass( 'is-rich' );
		}
	);

	it( 'should display in loading state when rich data is being fetched', async () => {
		const nonResolvingPromise = () => new Promise( () => {} );

		mockFetchRichUrlData!.mockImplementation( nonResolvingPromise );

		render( <LinkControl value={ selectedLink } hasRichPreviews /> );

		const linkPreview = screen.getByRole( 'group', {
			name: 'Manage link',
		} );

		expect( linkPreview ).toHaveClass( 'is-fetching' );
		expect( linkPreview ).not.toHaveClass( 'is-rich' );
	} );

	it( 'should remove fetching UI indicators and fallback to standard preview if request for rich preview results in an error', async () => {
		const simulateFailedFetch = () => Promise.reject();

		mockFetchRichUrlData!.mockImplementation( simulateFailedFetch );

		render( <LinkControl value={ selectedLink } hasRichPreviews /> );

		const linkPreview = screen.getByRole( 'group', {
			name: 'Manage link',
		} );

		expect( linkPreview ).toHaveClass( 'is-fetching' );

		await waitFor( () =>
			expect( linkPreview ).not.toHaveClass( 'is-fetching' )
		);

		expect( linkPreview ).not.toHaveClass( 'is-rich' );
	} );

	afterAll( () => {
		// Remove the mock to avoid edge cases in other tests.
		mockFetchRichUrlData = undefined;
	} );
} );

describe( 'Controlling link title text', () => {
	const selectedLink = fauxEntitySuggestions[ 0 ];

	it( 'should not show a means to alter the link title text by default', async () => {
		render( <LinkControl value={ selectedLink } forceIsEditingLink /> );

		expect(
			screen.queryByRole( 'textbox', { name: 'Text' } )
		).not.toBeInTheDocument();
	} );

	it.each( [ null, undefined, '   ' ] )(
		'should not show the link title text input when the URL is `%s`',
		async ( urlValue ) => {
			const selectedLinkWithoutURL = {
				...fauxEntitySuggestions[ 0 ],
				url: urlValue,
			};

			render(
				<LinkControl
					value={ selectedLinkWithoutURL }
					forceIsEditingLink
					hasTextControl
				/>
			);

			expect(
				screen.queryByRole( 'textbox', { name: 'Text' } )
			).not.toBeInTheDocument();
		}
	);

	it( 'should show a text input to alter the link title text when hasTextControl prop is truthy', async () => {
		render(
			<LinkControl
				value={ selectedLink }
				forceIsEditingLink
				hasTextControl
			/>
		);

		const user = userEvent.setup();

		await toggleSettingsDrawer( user );

		expect(
			screen.queryByRole( 'textbox', { name: 'Text' } )
		).toBeVisible();
	} );

	it.each( [
		[ '', 'Testing' ],
		[ '(with leading and trailing whitespace)', '    Testing    ' ],
		[
			// Note: link control should always preserve the original value.
			// The consumer is responsible for filtering or otherwise handling the value.
			'(when containing HTML)',
			'<strong>Yes this</strong> <em>is</em> expected behaviour',
		],
	] )(
		"should ensure text input reflects the current link value's `title` property %s",
		async ( _unused, titleValue ) => {
			const linkWithTitle = { ...selectedLink, title: titleValue };
			render(
				<LinkControl
					value={ linkWithTitle }
					forceIsEditingLink
					hasTextControl
				/>
			);

			const user = userEvent.setup();

			await toggleSettingsDrawer( user );

			const textInput = screen.queryByRole( 'textbox', {
				name: 'Text',
			} );

			expect( textInput ).toHaveValue( titleValue );
		}
	);

	it( "should ensure title value matching the text input's current value is included in onChange handler value on submit", async () => {
		const user = userEvent.setup();
		const mockOnChange = vi.fn();
		const textValue = 'My new text value';

		render(
			<LinkControl
				value={ selectedLink }
				forceIsEditingLink
				hasTextControl
				onChange={ mockOnChange }
			/>
		);

		await toggleSettingsDrawer( user );

		const textInput = screen.queryByRole( 'textbox', { name: 'Text' } );

		await user.clear( textInput! );
		await user.keyboard( textValue );

		expect( textInput ).toHaveValue( textValue );

		const submitButton = screen.queryByRole( 'button', {
			name: 'Apply',
		} );

		await user.click( submitButton! );

		expect( mockOnChange ).toHaveBeenCalledWith(
			expect.objectContaining( {
				title: textValue,
			} )
		);
	} );

	it( 'should allow `ENTER` keypress within the text field to trigger submission of value', async () => {
		const user = userEvent.setup();
		const newTextValue = 'My new text value';
		const mockOnChange = vi.fn();

		render(
			<LinkControl
				value={ selectedLink }
				forceIsEditingLink
				hasTextControl
				onChange={ mockOnChange }
			/>
		);

		await toggleSettingsDrawer( user );

		const textInput = screen.queryByRole( 'textbox', { name: 'Text' } );

		expect( textInput ).toBeVisible();

		await user.clear( textInput! );
		await user.keyboard( newTextValue );

		// Attempt to submit the empty search value in the input.
		triggerEnter( textInput! );

		expect( mockOnChange ).toHaveBeenCalledWith(
			expect.objectContaining( {
				title: newTextValue,
				url: selectedLink.url,
			} )
		);

		// The text input should not be showing as the form is submitted.
		expect(
			screen.queryByRole( 'textbox', { name: 'Text' } )
		).not.toBeInTheDocument();
	} );

	it( 'should reset state upon controlled value change', async () => {
		const user = userEvent.setup();
		const textValue = 'My new text value';
		const mockOnChange = vi.fn();

		const { rerender } = render(
			<LinkControl
				value={ selectedLink }
				forceIsEditingLink
				hasTextControl
				onChange={ mockOnChange }
			/>
		);

		await toggleSettingsDrawer( user );

		const textInput = screen.queryByRole( 'textbox', { name: 'Text' } );

		expect( textInput ).toBeVisible();

		await user.clear( textInput! );
		await user.keyboard( textValue );

		// Was originally title: 'Hello Page', but we've changed it.
		rerender(
			<LinkControl
				value={ {
					...selectedLink,
					title: 'Something else',
				} }
				forceIsEditingLink
				hasTextControl
				onChange={ mockOnChange }
			/>
		);

		// The text input should not be showing as the form is submitted.
		expect( screen.queryByRole( 'textbox', { name: 'Text' } ) ).toHaveValue(
			'Something else'
		);
	} );
} );

describe( 'Link title following the link', () => {
	const existingLink = fauxEntitySuggestions[ 0 ];
	const nextLink = fauxEntitySuggestions[ 1 ];

	it( 'should replace the title of the previous link when another suggestion is selected', async () => {
		const user = userEvent.setup();
		const mockOnChange = vi.fn();

		render(
			<LinkControl
				value={ existingLink }
				forceIsEditingLink
				onChange={ mockOnChange }
			/>
		);

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		await user.clear( searchInput );
		await user.type( searchInput, 'Hello' );

		const searchResultElements = within(
			await screen.findByRole( 'listbox' )
		).getAllByRole( 'option' );

		await user.click( searchResultElements[ 1 ] );

		expect( mockOnChange ).toHaveBeenCalledWith(
			expect.objectContaining( {
				url: nextLink.url,
				title: nextLink.title,
			} )
		);
	} );

	it.each( [
		[ 'submitting with the Apply button', false ],
		[ 'submitting with the ENTER key', true ],
	] )(
		'should drop the title of the previous link when a URL is typed by hand, %s',
		async ( _unused, submitWithEnter ) => {
			const user = userEvent.setup();
			const mockOnChange = vi.fn();

			render(
				<LinkControl
					value={ existingLink }
					forceIsEditingLink
					onChange={ mockOnChange }
				/>
			);

			const searchInput = screen.getByRole( 'combobox', {
				name: 'Search or type URL',
			} );

			await user.clear( searchInput );
			await user.type( searchInput, 'https://example.com/custom' );

			if ( submitWithEnter ) {
				triggerEnter( searchInput );
			} else {
				await user.click(
					screen.getByRole( 'button', { name: 'Apply' } )
				);
			}

			expect( mockOnChange ).toHaveBeenCalledWith(
				expect.objectContaining( {
					url: 'https://example.com/custom',
					title: undefined,
				} )
			);
		}
	);

	it( 'should keep the title the user controls through the text input when another suggestion is selected', async () => {
		const user = userEvent.setup();
		const mockOnChange = vi.fn();

		render(
			<LinkControl
				value={ existingLink }
				forceIsEditingLink
				hasTextControl
				onChange={ mockOnChange }
			/>
		);

		// With the text input shown, the search input is labelled "Link".
		const searchInput = screen.getByRole( 'combobox', { name: 'Link' } );

		await user.clear( searchInput );
		await user.type( searchInput, 'Hello' );

		const searchResultElements = within(
			await screen.findByRole( 'listbox' )
		).getAllByRole( 'option' );

		await user.click( searchResultElements[ 1 ] );

		expect( mockOnChange ).toHaveBeenCalledWith(
			expect.objectContaining( {
				url: nextLink.url,
				title: existingLink.title,
			} )
		);
	} );

	it( 'should keep the title the user controls through the text input when a URL is typed by hand', async () => {
		const user = userEvent.setup();
		const mockOnChange = vi.fn();

		render(
			<LinkControl
				value={ existingLink }
				forceIsEditingLink
				hasTextControl
				onChange={ mockOnChange }
			/>
		);

		// With the text input shown, the search input is labelled "Link".
		const searchInput = screen.getByRole( 'combobox', { name: 'Link' } );

		await user.clear( searchInput );
		await user.type( searchInput, 'https://example.com/custom' );

		await user.click( screen.getByRole( 'button', { name: 'Apply' } ) );

		expect( mockOnChange ).toHaveBeenCalledWith(
			expect.objectContaining( {
				url: 'https://example.com/custom',
				title: existingLink.title,
			} )
		);
	} );
} );

describe( 'Entity handling', () => {
	it( 'should enable input when handleEntities is false', () => {
		const entityLink = {
			id: 123, // provide an id to be considered an entity
			url: 'https://example.com/page',
			title: 'Test Page',
			type: 'page',
		};

		render(
			<LinkControl
				value={ entityLink }
				handleEntities={ false }
				forceIsEditingLink
			/>
		);

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		expect( searchInput ).toBeVisible();
		expect( searchInput ).toBeEnabled();
	} );

	it( 'should disable input when handleEntities is true and link has id', () => {
		const entityLink = {
			id: 123, // provide an id to be considered an entity
			url: 'https://example.com/page',
			title: 'Test Page',
			type: 'page',
		};

		render(
			<LinkControl
				value={ entityLink }
				handleEntities
				forceIsEditingLink
			/>
		);

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		expect( searchInput ).toBeVisible();
		expect( searchInput ).toBeDisabled();

		// Should show help text indicating this is an entity link
		expect(
			screen.getByText( 'Synced with the selected page.' )
		).toBeVisible();
	} );

	it( 'should enable input when handleEntities is true but link has no id', () => {
		const nonEntityLink = {
			url: 'https://example.com/external',
			title: 'External Link',
			// No id property - not an entity
		};

		render(
			<LinkControl
				value={ nonEntityLink }
				handleEntities
				forceIsEditingLink
			/>
		);

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		expect( searchInput ).toBeVisible();
		expect( searchInput ).toBeEnabled();

		// Should not show entity help text for non-entity links
		expect(
			screen.queryByText( 'Synced with the selected page.' )
		).not.toBeInTheDocument();
	} );

	it( 'should allow unlinking and selecting different entity', async () => {
		const user = userEvent.setup();

		// Mock search suggestions to return multiple entities
		mockFetchSearchSuggestions.mockImplementation( () =>
			Promise.resolve( [
				{
					id: 456, // Different ID from original entity
					title: 'Different Page',
					type: 'page',
					url: 'https://example.com/different-page',
				},
				{
					id: 789,
					title: 'Another Post',
					type: 'post',
					url: 'https://example.com/another-post',
				},
				{
					id: 101,
					title: 'Third Option',
					type: 'page',
					url: 'https://example.com/third-option',
				},
			] )
		);

		const entityLink = {
			id: 123, // provide an id to be considered an entity
			url: 'https://example.com/page',
			title: 'Test Page',
			type: 'page',
		};

		const onChange = vi.fn();

		render(
			<LinkControl
				value={ entityLink }
				handleEntities
				forceIsEditingLink
				onChange={ onChange }
				showInitialSuggestions
			/>
		);

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Initially should be disabled
		expect( searchInput ).toBeDisabled();

		// Click the unlink button
		const unlinkButton = screen.getByRole( 'button', {
			name: 'Unsync and edit',
		} );
		await user.click( unlinkButton );

		// Input should now be enabled and value should be cleared
		expect( searchInput ).toBeEnabled();
		expect( searchInput ).toHaveValue( '' );

		// Wait for initial suggestions to appear automatically
		const suggestionsList = await screen.findByRole( 'listbox' );
		expect( suggestionsList ).toBeVisible();

		// Click on a different entity suggestion
		const differentSuggestion = screen.getByRole( 'option', {
			// TODO: jsdom-only name; browsers separate title, URL and type with spaces.
			name: 'Different Page/different-pagePage',
		} );
		await user.click( differentSuggestion );

		// Verify that onChange was called with the correct entity data,
		// the title of the newly selected entity included.
		expect( onChange ).toHaveBeenCalledWith( {
			id: 456,
			title: 'Different Page',
			type: 'page',
			url: 'https://example.com/different-page',
		} );
	} );

	it( 'should allow unlinking and entering a custom URL', async () => {
		const user = userEvent.setup();

		const entityLink = {
			id: 123,
			url: 'https://example.com/page',
			title: 'Test Page',
			type: 'page',
			kind: 'post-type',
		};

		const onChange = vi.fn();

		render(
			<LinkControl
				value={ entityLink }
				handleEntities
				forceIsEditingLink
				onChange={ onChange }
			/>
		);

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Initially should be disabled because it's an entity
		expect( searchInput ).toBeDisabled();

		// Click the unsync button
		const unlinkButton = screen.getByRole( 'button', {
			name: 'Unsync and edit',
		} );
		await user.click( unlinkButton );

		// Input should now be enabled and value should be cleared
		expect( searchInput ).toBeEnabled();
		expect( searchInput ).toHaveValue( '' );

		// Type a custom URL (not selecting from suggestions)
		const customUrl = 'www.wordpress.org';
		await user.type( searchInput, customUrl );

		// Wait for the URL suggestion to appear
		await screen.findByRole( 'listbox' );

		// Click the Apply button to submit
		const applyButton = screen.getByRole( 'button', {
			name: 'Apply',
		} );
		await user.click( applyButton );

		// Verify that onChange was called with entity metadata cleared.
		// Kind should be undefined (no longer an entity).
		// The URL should be normalized (https:// prepended to bare domain).
		expect( onChange ).toHaveBeenCalledWith(
			expect.objectContaining( {
				url: 'https://www.wordpress.org',
				kind: undefined,
			} )
		);
	} );

	it( 'should clear entity metadata (type/kind) when changing from page link to custom link via suggestion', async () => {
		const user = userEvent.setup();

		// Start with an entity link that has type and kind
		const pageLink = {
			id: 123,
			url: 'https://example.com/page',
			title: 'Test Page',
			type: 'page',
			kind: 'post-type',
		};

		const onChange = vi.fn();

		// Mock search suggestions to return a custom URL
		// URL suggestions have an id and type but no 'kind' (which indicates entity metadata)
		mockFetchSearchSuggestions.mockImplementation( ( searchTerm ) => {
			const suggestions = [
				{
					id: uniqueId(),
					title: searchTerm,
					url: searchTerm,
					type: 'link', // URL suggestions have type 'link'
					// Importantly: no 'kind' property (entities have kind)
				},
			];
			return Promise.resolve( suggestions );
		} );

		render(
			<LinkControl
				value={ pageLink }
				handleEntities
				forceIsEditingLink
				onChange={ onChange }
			/>
		);

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Initially should be disabled because it's an entity
		expect( searchInput ).toBeDisabled();

		// Click the unsync button to enable editing
		const unlinkButton = screen.getByRole( 'button', {
			name: 'Unsync and edit',
		} );
		await user.click( unlinkButton );

		// Input should now be enabled and value should be cleared
		expect( searchInput ).toBeEnabled();
		expect( searchInput ).toHaveValue( '' );

		// Type a custom URL
		await user.type( searchInput, 'https://custom-url.com' );

		// Wait for suggestions to appear
		const suggestionsList = await screen.findByRole( 'listbox' );
		expect( suggestionsList ).toBeVisible();

		// Select the custom URL suggestion (not clicking Apply button)
		const urlSuggestion = screen.getByRole( 'option', {
			name: /https:\/\/custom-url\.com/,
		} );
		await user.click( urlSuggestion );

		// Verify that onChange was called with id, type and kind explicitly set to undefined
		// This is the critical fix - when selecting a custom URL suggestion after unlinking,
		// entity metadata (type/kind) should be cleared (not just when using the Apply button)
		expect( onChange ).toHaveBeenCalledWith(
			expect.objectContaining( {
				url: 'https://custom-url.com',
				type: 'link',
				kind: undefined,
			} )
		);
	} );

	it( 'should clear entity metadata when pressing Enter for direct entry (without clicking suggestion)', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();

		const pageLink = {
			id: 123,
			url: 'https://example.com/page',
			title: 'Test Page',
			type: 'page',
			kind: 'post-type',
		};

		render(
			<LinkControl
				value={ pageLink }
				handleEntities
				forceIsEditingLink
				onChange={ onChange }
			/>
		);

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Initially should be disabled because it's an entity
		expect( searchInput ).toBeDisabled();

		// Click the unsync button to enable editing
		const unlinkButton = screen.getByRole( 'button', {
			name: 'Unsync and edit',
		} );
		await user.click( unlinkButton );

		// Input should now be enabled and value should be cleared
		expect( searchInput ).toBeEnabled();
		expect( searchInput ).toHaveValue( '' );

		// Type a custom URL
		await user.type( searchInput, 'https://direct-entry.com' );

		// Press Enter WITHOUT clicking the suggestion (direct entry path)
		triggerEnter( searchInput );

		// Verify that onChange was called with type and kind explicitly set to undefined
		// This tests the direct entry path in onSubmit (lines 157-165 in search-input.js)
		// where the user types a URL and presses Enter without selecting from suggestions
		expect( onChange ).toHaveBeenCalledWith(
			expect.objectContaining( {
				url: 'https://direct-entry.com',
				type: undefined,
				kind: undefined,
			} )
		);
	} );

	describe( 'Accessibility association for entity links', () => {
		it( 'should associate unlink button with help text via aria-describedby', () => {
			const entityLink = {
				id: 123,
				url: 'https://example.com/page',
				title: 'Test Page',
				type: 'page',
			};

			render(
				<LinkControl
					value={ entityLink }
					handleEntities
					forceIsEditingLink
				/>
			);

			// Find the unlink button
			const unlinkButton = screen.getByRole( 'button', {
				name: 'Unsync and edit',
			} );

			// Get the help text ID from the button's aria-describedby
			const helpTextId = unlinkButton.getAttribute( 'aria-describedby' );
			expect( helpTextId ).toBeTruthy();
			expect( helpTextId ).toMatch( /^link-control-\d+__help$/ );

			// Verify the help text element exists with the correct content
			expect(
				screen.getByText( 'Synced with the selected page.' )
			).toBeInTheDocument();
		} );

		it( 'should generate unique help text IDs for multiple LinkControl instances', () => {
			const entityLink1 = {
				id: 123,
				url: 'https://example.com/page1',
				title: 'Page 1',
				type: 'page',
			};

			const entityLink2 = {
				id: 456,
				url: 'https://example.com/page2',
				title: 'Page 2',
				type: 'page',
			};

			render(
				<div>
					<LinkControl
						value={ entityLink1 }
						handleEntities
						forceIsEditingLink
					/>
					<LinkControl
						value={ entityLink2 }
						handleEntities
						forceIsEditingLink
					/>
				</div>
			);

			const unlinkButtons = screen.getAllByRole( 'button', {
				name: 'Unsync and edit',
			} );

			// Get help text IDs from both buttons
			const helpTextId1 =
				unlinkButtons[ 0 ].getAttribute( 'aria-describedby' );
			const helpTextId2 =
				unlinkButtons[ 1 ].getAttribute( 'aria-describedby' );

			// IDs should be different
			expect( helpTextId1 ).not.toBe( helpTextId2 );

			// Each button should be associated with its corresponding help text
			expect( unlinkButtons[ 0 ] ).toHaveAttribute(
				'aria-describedby',
				helpTextId1
			);
			expect( unlinkButtons[ 1 ] ).toHaveAttribute(
				'aria-describedby',
				helpTextId2
			);

			// Help text elements should exist with correct content
			expect(
				screen.getAllByText( 'Synced with the selected page.' )
			).toHaveLength( 2 );
		} );
	} );
} );

describe( 'Custom settings rendering', () => {
	it( 'renders custom settings with valid render functions', async () => {
		const user = userEvent.setup();
		const mockRender = vi.fn(
			// eslint-disable-next-line @typescript-eslint/no-unused-vars
			( setting, value, onChange ) =>
				createElement(
					'div',
					{ 'data-testid': 'custom-setting' },
					'Custom Setting Content'
				)
		);

		const settings = [
			{
				id: 'customSetting',
				title: 'Custom Setting',
				render: mockRender,
			},
		];

		const selectedLink = fauxEntitySuggestions[ 0 ];

		render(
			<LinkControl
				value={ selectedLink }
				settings={ settings }
				forceIsEditingLink
			/>
		);

		await toggleSettingsDrawer( user );

		expect( mockRender ).toHaveBeenCalledWith(
			settings[ 0 ],
			selectedLink,
			expect.any( Function )
		);
		expect( screen.getByTestId( 'custom-setting' ) ).toBeInTheDocument();
		expect(
			screen.getByText( 'Custom Setting Content' )
		).toBeInTheDocument();
	} );

	it( 'renders only valid settings when mixed with invalid ones', async () => {
		const user = userEvent.setup();
		const validRender = vi.fn(
			// eslint-disable-next-line @typescript-eslint/no-unused-vars
			( setting, value, onChange ) =>
				createElement(
					'div',
					{ 'data-testid': 'valid-setting' },
					'Valid Setting'
				)
		);

		const settings: LinkControlSetting[] = [
			{
				id: 'validSetting',
				title: 'Valid Setting',
				render: validRender,
			},
			{
				id: 'invalidSetting',
				title: 'Invalid Setting',
				// @ts-expect-error An invalid `render` is skipped.
				render: 'not a function',
			},
			{
				id: 'anotherValidSetting',
				title: 'Another Valid Setting',
				render: validRender,
			},
		];

		const selectedLink = fauxEntitySuggestions[ 0 ];

		render(
			<LinkControl
				value={ selectedLink }
				settings={ settings }
				forceIsEditingLink
			/>
		);

		await toggleSettingsDrawer( user );

		// Should render only the valid settings
		expect( screen.getAllByTestId( 'valid-setting' ) ).toHaveLength( 2 );
		expect(
			screen.queryByText( 'Invalid Setting' )
		).not.toBeInTheDocument();
	} );

	it( 'renders CheckboxControl for settings without render property', async () => {
		const user = userEvent.setup();

		const settings = [
			{
				id: 'noRenderSetting',
				title: 'No Render Setting',
				// No render property
			},
		];

		const selectedLink = fauxEntitySuggestions[ 0 ];

		render(
			<LinkControl
				value={ selectedLink }
				settings={ settings }
				forceIsEditingLink
			/>
		);

		await toggleSettingsDrawer( user );

		// Should render CheckboxControl
		expect(
			screen.getByRole( 'checkbox', { name: 'No Render Setting' } )
		).toBeInTheDocument();
	} );

	it( 'allows custom render functions to call onChange in LinkControl', async () => {
		const user = userEvent.setup();
		const mockOnChange = vi.fn();

		const mockRender = vi.fn( ( setting, value, onChange ) => {
			return createElement(
				'button',
				{
					'data-testid': 'custom-toggle-button',
					onClick: () =>
						onChange( { [ setting.id ]: ! value[ setting.id ] } ),
				},
				'Toggle Custom Setting'
			);
		} );

		const settings = [
			{
				id: 'customToggleSetting',
				title: 'Custom Toggle Setting',
				render: mockRender,
			},
		];

		const selectedLink = {
			...fauxEntitySuggestions[ 0 ],
			customToggleSetting: false,
		};

		render(
			<LinkControl
				value={ selectedLink }
				settings={ settings }
				onChange={ mockOnChange }
				forceIsEditingLink
			/>
		);

		await toggleSettingsDrawer( user );

		// Verify the custom render function was called
		expect( mockRender ).toHaveBeenCalledWith(
			settings[ 0 ],
			selectedLink,
			expect.any( Function )
		);

		// Click the custom button
		const customButton = screen.getByTestId( 'custom-toggle-button' );
		await user.click( customButton );

		// Check that the Apply button is now enabled
		const applyButton = screen.getByRole( 'button', { name: 'Apply' } );
		expect( applyButton ).toBeEnabled();

		// Click Apply to submit the changes
		await user.click( applyButton );

		// Verify onChange was called with the updated value
		expect( mockOnChange ).toHaveBeenCalledWith( {
			...selectedLink,
			customToggleSetting: true,
		} );
	} );
} );

describe( 'URL validation', () => {
	const user = userEvent.setup();
	const mockOnChange = vi.fn();

	beforeEach( () => {
		mockOnChange.mockClear();
	} );

	afterEach( () => {
		expectValidatedInputControlDeprecationIfCalled();
	} );

	it.each( [
		{
			description: 'URLs with spaces',
			inputUrl: 'not a url',
		},
		{
			description: 'single words without TLD or protocol',
			inputUrl: 'wordpress',
		},
	] )(
		'should prevent submission for $description',
		async ( { inputUrl } ) => {
			const { container } = render(
				<LinkControl
					value={ { url: '' } }
					forceIsEditingLink
					onChange={ mockOnChange }
				/>
			);

			const searchInput = screen.getByRole( 'combobox' );
			await user.type( searchInput, inputUrl );

			// Press Enter - this should trigger validation
			triggerEnter( searchInput );

			// Wait for validation error to appear
			await waitFor( () => {
				expect(
					within( container ).getByText( 'Please enter a valid URL.' )
				).toBeInTheDocument();
			} );

			// onChange should NOT have been called (submission prevented)
			expect( mockOnChange ).not.toHaveBeenCalled();
		}
	);

	it.each( [
		{
			description: 'valid URLs with protocol',
			inputUrl: 'https://wordpress.org',
			expectedUrl: 'https://wordpress.org',
			searchPattern: /https:\/\/wordpress\.org/,
		},
		{
			description: 'valid URLs without protocol (without http://)',
			inputUrl: 'www.wordpress.org',
			expectedUrl: 'https://www.wordpress.org',
			searchPattern: /www\.wordpress\.org/,
		},
		{
			description: 'hash links (internal anchor links)',
			inputUrl: '#section',
			expectedUrl: '#section',
			searchPattern: /#section/,
		},
		{
			description: 'relative paths (URLs starting with /)',
			inputUrl: '/handbook',
			expectedUrl: '/handbook',
			searchPattern: /\/handbook/,
		},
	] )(
		'should accept $description',
		async ( { inputUrl, expectedUrl, searchPattern } ) => {
			render(
				<LinkControl
					value={ { url: '' } }
					forceIsEditingLink
					onChange={ mockOnChange }
				/>
			);

			const searchInput = screen.getByRole( 'combobox' );
			await user.type( searchInput, inputUrl );

			// Wait for suggestion to appear and become stable
			await screen.findByRole( 'option', {
				name: searchPattern,
			} );

			triggerEnter( searchInput );

			// No validation error - should succeed
			await waitFor( () => {
				expect( mockOnChange ).toHaveBeenCalled();
			} );

			expect( mockOnChange ).toHaveBeenCalledWith(
				expect.objectContaining( {
					url: expectedUrl,
				} )
			);
		}
	);

	it( 'should skip validation for entity suggestions (posts, pages, categories)', async () => {
		const entityLink = {
			id: 1,
			title: 'Hello Page',
			type: 'page',
			url: '?p=1',
		};

		render(
			<LinkControl
				value={ entityLink }
				forceIsEditingLink
				onChange={ mockOnChange }
				hasTextControl
			/>
		);

		// Make a change by toggling the "Open in new tab" setting
		// Entity links with unchanged URLs skip validation
		const advancedButton = screen.getByRole( 'button', {
			name: 'Advanced',
		} );
		await user.click( advancedButton );

		const newTabToggle = screen.getByRole( 'checkbox', {
			name: 'Open in new tab',
		} );
		await user.click( newTabToggle );

		const submitButton = screen.getByRole( 'button', { name: 'Apply' } );
		await user.click( submitButton );

		// Should succeed without validation error
		await waitFor( () => {
			expect( mockOnChange ).toHaveBeenCalled();
		} );
		expect(
			screen.queryByText( 'Please enter a valid URL.' )
		).not.toBeInTheDocument();
	} );

	it( 'should show validation error when clicking Apply button with invalid URL', async () => {
		// When editing an existing link, use Apply button
		const existingLink = { url: 'https://example.com', title: 'Example' };
		const { container } = render(
			<LinkControl
				value={ existingLink }
				forceIsEditingLink
				onChange={ mockOnChange }
			/>
		);

		const searchInput = screen.getByRole( 'combobox' );
		await user.clear( searchInput );
		await user.type( searchInput, 'invalid url' );

		const submitButton = screen.getByRole( 'button', { name: 'Apply' } );

		// Click the button - validation will run and prevent submission
		await user.click( submitButton );

		// Wait for the next frame where validation error appears
		await waitFor(
			() => {
				expect(
					within( container ).getByText( 'Please enter a valid URL.' )
				).toBeVisible();
			},
			{ timeout: 100 }
		);

		// onChange should not be called because validation prevented submission
		expect( mockOnChange ).not.toHaveBeenCalled();
	} );

	it( 'should show validation error when pressing Enter to submit with an invalid URL', async () => {
		// When editing an existing link, use Apply button
		const existingLink = { url: 'https://example.com', title: 'Example' };
		const { container } = render(
			<LinkControl
				value={ existingLink }
				forceIsEditingLink
				onChange={ mockOnChange }
			/>
		);

		const searchInput = screen.getByRole( 'combobox' );
		await user.clear( searchInput );
		await user.type( searchInput, 'invalid url' );

		// Click without blur - use fireEvent for synchronous click
		triggerEnter( searchInput );

		// Wait for the next frame where validation error appears
		await waitFor(
			() => {
				expect(
					within( container ).getByText( 'Please enter a valid URL.' )
				).toBeVisible();
			},
			{ timeout: 100 }
		);

		// onChange should not be called because validation prevented submission
		expect( mockOnChange ).not.toHaveBeenCalled();
	} );

	it( 'should allow URLs that pass native URL constructor validation', async () => {
		render(
			<LinkControl
				value={ { url: '' } }
				forceIsEditingLink
				onChange={ mockOnChange }
			/>
		);

		const searchInput = screen.getByRole( 'combobox' );
		// This URL may seem invalid but passes native URL constructor
		await user.type( searchInput, 'www.wordpress' );

		// Wait for suggestion to appear and become stable
		await screen.findByRole( 'option', {
			name: /www\.wordpress/,
		} );

		triggerEnter( searchInput );

		// Should be accepted (validation philosophy: native URL constructor is authoritative)
		await waitFor( () => {
			expect( mockOnChange ).toHaveBeenCalled();
		} );

		// This URL passes native URL constructor validation, so we allow it.
		// While "www.wordpress" (without a TLD like .com or .org) is technically
		// valid and could resolve (e.g., on an intranet), it's unlikely to be
		// a useful URL in practice. However, our validation philosophy is to
		// trust the native URL constructor as the authoritative source - if the
		// browser accepts it, we accept it.
		// Note: The URL gets normalized with https:// prepended since it's a bare domain.
		expect( mockOnChange ).toHaveBeenCalledWith(
			expect.objectContaining( {
				url: 'https://www.wordpress',
			} )
		);
	} );
} );

describe( 'inputValue prop', () => {
	it( 'should use inputValue as initial value when no link value is provided', () => {
		render( <LinkControl inputValue="wordpress" /> );

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		expect( ( searchInput as HTMLInputElement ).value ).toBe( 'wordpress' );
	} );

	it( 'should not use inputValue when value.url is provided', () => {
		const value = {
			url: 'https://example.com',
		};

		render(
			<LinkControl
				value={ value }
				inputValue="wordpress"
				forceIsEditingLink
			/>
		);

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		expect( ( searchInput as HTMLInputElement ).value ).toBe(
			'https://example.com'
		);
	} );

	it( 'should respect user input over inputValue after user types', async () => {
		const user = userEvent.setup();

		render( <LinkControl inputValue="wordpress" /> );

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Initial value from inputValue
		expect( ( searchInput as HTMLInputElement ).value ).toBe( 'wordpress' );

		// User types something
		await user.clear( searchInput );
		await user.type( searchInput, 'example' );

		expect( ( searchInput as HTMLInputElement ).value ).toBe( 'example' );
	} );

	it( 'should respect empty string after user clears input, not revert to inputValue', async () => {
		const user = userEvent.setup();

		render( <LinkControl inputValue="wordpress" /> );

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// Initial value from inputValue
		expect( ( searchInput as HTMLInputElement ).value ).toBe( 'wordpress' );

		// User clears the input
		await user.clear( searchInput );

		// Should be empty, NOT revert to "wordpress"
		expect( ( searchInput as HTMLInputElement ).value ).toBe( '' );
	} );

	it( 'should call onInputChange when user types, with observable pattern', async () => {
		const user = userEvent.setup();
		const onInputChange = vi.fn();

		render(
			<LinkControl
				inputValue="wordpress"
				onInputChange={ onInputChange }
			/>
		);

		const searchInput = screen.getByRole( 'combobox', {
			name: 'Search or type URL',
		} );

		// User types
		await user.type( searchInput, 'test' );

		// onInputChange should be called for each character typed
		expect( onInputChange ).toHaveBeenCalled();
		// Last call should have the full value
		expect( onInputChange ).toHaveBeenLastCalledWith( 'wordpresstest' );
	} );
} );

function getSettingsDrawerToggle() {
	return screen.queryByRole( 'button', {
		name: 'Advanced',
	} );
}

async function toggleSettingsDrawer( user: UserEvent ) {
	const settingsToggle = getSettingsDrawerToggle();

	await user.click( settingsToggle! );
}

describe( 'Link preview with entity data from navigation blocks', () => {
	describe( 'Featured image display', () => {
		it( 'should display featured image in link preview when entity provides image', () => {
			const linkWithImage = {
				url: 'https://example.com/my-page',
				title: 'My Test Page',
				image: 'https://example.com/featured.jpg',
			};

			render( <LinkControl value={ linkWithImage } /> );

			const linkPreview = screen.getByRole( 'group', {
				name: 'Manage link',
			} );

			// eslint-disable-next-line testing-library/no-node-access
			const imagePreview = linkPreview.querySelector(
				'.block-editor-link-control__preview-image img'
			);

			expect( imagePreview ).toBeInTheDocument();
			expect( imagePreview ).toHaveAttribute(
				'src',
				'https://example.com/featured.jpg'
			);
		} );

		it( 'should not display featured image section when entity has no image', () => {
			const linkWithoutImage = {
				url: 'https://example.com/my-page',
				title: 'My Test Page',
			};

			render( <LinkControl value={ linkWithoutImage } /> );

			const linkPreview = screen.getByRole( 'group', {
				name: 'Manage link',
			} );

			// eslint-disable-next-line testing-library/no-node-access
			const imagePreview = linkPreview.querySelector(
				'.block-editor-link-control__preview-image'
			);

			expect( imagePreview ).not.toBeInTheDocument();
		} );
	} );

	describe( 'Entity status badges', () => {
		it( 'should display badges in link preview when entity provides badges', () => {
			const linkWithBadges: LinkControlValue = {
				url: 'https://example.com/my-page',
				title: 'My Test Page',
				badges: [
					{ label: 'Draft', intent: 'low' },
					{ label: 'Page', intent: 'none' },
				],
			};

			render( <LinkControl value={ linkWithBadges } /> );

			const linkPreview = screen.getByRole( 'group', {
				name: 'Manage link',
			} );

			// eslint-disable-next-line testing-library/no-node-access
			const badgesContainer = linkPreview.querySelector(
				'.block-editor-link-control__preview-badges'
			);

			expect( badgesContainer ).toBeInTheDocument();
		} );

		it( 'should not display badges section when entity provides no badges', () => {
			const linkWithoutBadges = {
				url: 'https://example.com/my-page',
				title: 'My Test Page',
			};

			render( <LinkControl value={ linkWithoutBadges } /> );

			const linkPreview = screen.getByRole( 'group', {
				name: 'Manage link',
			} );

			// eslint-disable-next-line testing-library/no-node-access
			const badgesContainer = linkPreview.querySelector(
				'.block-editor-link-control__preview-badges'
			);

			expect( badgesContainer ).not.toBeInTheDocument();
		} );

		it( 'should not display badges section when entity provides empty badges array', () => {
			const linkWithEmptyBadges = {
				url: 'https://example.com/my-page',
				title: 'My Test Page',
				badges: [],
			};

			render( <LinkControl value={ linkWithEmptyBadges } /> );

			const linkPreview = screen.getByRole( 'group', {
				name: 'Manage link',
			} );

			// eslint-disable-next-line testing-library/no-node-access
			const badgesContainer = linkPreview.querySelector(
				'.block-editor-link-control__preview-badges'
			);

			expect( badgesContainer ).not.toBeInTheDocument();
		} );
	} );
} );

describe( 'Front page and blog home labelling', () => {
	it( 'should not label a term that shares the front page id as the front page', async () => {
		const user = userEvent.setup();
		const aCategory = {
			id: 1,
			title: 'Uncategorized',
			type: 'category',
			kind: 'taxonomy',
			url: '/category/uncategorized',
		};

		// Posts and terms are separate tables, so a term can share an id with
		// the page set as the front page.
		( useSelect as Mock ).mockImplementation( () => ( {
			fetchSearchSuggestions: () => Promise.resolve( [ aCategory ] ),
			fetchRichUrlData: mockFetchRichUrlData,
			pageOnFront: 1,
			pageForPosts: 2,
		} ) );

		render( <LinkControl /> );

		await user.type(
			screen.getByRole( 'combobox', { name: 'Search or type URL' } ),
			'Uncategorized'
		);

		const searchResults = await screen.findByRole( 'listbox', {
			name: /Search results for.*/,
		} );

		const option = within( searchResults ).getByRole( 'option' );

		expect( option ).toHaveTextContent( 'Category' );
		expect( option ).not.toHaveTextContent( 'Front page' );
	} );
} );

describe( 'Transforming suggestions', () => {
	it( 'should render the suggestions returned by transformSuggestions', async () => {
		const user = userEvent.setup();
		const [ firstSuggestion ] = fauxEntitySuggestions;
		const transformSuggestions = vi.fn( () => [ firstSuggestion ] );

		render( <LinkControl transformSuggestions={ transformSuggestions } /> );

		await user.type(
			screen.getByRole( 'combobox', { name: 'Search or type URL' } ),
			'Hello'
		);

		const searchResults = await screen.findByRole( 'listbox', {
			name: /Search results for.*/,
		} );

		expect( transformSuggestions ).toHaveBeenCalledWith(
			fauxEntitySuggestions,
			expect.objectContaining( {
				isInitialSuggestions: false,
				searchTerm: 'Hello',
			} )
		);

		const options = within( searchResults ).getAllByRole( 'option' );

		expect( options ).toHaveLength( 1 );
		expect( options[ 0 ] ).toHaveTextContent( firstSuggestion.title );
	} );

	it( 'should add the create suggestion after the transformed suggestions', async () => {
		const user = userEvent.setup();
		const transformSuggestions = vi.fn( ( suggestions ) =>
			[ ...suggestions ].reverse()
		);

		render(
			<LinkControl
				createSuggestion={ vi.fn() }
				transformSuggestions={ transformSuggestions }
			/>
		);

		await user.type(
			screen.getByRole( 'combobox', { name: 'Search or type URL' } ),
			'Hello'
		);

		const searchResults = await screen.findByRole( 'listbox', {
			name: /Search results for.*/,
		} );

		// The create option is not a search result, so it keeps its place
		// at the end whatever order the consumer chooses.
		for ( const [ suggestions ] of transformSuggestions.mock.calls ) {
			expect( suggestions ).not.toContainEqual(
				expect.objectContaining( { type: CREATE_TYPE } )
			);
		}

		const options = within( searchResults ).getAllByRole( 'option' );

		expect( options.at( -1 ) ).toHaveTextContent( 'Create:' );
	} );

	it( 'should label a front page that transformSuggestions adds', async () => {
		const user = userEvent.setup();
		const frontPage = {
			id: 1,
			title: 'Home',
			type: 'page',
			kind: 'post-type',
			url: '/home',
		};
		const transformSuggestions = vi.fn( ( suggestions ) => [
			frontPage,
			...suggestions,
		] );

		( useSelect as Mock ).mockImplementation( () => ( {
			fetchSearchSuggestions: () => Promise.resolve( [] ),
			fetchRichUrlData: mockFetchRichUrlData,
			pageOnFront: 1,
			pageForPosts: 2,
		} ) );

		render( <LinkControl transformSuggestions={ transformSuggestions } /> );

		await user.type(
			screen.getByRole( 'combobox', { name: 'Search or type URL' } ),
			'Home'
		);

		const searchResults = await screen.findByRole( 'listbox', {
			name: /Search results for.*/,
		} );

		expect(
			within( searchResults ).getByRole( 'option', { name: /Home/ } )
		).toHaveTextContent( 'Front page' );
	} );

	it( 'should not call transformSuggestions for a URL', async () => {
		const user = userEvent.setup();
		const transformSuggestions = vi.fn( ( suggestions ) => suggestions );

		render( <LinkControl transformSuggestions={ transformSuggestions } /> );

		await user.click(
			screen.getByRole( 'combobox', { name: 'Search or type URL' } )
		);
		await user.paste( 'https://example.com' );

		await screen.findByRole( 'listbox', {
			name: /Search results for.*/,
		} );

		expect( transformSuggestions ).not.toHaveBeenCalled();
	} );

	it( 'should call transformSuggestions for initial suggestions too', async () => {
		const transformSuggestions = vi.fn( ( suggestions ) => suggestions );

		render(
			<LinkControl
				showInitialSuggestions
				transformSuggestions={ transformSuggestions }
			/>
		);

		await screen.findByRole( 'listbox', {
			name: 'Suggestions',
		} );

		expect( transformSuggestions ).toHaveBeenCalledWith(
			fauxEntitySuggestions.slice( 0, 3 ),
			expect.objectContaining( { isInitialSuggestions: true } )
		);
	} );

	describe( 'with a suggestion that is not a link', () => {
		const blockSuggestion = {
			id: 'core/home-link',
			type: 'block',
			title: 'Home Link',
			icon: <svg data-testid="block-suggestion-icon" />,
			typeLabel: 'Block',
		};

		it( 'should show the icon and type label the suggestion provides', async () => {
			const user = userEvent.setup();

			render(
				<LinkControl
					transformSuggestions={ ( suggestions ) => [
						blockSuggestion,
						...suggestions,
					] }
				/>
			);

			await user.type(
				screen.getByRole( 'combobox', { name: 'Search or type URL' } ),
				'Home'
			);

			const searchResults = await screen.findByRole( 'listbox', {
				name: /Search results for.*/,
			} );
			const option = within( searchResults ).getByRole( 'option', {
				name: /Home Link/,
			} );

			expect( option ).toHaveTextContent( 'Block' );
			expect(
				within( option ).getByTestId( 'block-suggestion-icon' )
			).toBeVisible();
		} );

		// It has no URL of its own, so it must not be held back by URL
		// validation.
		it( 'should pass the suggestion to onChange', async () => {
			const user = userEvent.setup();
			const mockOnChange = vi.fn();

			render(
				<LinkControl
					onChange={ mockOnChange }
					transformSuggestions={ ( suggestions ) => [
						blockSuggestion,
						...suggestions,
					] }
				/>
			);

			await user.type(
				screen.getByRole( 'combobox', { name: 'Search or type URL' } ),
				'Home'
			);

			const searchResults = await screen.findByRole( 'listbox', {
				name: /Search results for.*/,
			} );

			await user.click(
				within( searchResults ).getByRole( 'option', {
					name: /Home Link/,
				} )
			);

			expect( mockOnChange ).toHaveBeenCalledWith(
				expect.objectContaining( {
					id: 'core/home-link',
					type: 'block',
				} )
			);
		} );
	} );
} );
