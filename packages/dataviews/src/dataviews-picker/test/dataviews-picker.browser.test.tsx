import type { ReactNode } from 'react';
import { screen, within } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { useMemo, useState } from '@wordpress/element';
import DataViewsPicker from '../index';
import {
	LAYOUT_PICKER_ACTIVITY,
	LAYOUT_PICKER_GRID,
	LAYOUT_PICKER_TABLE,
} from '../../constants';
import type {
	ActionButton,
	Field,
	SupportedLayouts,
	View,
	ViewPickerGrid,
} from '../../types';
import filterSortAndPaginate from '../../utils/filter-sort-and-paginate';

type Data = {
	id: number;
	title: string;
	author?: number;
	order?: number;
};

const onChangeSelection = vi.fn();

const data: Data[] = [
	{
		id: 1,
		title: 'Hello World',
		author: 1,
		order: 1,
	},
	{
		id: 2,
		title: 'Homepage',
		author: 2,
		order: 1,
	},
	{
		id: 3,
		title: 'Posts',
		author: 2,
		order: 1,
	},
];

const defaultFields: Field< Data >[] = [
	{
		id: 'title',
		label: 'Title',
		type: 'text',
	},
];

const singleSelectCallback = vi.fn();
const singleSelectActions: ActionButton< Data >[] = [
	{
		id: 'confirm',
		label: 'Confirm…',
		supportsBulk: false,
		isPrimary: true,
		callback: singleSelectCallback,
	},
];

const multiSelectCallback = vi.fn();
const multiSelectActions: ActionButton< Data >[] = [
	{
		id: 'confirm',
		label: 'Confirm',
		supportsBulk: true,
		isPrimary: true,
		icon: 'check',
		callback: multiSelectCallback,
	},
];

// Groups ids 1 and 3 together and 2 on its own, so the rendered order
// (1, 3, 2) differs from the order of `data`. `enableSorting: false` is what
// makes that possible: it stops `filterSortAndPaginate` from sorting the data
// into group order first, which would leave the two orders identical.
const groupingFields: Field< Data >[] = [
	...defaultFields,
	{
		id: 'parity',
		label: 'Parity',
		getValue: ( { item }: { item: Data } ) =>
			item.id % 2 === 0 ? 'even' : 'odd',
		enableSorting: false,
	},
];

type PickerLayout =
	| typeof LAYOUT_PICKER_GRID
	| typeof LAYOUT_PICKER_TABLE
	| typeof LAYOUT_PICKER_ACTIVITY;

function Picker( {
	view: additionalView,
	actions,
	label,
	multiselect,
	layout = LAYOUT_PICKER_GRID,
	fields = defaultFields,
	...props
}: {
	actions?: ActionButton< Data >[];
	view?: Partial< View >;
	label?: string;
	multiselect?: boolean;
	layout?: PickerLayout;
	fields?: Field< Data >[];
	children?: ReactNode;
} ) {
	const [ view, setView ] = useState< View >( {
		type: layout,
		fields: [],
		titleField: 'title',
		mediaField: 'image',
		search: '',
		page: 1,
		perPage: 10,
		filters: [],
		...additionalView,
	} as View );

	const [ selection, setSelection ] = useState< string[] >( [] );

	const { data: shownData, paginationInfo } = useMemo( () => {
		return filterSortAndPaginate( data, view, fields );
	}, [ view, fields ] );

	const dataViewProps = {
		actions,
		picker: true,
		getItemId: ( item: Data ) => item.id.toString(),
		paginationInfo,
		data: shownData,
		view,
		defaultLayouts: { [ layout ]: true } as SupportedLayouts,
		fields,
		onChangeView: setView,
		multiselect,
		selection,
		itemListLabel: label,
		onChangeSelection: ( newSelection: string[] ) => {
			onChangeSelection( newSelection );
			setSelection( newSelection );
		},
		...props,
	};

	return <DataViewsPicker { ...dataViewProps } />;
}
describe( 'DataViews Picker', () => {
	describe( 'Grid layout', () => {
		it( 'renders the grid as a `listbox` role, with items as `option` roles', async () => {
			await render( <Picker /> );

			// Grid should have listbox role
			expect( screen.getByRole( 'listbox' ) ).toBeInTheDocument();

			// Each data item should have option role
			const options = screen.getAllByRole( 'option' );
			expect( options ).toHaveLength( data.length );
		} );

		it( 'implements single tab-stop composite pattern with aria-activedescendant', async () => {
			await render( <Picker /> );

			// Grid should be tabbable as the main composite widget
			const grid = screen.getByRole( 'listbox' );
			expect( grid ).toHaveAttribute( 'tabindex', '0' );

			// Individual options exist but are managed by composite pattern
			const options = screen.getAllByRole( 'option' );
			expect( options.length ).toBeGreaterThan( 0 );

			const user = userEvent.setup();

			const viewOptionsButton = screen.getByRole( 'button', {
				name: 'View options',
			} );

			// Focus the viewOptions button, which is just before the grid.
			viewOptionsButton.focus();
			expect( viewOptionsButton ).toHaveFocus();

			// Tab to the grid (single tab-stop for the entire grid)
			await user.keyboard( '{Tab}' );
			expect( grid ).toHaveFocus();

			// Test aria-activedescendant behavior
			// Trigger navigation to establish aria-activedescendant
			await user.keyboard( '{ArrowRight}' );
			await user.keyboard( '{ArrowLeft}' );
			const firstActiveDescendant = grid.getAttribute(
				'aria-activedescendant'
			);

			expect( firstActiveDescendant ).toBeTruthy();
			expect( firstActiveDescendant ).toBe( options[ 0 ].id );

			// Navigate with arrow keys to test aria-activedescendant changes
			await user.keyboard( '{ArrowRight}' );
			expect( grid ).toHaveFocus();

			// Check that aria-activedescendant changed after navigation
			const secondActiveDescendant = grid.getAttribute(
				'aria-activedescendant'
			);
			expect( secondActiveDescendant ).toBeTruthy();
			expect( secondActiveDescendant ).toBe( options[ 1 ].id );
			expect( secondActiveDescendant ).not.toBe( firstActiveDescendant );

			// Navigate to third option
			await user.keyboard( '{ArrowRight}' );
			expect( grid ).toHaveFocus();

			const thirdActiveDescendant = grid.getAttribute(
				'aria-activedescendant'
			);
			expect( thirdActiveDescendant ).toBeTruthy();
			expect( thirdActiveDescendant ).toBe( options[ 2 ].id );
			expect( thirdActiveDescendant ).not.toBe( firstActiveDescendant );
			expect( thirdActiveDescendant ).not.toBe( secondActiveDescendant );

			// Navigate back to first option
			await user.keyboard( '{ArrowLeft}' );
			expect( grid ).toHaveFocus();

			await user.keyboard( '{ArrowLeft}' );
			expect( grid ).toHaveFocus();

			// Verify aria-activedescendant is back to first option
			const backToFirstActiveDescendant = grid.getAttribute(
				'aria-activedescendant'
			);
			expect( backToFirstActiveDescendant ).toBe( firstActiveDescendant );
			expect( backToFirstActiveDescendant ).toBe( options[ 0 ].id );

			// Tab should move focus away from the grid entirely
			await user.keyboard( '{Tab}' );
			expect( grid ).not.toHaveFocus();

			// Shift+Tab should move back to the grid
			await user.keyboard( '{Shift>}{Tab}{/Shift}' );
			expect( grid ).toHaveFocus();

			// aria-activedescendant should be maintained when returning to grid
			expect( grid.getAttribute( 'aria-activedescendant' ) ).toBeTruthy();
		} );

		describe( 'Single selection', () => {
			it( 'maintains only a single selected item and calls the `onChangeSelection` callback when the selection changes', async () => {
				await render( <Picker actions={ singleSelectActions } /> );

				const listbox = screen.getByRole( 'listbox' );
				const options = within( listbox ).getAllByRole( 'option' );

				// Click first item
				await page.getByRole( 'option' ).nth( 0 ).click();
				expect( options[ 0 ] ).toHaveAttribute(
					'aria-selected',
					'true'
				);
				expect( options[ 1 ] ).toHaveAttribute(
					'aria-selected',
					'false'
				);
				expect( options[ 2 ] ).toHaveAttribute(
					'aria-selected',
					'false'
				);
				expect( onChangeSelection ).toHaveBeenCalledWith( [
					data[ 0 ].id.toString(),
				] );

				// Click second item - should deselect first
				await page.getByRole( 'option' ).nth( 1 ).click();
				expect( options[ 0 ] ).toHaveAttribute(
					'aria-selected',
					'false'
				);
				expect( options[ 1 ] ).toHaveAttribute(
					'aria-selected',
					'true'
				);
				expect( options[ 2 ] ).toHaveAttribute(
					'aria-selected',
					'false'
				);
				expect( onChangeSelection ).toHaveBeenCalledWith( [
					data[ 1 ].id.toString(),
				] );
			} );

			it( 'calls the action callback when the action button is clicked', async () => {
				await render( <Picker actions={ singleSelectActions } /> );

				const user = userEvent.setup();
				const options = screen.getAllByRole( 'option' );

				// Select first item
				await user.click( options[ 0 ] );
				expect( options[ 0 ] ).toHaveAttribute(
					'aria-selected',
					'true'
				);

				// Find the action button with correct label within the action buttons container
				const confirmButton = screen.getByRole( 'button', {
					name: 'Confirm',
				} );
				expect( confirmButton ).toBeInTheDocument();

				// Clear any previous calls and click the action button
				singleSelectCallback.mockClear();
				await user.click( confirmButton );

				// Verify the callback was called with correct parameters
				expect( singleSelectCallback ).toHaveBeenCalledTimes( 1 );
			} );
		} );

		describe( 'Multi selection', () => {
			it( 'supports multiple selected items and calls the `onChangeSelection` callback when the selection changes', async () => {
				// Test multi-selection by clicking multiple items
				await render( <Picker actions={ multiSelectActions } /> );

				const user = userEvent.setup();
				const listbox = screen.getByRole( 'listbox' );
				const options = within( listbox ).getAllByRole( 'option' );

				// Click first item
				await user.click( options[ 0 ] );
				expect( options[ 0 ] ).toHaveAttribute(
					'aria-selected',
					'true'
				);
				expect( options[ 1 ] ).toHaveAttribute(
					'aria-selected',
					'false'
				);
				expect( onChangeSelection ).toHaveBeenCalledWith( [
					data[ 0 ].id.toString(),
				] );

				// Click second item - both should remain selected in multi-select mode
				await user.click( options[ 1 ] );
				expect( options[ 0 ] ).toHaveAttribute(
					'aria-selected',
					'true'
				);
				expect( options[ 1 ] ).toHaveAttribute(
					'aria-selected',
					'true'
				);
				expect( onChangeSelection ).toHaveBeenCalledWith( [
					data[ 0 ].id.toString(),
					data[ 1 ].id.toString(),
				] );

				// Click first item again to deselect it
				await user.click( options[ 0 ] );
				expect( options[ 0 ] ).toHaveAttribute(
					'aria-selected',
					'false'
				);
				expect( options[ 1 ] ).toHaveAttribute(
					'aria-selected',
					'true'
				);
				expect( onChangeSelection ).toHaveBeenCalledWith( [
					data[ 1 ].id.toString(),
				] );
			} );

			it( 'honors `isEligible` in the footer action', async () => {
				const callback = vi.fn();
				const actions: ActionButton< Data >[] = [
					{
						id: 'confirm',
						label: ( items ) => `Confirm ${ items.length }…`,
						supportsBulk: true,
						isPrimary: true,
						isEligible: ( item ) => item.id !== 1,
						callback,
					},
				];
				await render( <Picker actions={ actions } /> );

				const user = userEvent.setup();
				const options = screen.getAllByRole( 'option' );

				// Only an ineligible item is selected: the button reflects the
				// selection but cannot run on it.
				await user.click( options[ 0 ] );
				expect(
					screen.getByRole( 'button', { name: 'Confirm 1' } )
				).toHaveAttribute( 'aria-disabled', 'true' );

				// An eligible item joins the selection: the label counts the
				// whole selection, the callback receives the eligible part.
				await user.click( options[ 1 ] );
				const button = screen.getByRole( 'button', {
					name: 'Confirm 2',
				} );
				expect( button ).not.toHaveAttribute( 'aria-disabled', 'true' );
				await user.click( button );
				expect( callback ).toHaveBeenCalledTimes( 1 );
				expect(
					callback.mock.calls[ 0 ][ 0 ].map(
						( item: Data ) => item.id
					)
				).toEqual( [ 2 ] );
			} );

			it( 'calls the action callback when the action button is clicked', async () => {
				await render( <Picker actions={ multiSelectActions } /> );

				const user = userEvent.setup();
				const options = screen.getAllByRole( 'option' );

				// Select multiple items
				await user.click( options[ 0 ] );
				await user.click( options[ 1 ] );

				expect( options[ 0 ] ).toHaveAttribute(
					'aria-selected',
					'true'
				);
				expect( options[ 1 ] ).toHaveAttribute(
					'aria-selected',
					'true'
				);

				// Third item should remain unselected
				expect( options[ 2 ] ).toHaveAttribute(
					'aria-selected',
					'false'
				);

				// Find the action button with correct label within the action buttons container
				const confirmButton = screen.getByRole( 'button', {
					name: 'Confirm',
				} );
				expect( confirmButton ).toBeInTheDocument();

				// Clear any previous calls and click the action button
				multiSelectCallback.mockClear();
				await user.click( confirmButton );

				// Verify the callback was called with correct parameters for multi-selection
				expect( multiSelectCallback ).toHaveBeenCalledTimes( 1 );
			} );

			it( 'maintains the selected items when navigating between pages for a paginated view', async () => {
				// Create a component with pagination (2 items per page)
				await render(
					<Picker
						actions={ multiSelectActions }
						view={ {
							type: LAYOUT_PICKER_GRID,
							fields: [],
							titleField: 'title',
							mediaField: 'image',
							search: '',
							page: 1,
							perPage: 2, // Only 2 items per page to force pagination
							filters: [],
						} }
					/>
				);

				const user = userEvent.setup();
				const listbox = screen.getByRole( 'listbox' );

				// Page 1: Select first item
				let options = within( listbox ).getAllByRole( 'option' );
				expect( options ).toHaveLength( 2 ); // Should show 2 items per page

				await user.click( options[ 0 ] );
				expect( options[ 0 ] ).toHaveAttribute(
					'aria-selected',
					'true'
				);
				expect( onChangeSelection ).toHaveBeenCalledWith( [
					data[ 0 ].id.toString(),
				] );

				// Navigate to page 2
				const nextButton = screen.getByRole( 'button', {
					name: /next/i,
				} );
				await user.click( nextButton );

				// The selection lives on page 1; the action stays available.
				expect(
					screen.getByRole( 'button', { name: 'Confirm' } )
				).not.toHaveAttribute( 'aria-disabled', 'true' );

				// Page 2: Select another item
				options = within( listbox ).getAllByRole( 'option' );
				expect( options ).toHaveLength( 1 ); // Page 2 should have 1 item (item 3)

				await user.click( options[ 0 ] );
				expect( options[ 0 ] ).toHaveAttribute(
					'aria-selected',
					'true'
				);
				expect( onChangeSelection ).toHaveBeenCalledWith( [
					data[ 0 ].id.toString(),
					data[ 2 ].id.toString(),
				] );

				// Go back to page 1
				const prevButton = screen.getByRole( 'button', {
					name: /previous/i,
				} );
				await user.click( prevButton );

				// Verify first item is still selected
				options = within( listbox ).getAllByRole( 'option' );
				expect( options[ 0 ] ).toHaveAttribute(
					'aria-selected',
					'true'
				);
			} );
		} );

		describe( 'without media', () => {
			const mediaFields: Field< Data >[] = [
				...defaultFields,
				{
					id: 'image',
					label: 'Image',
					render: () => <img alt="" />,
				},
			];

			it.each( [
				[ 'there is no media field', {}, defaultFields ],
				[
					'the media is hidden',
					{ showMedia: false } as Partial< View >,
					mediaFields,
				],
			] )(
				'shows the selection of an item when %s',
				async ( _, view, fields ) => {
					await render(
						<Picker multiselect view={ view } fields={ fields } />
					);

					await page.getByRole( 'option' ).nth( 0 ).click();

					// The checkbox is hidden from assistive technology, since the
					// option itself is selected.
					await expect
						.element(
							page.getByRole( 'checkbox', {
								includeHidden: true,
								name: 'Select Hello World',
							} )
						)
						.toBeChecked();
					await expect
						.element(
							page.getByRole( 'checkbox', {
								includeHidden: true,
								name: 'Select Homepage',
							} )
						)
						.not.toBeChecked();
				}
			);
		} );

		describe( 'media fit', () => {
			// Both the flat and grouped branches put the class on the listbox:
			// the flat branch renders `GridItems` as the listbox itself, and
			// the grouped one nests its per-group grids inside it.
			it( 'crops previews by default', async () => {
				await render( <Picker /> );
				expect( screen.getByRole( 'listbox' ) ).not.toHaveClass(
					'has-media-fit-contain'
				);
			} );

			it( 'fits previews when configured to contain', async () => {
				await render(
					<Picker
						view={
							{
								layout: { mediaFit: 'contain' },
							} as Partial< ViewPickerGrid >
						}
					/>
				);
				expect( screen.getByRole( 'listbox' ) ).toHaveClass(
					'has-media-fit-contain'
				);
			} );

			it( 'ignores an unsupported value and falls back to cropping', async () => {
				await render(
					<Picker
						view={
							{
								// Deliberately outside the `MediaFit` union.
								layout: { mediaFit: 'fill' },
							} as unknown as Partial< ViewPickerGrid >
						}
					/>
				);
				expect( screen.getByRole( 'listbox' ) ).not.toHaveClass(
					'has-media-fit-contain'
				);
			} );

			it( 'applies the fit when the data is grouped', async () => {
				await render(
					<Picker
						fields={ groupingFields }
						view={
							{
								groupBy: { field: 'parity', direction: 'asc' },
								layout: { mediaFit: 'contain' },
							} as Partial< ViewPickerGrid >
						}
					/>
				);

				expect( screen.getByRole( 'listbox' ) ).toHaveClass(
					'has-media-fit-contain'
				);
			} );
		} );
	} );

	describe.each( [
		[ 'picker grid', LAYOUT_PICKER_GRID ],
		[ 'picker table', LAYOUT_PICKER_TABLE ],
		[ 'picker activity', LAYOUT_PICKER_ACTIVITY ],
	] as const )( 'Range selection (%s)', ( _layoutName, layout ) => {
		it( 'selects the range between the clicked item and the Shift-clicked item', async () => {
			await render(
				<Picker actions={ multiSelectActions } layout={ layout } />
			);

			const user = userEvent.setup();
			const options = screen.getAllByRole( 'option' );

			await user.click( options[ 0 ] );

			await user.keyboard( '{Shift>}' );
			await user.click( options[ 2 ] );
			await user.keyboard( '{/Shift}' );

			expect( options[ 0 ] ).toHaveAttribute( 'aria-selected', 'true' );
			expect( options[ 1 ] ).toHaveAttribute( 'aria-selected', 'true' );
			expect( options[ 2 ] ).toHaveAttribute( 'aria-selected', 'true' );
			expect( onChangeSelection ).toHaveBeenLastCalledWith( [
				data[ 0 ].id.toString(),
				data[ 1 ].id.toString(),
				data[ 2 ].id.toString(),
			] );
		} );

		it( 'redefines the range from the anchor when consecutive Shift+Clicks reverse direction', async () => {
			await render(
				<Picker actions={ multiSelectActions } layout={ layout } />
			);

			const user = userEvent.setup();
			const options = screen.getAllByRole( 'option' );

			// The plain click anchors the range on the second item.
			await user.click( options[ 1 ] );

			await user.keyboard( '{Shift>}' );
			await user.click( options[ 2 ] );
			await user.click( options[ 0 ] );
			await user.keyboard( '{/Shift}' );

			// The anchor stayed on the second item, so reversing direction
			// replaces the previous range rather than extending it.
			expect( options[ 0 ] ).toHaveAttribute( 'aria-selected', 'true' );
			expect( options[ 1 ] ).toHaveAttribute( 'aria-selected', 'true' );
			expect( options[ 2 ] ).toHaveAttribute( 'aria-selected', 'false' );
			expect( onChangeSelection ).toHaveBeenLastCalledWith( [
				data[ 0 ].id.toString(),
				data[ 1 ].id.toString(),
			] );
		} );

		it( 'selects only the Shift-clicked item when the picker is single-select', async () => {
			await render(
				<Picker actions={ singleSelectActions } layout={ layout } />
			);

			const user = userEvent.setup();
			const options = screen.getAllByRole( 'option' );

			await user.click( options[ 0 ] );

			await user.keyboard( '{Shift>}' );
			await user.click( options[ 2 ] );
			await user.keyboard( '{/Shift}' );

			expect( options[ 0 ] ).toHaveAttribute( 'aria-selected', 'false' );
			expect( options[ 1 ] ).toHaveAttribute( 'aria-selected', 'false' );
			expect( options[ 2 ] ).toHaveAttribute( 'aria-selected', 'true' );
			expect( onChangeSelection ).toHaveBeenLastCalledWith( [
				data[ 2 ].id.toString(),
			] );
		} );

		it( 'extends the range in rendered order when grouping reorders the data', async () => {
			await render(
				<Picker
					actions={ multiSelectActions }
					layout={ layout }
					fields={ groupingFields }
					view={ {
						groupBy: { field: 'parity', direction: 'asc' },
					} }
				/>
			);

			const user = userEvent.setup();
			const options = screen.getAllByRole( 'option' );

			await user.click( options[ 0 ] );

			await user.keyboard( '{Shift>}' );
			await user.click( options[ 1 ] );
			await user.keyboard( '{/Shift}' );

			// The two clicked items are rendered neighbours but sit at either
			// end of `data`, so a range following `data` order would have
			// swept up the item in between.
			expect( options[ 2 ] ).toHaveAttribute( 'aria-selected', 'false' );
			expect( onChangeSelection ).toHaveBeenLastCalledWith( [
				data[ 0 ].id.toString(),
				data[ 2 ].id.toString(),
			] );
		} );
	} );

	describe( 'Footer composition', () => {
		it( 'renders the parts composed inside the footer and the pagination', async () => {
			await render(
				<Picker actions={ singleSelectActions } view={ { perPage: 2 } }>
					<DataViewsPicker.Layout />
					<DataViewsPicker.Footer>
						<DataViewsPicker.Pagination>
							<DataViewsPicker.PageSelect />
						</DataViewsPicker.Pagination>
						<DataViewsPicker.Actions />
					</DataViewsPicker.Footer>
				</Picker>
			);

			// The page select and the action render in place of the default
			// footer parts: no selection info, no previous/next buttons.
			const pageSelect = screen.getByRole( 'combobox', {
				name: 'Current page',
			} );
			expect( pageSelect ).toHaveTextContent( '1' );
			expect(
				screen.getByRole( 'button', { name: 'Confirm' } )
			).toBeInTheDocument();
			expect(
				screen.queryByText( '2 of 3 items' )
			).not.toBeInTheDocument();
			expect(
				screen.queryByRole( 'button', { name: 'Next page' } )
			).not.toBeInTheDocument();

			// The page select paginates on its own.
			const user = userEvent.setup();
			await user.click( pageSelect );
			await user.click(
				await screen.findByRole( 'option', { name: '2' } )
			);
			expect( pageSelect ).toHaveTextContent( '2' );
			expect(
				within( screen.getByRole( 'listbox' ) ).getAllByRole( 'option' )
			).toHaveLength( 1 );
		} );

		it( 'renders the composed children when no default part has anything to show', async () => {
			// Without actions and with every item on one page, the default
			// selection info, pagination and actions all render nothing. The
			// children belong to the consumer, so they render regardless.
			await render(
				<Picker>
					<DataViewsPicker.Layout />
					<DataViewsPicker.Footer>
						<span>Upload status</span>
					</DataViewsPicker.Footer>
				</Picker>
			);

			expect( screen.getByText( 'Upload status' ) ).toBeInTheDocument();
		} );

		it( 'renders no footer at all when the default contents have nothing to show', async () => {
			const { container } = await render( <Picker /> );

			// Without actions and with every item on one page each default part
			// renders nothing, so the row goes too rather than keep its border
			// and padding. A row that is not there has nothing for a role or a
			// text query to find.
			// eslint-disable-next-line testing-library/no-node-access
			const footer = container.querySelector( '.dataviews-footer' );
			expect( footer ).toBeNull();
		} );

		it( "keeps a composed part's own className next to the built-in one", async () => {
			// Placing a composed footer is the consumer's business, so each
			// part takes a className rather than leaving them to wrap it or to
			// lean on a rule over whichever part renders on its own.
			const { container } = await render(
				<Picker actions={ singleSelectActions } view={ { perPage: 2 } }>
					<DataViewsPicker.Layout />
					<DataViewsPicker.Footer className="my-footer">
						<DataViewsPicker.Pagination className="my-pagination">
							<DataViewsPicker.PageSelect className="my-page-select" />
							<DataViewsPicker.PageNavigation className="my-page-navigation" />
						</DataViewsPicker.Pagination>
						<DataViewsPicker.Actions className="my-actions" />
					</DataViewsPicker.Footer>
				</Picker>
			);

			for ( const [ ownClass, builtInClass ] of [
				[ 'my-footer', 'dataviews-footer' ],
				[ 'my-pagination', 'dataviews-pagination' ],
				[ 'my-page-select', 'dataviews-pagination__page-select' ],
				[
					'my-page-navigation',
					'dataviews-pagination__page-navigation',
				],
				[ 'my-actions', 'dataviews-picker-footer__actions' ],
			] ) {
				// eslint-disable-next-line testing-library/no-node-access
				const element = container.querySelector( `.${ ownClass }` );
				expect( element ).not.toBeNull();
				expect( element ).toHaveClass( builtInClass );
			}
		} );
	} );

	describe.each( [
		[ 'picker grid', LAYOUT_PICKER_GRID ],
		[ 'picker table', LAYOUT_PICKER_TABLE ],
		[ 'picker activity', LAYOUT_PICKER_ACTIVITY ],
	] as const )( 'Listbox semantics (%s)', ( _layoutName, layout ) => {
		it( 'labels the listbox with the `itemListLabel` prop', async () => {
			const testLabel = 'Select an item';
			await render( <Picker label={ testLabel } layout={ layout } /> );

			expect(
				screen.getByRole( 'listbox', { name: testLabel } )
			).toBeInTheDocument();
		} );

		it( 'marks the listbox as multiselectable for a multi-select picker', async () => {
			await render(
				<Picker actions={ multiSelectActions } layout={ layout } />
			);

			expect( screen.getByRole( 'listbox' ) ).toHaveAttribute(
				'aria-multiselectable',
				'true'
			);
		} );
	} );

	describe( 'Table layout', () => {
		it( 'renders the table as a `listbox` that holds `aria-activedescendant`, with rows as `option` roles', async () => {
			await render( <Picker layout={ LAYOUT_PICKER_TABLE } /> );

			const listbox = screen.getByRole( 'listbox' );
			const options = screen.getAllByRole( 'option' );
			expect( options ).toHaveLength( data.length );

			// Screen readers only announce the active row when the element
			// that holds `aria-activedescendant` is the one with the
			// `listbox` role, so the two have to be on the same element.
			expect( listbox ).toHaveAttribute( 'tabindex', '0' );
			expect( listbox.tagName ).toBe( 'TABLE' );
			// eslint-disable-next-line testing-library/no-node-access
			expect( listbox.querySelector( '[aria-activedescendant]' ) ).toBe(
				null
			);

			const user = userEvent.setup();
			listbox.focus();
			expect( listbox ).toHaveAttribute(
				'aria-activedescendant',
				options[ 0 ].id
			);

			await user.keyboard( '{ArrowDown}' );
			expect( listbox ).toHaveAttribute(
				'aria-activedescendant',
				options[ 1 ].id
			);
		} );

		it( 'keeps the rows of every group in a single listbox that arrow keys traverse', async () => {
			await render(
				<Picker
					layout={ LAYOUT_PICKER_TABLE }
					fields={ groupingFields }
					view={ {
						groupBy: { field: 'parity', direction: 'asc' },
					} }
				/>
			);

			// One listbox for the whole table, with a labelled `group` per
			// group rather than a listbox of its own.
			const listbox = screen.getByRole( 'listbox' );
			const groups = within( listbox ).getAllByRole( 'group' );
			expect( groups ).toHaveLength( 2 );
			expect( groups[ 0 ] ).toHaveAccessibleName( 'Parity: odd' );
			expect( groups[ 1 ] ).toHaveAccessibleName( 'Parity: even' );

			const options = within( listbox ).getAllByRole( 'option' );
			expect( options ).toHaveLength( data.length );

			// The last row of the first group and the first row of the
			// second one are neighbours for arrow key navigation.
			const user = userEvent.setup();
			listbox.focus();
			await user.keyboard( '{ArrowDown}{ArrowDown}' );
			expect( listbox ).toHaveAttribute(
				'aria-activedescendant',
				options[ 2 ].id
			);
		} );

		it( 'reaches the row list before its own column header menus', async () => {
			await render( <Picker layout={ LAYOUT_PICKER_TABLE } /> );

			const listbox = screen.getByRole( 'listbox' );
			const user = userEvent.setup();

			// The `table` is the composite, and an element precedes its own
			// descendants in tab order, so the row list takes the tab stop
			// ahead of the column header menus and Tab moves into them rather
			// than out of the table.
			listbox.focus();
			expect( listbox ).toHaveFocus();

			await user.keyboard( '{Tab}' );
			expect(
				within( listbox ).getAllByRole( 'button' )[ 0 ]
			).toHaveFocus();
		} );

		it( 'does not render a column for a field id without a field definition', async () => {
			const { container } = await render(
				<Picker
					layout={ LAYOUT_PICKER_TABLE }
					fields={ [
						{ id: 'title', label: 'Title' },
						{ id: 'order', label: 'Order' },
					] }
					view={ { fields: [ 'order', 'missing' ] } }
				/>
			);

			// The picker table marks its rows and cells as presentational, so
			// they have no queryable role.
			// eslint-disable-next-line testing-library/no-node-access
			const headers = container.querySelectorAll( 'thead th' );
			// The checkbox column, the primary (title) column and the order
			// column.
			expect( headers ).toHaveLength( 3 );
			expect( headers[ 2 ] ).toHaveTextContent( 'Order' );

			for ( const option of screen.getAllByRole( 'option' ) ) {
				// eslint-disable-next-line testing-library/no-node-access
				expect( option.querySelectorAll( 'td' ) ).toHaveLength( 3 );
			}
		} );

		it( 'disables moving right for the last column when a field id without a field definition follows it', async () => {
			const user = userEvent.setup();
			await render(
				<Picker
					layout={ LAYOUT_PICKER_TABLE }
					fields={ [
						{ id: 'title', label: 'Title' },
						{ id: 'order', label: 'Order' },
					] }
					view={ { fields: [ 'order', 'missing' ] } }
				/>
			);

			await user.click( screen.getByRole( 'button', { name: 'Order' } ) );

			// `order` is the last rendered column, so it can't move right even
			// though a skipped id follows it in `view.fields`.
			expect(
				await screen.findByRole( 'menuitem', { name: 'Move right' } )
			).toHaveAttribute( 'aria-disabled', 'true' );
		} );
	} );

	describe( 'Default layouts', () => {
		/**
		 * A minimal Picker that intentionally omits the `defaultLayouts` prop so
		 * that DataViewsPicker falls back to its internal DEFAULT_PICKER_LAYOUTS
		 * constant ({ pickerGrid: true, pickerTable: true }).
		 */
		function PickerWithoutDefaultLayouts() {
			const [ view, setView ] = useState< View >( {
				type: LAYOUT_PICKER_GRID,
				fields: [],
				titleField: 'title',
				mediaField: 'image',
				search: '',
				page: 1,
				perPage: 10,
				filters: [],
			} satisfies ViewPickerGrid );

			const [ selection, setSelection ] = useState< string[] >( [] );

			const { data: shownData, paginationInfo } = useMemo( () => {
				return filterSortAndPaginate( data, view, [] );
			}, [ view ] );

			return (
				<DataViewsPicker
					getItemId={ ( item: Data ) => item.id.toString() }
					paginationInfo={ paginationInfo }
					data={ shownData }
					view={ view }
					fields={ [] }
					onChangeView={ setView }
					selection={ selection }
					onChangeSelection={ setSelection }
					// No `defaultLayouts` prop falls back to DEFAULT_PICKER_LAYOUTS
				/>
			);
		}

		it( 'renders both picker layout options when defaultLayouts is not provided', async () => {
			await render( <PickerWithoutDefaultLayouts /> );

			const user = userEvent.setup();

			// Both picker layouts are available, so the Layout switcher button
			// (rendered by ViewTypeMenu) must be present.
			const layoutButton = screen.getByRole( 'button', {
				name: 'Layout',
			} );
			expect( layoutButton ).toBeInTheDocument();

			// Open the layout menu.
			await user.click( layoutButton );

			// Both "Grid" and "Table" picker layout options must appear in the menu.
			expect(
				await screen.findByRole( 'menuitemradio', { name: 'Grid' } )
			).toBeInTheDocument();
			expect(
				screen.getByRole( 'menuitemradio', { name: 'Table' } )
			).toBeInTheDocument();

			// The Activity layout is opt-in and must not appear by default.
			expect(
				screen.queryByRole( 'menuitemradio', { name: 'Activity' } )
			).not.toBeInTheDocument();

			// The grid layout is active by default.
			expect(
				screen.getByRole( 'menuitemradio', { name: 'Grid' } )
			).toBeChecked();
			expect(
				screen.getByRole( 'menuitemradio', { name: 'Table' } )
			).not.toBeChecked();
		} );
	} );
} );
