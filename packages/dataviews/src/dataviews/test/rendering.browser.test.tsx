import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffect, useState } from '@wordpress/element';
import '@wordpress/theme/design-tokens.css';
import '@wordpress/components/src/button/style.scss';
import DataViews from '../index';
import type { Action, Field, View } from '../../types';
import '../../style.scss';

/*
 * An interaction should only re-render the items it changes: selecting an
 * item, hovering it, scrolling the view or re-rendering the component that
 * renders `DataViews` must not re-render every item. These tests count the
 * renders of each item to keep it that way.
 */

const initialViewport = {
	width: window.innerWidth,
	height: window.innerHeight,
};
beforeEach( async () => {
	await page.viewport( 1280, 900 );
	renderedItems.clear();
	mountCounts.clear();
} );
afterEach( async () => {
	await page.viewport( initialViewport.width, initialViewport.height );
} );

type Item = { id: string; title: string; author: string };

const items: Item[] = Array.from( { length: 12 }, ( _, index ) => ( {
	id: `${ index + 1 }`,
	title: `Item ${ index + 1 }`,
	author: `Author ${ ( index % 3 ) + 1 }`,
} ) );

// The ids of the items rendered since the last `renderedItems.clear()`.
const renderedItems = new Set< string >();

// How many times each item mounted since the last `mountCounts.clear()`.
const mountCounts = new Map< string, number >();

// Reports each time it renders, which happens whenever the item it is rendered
// in does, and each time it mounts.
function RenderProbe( { id }: { id: string } ) {
	useEffect( () => {
		renderedItems.add( id );
	} );
	useEffect( () => {
		mountCounts.set( id, ( mountCounts.get( id ) ?? 0 ) + 1 );
	}, [ id ] );
	return null;
}

const fields: Field< Item >[] = [
	{
		id: 'title',
		label: 'Title',
		type: 'text',
		render: ( { item } ) => (
			<>
				<RenderProbe id={ item.id } />
				{ item.title }
			</>
		),
	},
	{ id: 'author', label: 'Author', type: 'text' },
];

const actions: Action< Item >[] = [
	{ id: 'view', label: 'View', isPrimary: true, callback: () => {} },
	{ id: 'edit', label: 'Edit', supportsBulk: true, callback: () => {} },
];

const defaultLayouts = { table: {}, grid: {}, list: {} };

function Harness( {
	view: initialView,
	selection: initialSelection = [],
	data = items,
	onChangeSelection,
	onClickItem,
}: {
	view: View;
	selection?: string[];
	data?: Item[];
	onChangeSelection?: ( selection: string[] ) => void;
	onClickItem?: ( item: Item ) => void;
} ) {
	const [ view, setView ] = useState< View >( initialView );
	const [ selection, setSelection ] = useState( initialSelection );
	const [ width, setWidth ] = useState( 1000 );
	const [ , setRenders ] = useState( 0 );
	return (
		<>
			<button onClick={ () => setRenders( ( count ) => count + 1 ) }>
				Render again
			</button>
			<button onClick={ () => setWidth( ( value ) => value - 4 ) }>
				Shrink
			</button>
			<button onClick={ () => setWidth( ( value ) => value / 2 ) }>
				Halve
			</button>
			<div
				style={ {
					height: 300,
					width,
					display: 'flex',
					flexDirection: 'column',
				} }
			>
				{ /*
				 * The props that consumers commonly create on every render
				 * (`paginationInfo` and the callbacks) are created on every
				 * render here as well.
				 */ }
				<DataViews
					data={ data }
					fields={ fields }
					view={ view }
					onChangeView={ ( newView ) => setView( newView ) }
					actions={ actions }
					paginationInfo={ {
						totalItems: data.length,
						totalPages: 1,
					} }
					selection={ selection }
					onChangeSelection={ ( newSelection ) => {
						setSelection( newSelection );
						onChangeSelection?.( newSelection );
					} }
					onClickItem={
						onClickItem
							? ( item ) => onClickItem( item )
							: undefined
					}
					defaultLayouts={ defaultLayouts }
				/>
			</div>
		</>
	);
}

const tableView: View = {
	type: 'table',
	titleField: 'title',
	fields: [ 'author' ],
	page: 1,
	perPage: 20,
};
const gridView: View = {
	type: 'grid',
	titleField: 'title',
	fields: [ 'author' ],
	page: 1,
	perPage: 20,
};
const listView: View = {
	type: 'list',
	titleField: 'title',
	fields: [ 'author' ],
	page: 1,
	perPage: 20,
};

// Waits for the renders an interaction schedules, observers included.
async function settle() {
	for ( let frame = 0; frame < 3; frame++ ) {
		await new Promise( ( resolve ) => requestAnimationFrame( resolve ) );
	}
}

async function renderedAfter( interaction: () => Promise< unknown > ) {
	await settle();
	renderedItems.clear();
	await interaction();
	await settle();
	return [ ...renderedItems ].sort( ( a, b ) => Number( a ) - Number( b ) );
}

function checkbox( name: string ) {
	return page.getByRole( 'checkbox', { name, exact: true } );
}

// The rows of the grid are empty elements that own their items through
// `aria-owns`, so the locators take them for hidden.
const gridRows = () =>
	page.getByRole( 'row', { includeHidden: true } ).elements();

describe( 'DataViews rendering', () => {
	describe( 'table layout', () => {
		it( 'only re-renders the row whose selection changes', async () => {
			const user = userEvent.setup();
			await render( <Harness view={ tableView } /> );

			expect(
				await renderedAfter( () =>
					user.click( checkbox( 'Select Item 3' ) )
				)
			).toEqual( [ '3' ] );
			await expect.element( checkbox( 'Select Item 3' ) ).toBeChecked();

			expect(
				await renderedAfter( () =>
					user.click( checkbox( 'Select Item 5' ) )
				)
			).toEqual( [ '5' ] );

			expect(
				await renderedAfter( () =>
					user.click( checkbox( 'Select Item 3' ) )
				)
			).toEqual( [ '3' ] );
			await expect
				.element( checkbox( 'Select Item 3' ) )
				.not.toBeChecked();
		} );

		it( 'only re-renders the rows a Shift+Click range adds', async () => {
			const user = userEvent.setup();
			const onChangeSelection = vi.fn();
			await render(
				<Harness
					view={ tableView }
					onChangeSelection={ onChangeSelection }
				/>
			);

			await user.click( checkbox( 'Select Item 2' ) );
			expect(
				await renderedAfter( () =>
					user.click( checkbox( 'Select Item 5' ), {
						modifiers: [ 'Shift' ],
					} )
				)
			).toEqual( [ '3', '4', '5' ] );
			expect( onChangeSelection ).toHaveBeenLastCalledWith( [
				'2',
				'3',
				'4',
				'5',
			] );

			// The handlers of the rows that did not re-render still act on
			// the current selection.
			await user.click( checkbox( 'Select Item 9' ), {
				modifiers: [ 'ControlOrMeta' ],
			} );
			expect( onChangeSelection ).toHaveBeenLastCalledWith( [
				'2',
				'3',
				'4',
				'5',
				'9',
			] );
		} );

		it( 'does not re-render the rows when the component that renders it does', async () => {
			const user = userEvent.setup();
			await render(
				<Harness view={ tableView } onClickItem={ () => {} } />
			);

			expect(
				await renderedAfter( () =>
					user.click(
						page.getByRole( 'button', { name: 'Render again' } )
					)
				)
			).toEqual( [] );
		} );

		it( 'does not re-render the rows when it scrolls', async () => {
			const { container } = await render(
				<Harness view={ tableView } />
			);
			// Direct DOM access is intentional: the scroll listener is
			// attached to this internal layout container.
			const layout = container.querySelector< HTMLElement >(
				'.dataviews-layout__container'
			)!;
			expect( layout.scrollHeight ).toBeGreaterThan(
				layout.clientHeight
			);

			expect(
				await renderedAfter( async () => {
					layout.scrollTop = 60;
				} )
			).toEqual( [] );
			// The header reacted to the scroll, so the table did render.
			expect( container.querySelector( 'thead' ) ).toHaveClass(
				'dataviews-view-table__thead--stuck'
			);
		} );

		it( 'does not re-render the rows when the view changes in a way that does not affect them', async () => {
			const user = userEvent.setup();
			await render( <Harness view={ tableView } /> );

			// The harness does not filter the data, so searching only
			// changes the view.
			const search = page.getByRole( 'searchbox', { name: 'Search' } );
			expect(
				await renderedAfter( async () => {
					await user.fill( search, 'item' );
					// The search is applied to the view after a delay.
					await new Promise( ( resolve ) =>
						setTimeout( resolve, 400 )
					);
				} )
			).toEqual( [] );
			await expect.element( search ).toHaveValue( 'item' );
		} );

		it( 'toggles an item on top of the selected items that are in the data', async () => {
			const user = userEvent.setup();
			const onChangeSelection = vi.fn();
			await render(
				<Harness
					view={ tableView }
					selection={ [ '1', 'not-in-the-data' ] }
					onChangeSelection={ onChangeSelection }
				/>
			);

			await user.click( checkbox( 'Select Item 2' ) );
			expect( onChangeSelection ).toHaveBeenLastCalledWith( [
				'1',
				'2',
			] );
		} );

		it( 'gives the items to the callbacks as they were provided', async () => {
			const user = userEvent.setup();
			const onClickItem = vi.fn();
			await render(
				<Harness view={ tableView } onClickItem={ onClickItem } />
			);

			await user.click( page.getByText( 'Item 4', { exact: true } ) );
			expect( onClickItem ).toHaveBeenCalledTimes( 1 );
			expect( onClickItem.mock.calls[ 0 ][ 0 ] ).toBe( items[ 3 ] );
		} );
	} );

	describe( 'grid layout', () => {
		it( 'only re-renders the item whose selection changes', async () => {
			const user = userEvent.setup();
			await render( <Harness view={ gridView } /> );

			// The checkbox of an item shows when the item is hovered.
			await user.hover( page.getByText( 'Item 2', { exact: true } ) );
			await user.click( checkbox( 'Select Item 2' ) );
			await expect.element( checkbox( 'Select Item 2' ) ).toBeChecked();

			expect(
				await renderedAfter( () =>
					user.click( checkbox( 'Select Item 2' ) )
				)
			).toEqual( [ '2' ] );
			await expect
				.element( checkbox( 'Select Item 2' ) )
				.not.toBeChecked();

			// Selecting another item also moves the active item of the grid
			// to it, which does not re-render the item that was active.
			await user.hover( page.getByText( 'Item 5', { exact: true } ) );
			expect(
				await renderedAfter( () =>
					user.click( checkbox( 'Select Item 5' ) )
				)
			).toEqual( [ '5' ] );
		} );

		it( 'mounts each item once', async () => {
			await render( <Harness view={ gridView } /> );
			await settle();

			// More than one column, so the items are not in the rows they
			// would be in before the width of the grid is known.
			expect( gridRows().length ).toBeLessThan( items.length );
			expect( [ ...mountCounts.values() ] ).toEqual(
				items.map( () => 1 )
			);
		} );

		it( 'does not re-render the items when it is resized without changing the number of columns', async () => {
			const user = userEvent.setup();
			await render( <Harness view={ gridView } /> );
			const rowCount = gridRows().length;
			expect( rowCount ).toBeGreaterThan( 0 );

			expect(
				await renderedAfter( () =>
					user.click( page.getByRole( 'button', { name: 'Shrink' } ) )
				)
			).toEqual( [] );
			expect( gridRows() ).toHaveLength( rowCount );
		} );

		it( 'keeps the items mounted when the number of columns changes', async () => {
			const user = userEvent.setup();
			await render( <Harness view={ gridView } /> );
			await settle();
			const rowCount = gridRows().length;
			mountCounts.clear();

			await user.click( page.getByRole( 'button', { name: 'Halve' } ) );
			await settle();

			expect( gridRows().length ).toBeGreaterThan( rowCount );
			expect( [ ...mountCounts.values() ] ).toEqual( [] );
		} );

		it( 'does not re-render the items when the component that renders it does', async () => {
			const user = userEvent.setup();
			await render(
				<Harness view={ gridView } onClickItem={ () => {} } />
			);

			expect(
				await renderedAfter( () =>
					user.click(
						page.getByRole( 'button', { name: 'Render again' } )
					)
				)
			).toEqual( [] );
		} );
	} );

	describe( 'list layout', () => {
		it( 'only re-renders the items whose selection changes', async () => {
			const user = userEvent.setup();
			const onChangeSelection = vi.fn();
			await render(
				<Harness
					view={ listView }
					onChangeSelection={ onChangeSelection }
				/>
			);

			expect(
				await renderedAfter( () =>
					user.click(
						page.getByRole( 'button', {
							name: 'Item 3',
							exact: true,
						} )
					)
				)
			).toEqual( [ '3' ] );
			expect( onChangeSelection ).toHaveBeenLastCalledWith( [ '3' ] );

			expect(
				await renderedAfter( () =>
					user.click(
						page.getByRole( 'button', {
							name: 'Item 6',
							exact: true,
						} )
					)
				)
			).toEqual( [ '3', '6' ] );
			expect( onChangeSelection ).toHaveBeenLastCalledWith( [ '6' ] );
		} );

		it( 'shows the primary action of the hovered item without re-rendering it', async () => {
			const user = userEvent.setup();
			await render( <Harness view={ listView } /> );
			const row = page.getByRole( 'row' ).nth( 1 );
			// The cell of the primary action is collapsed until the item is
			// hovered.
			const primaryActionWidth = () =>
				row
					.getByRole( 'gridcell' )
					.nth( 1 )
					.element()
					.getBoundingClientRect().width;

			// Move the pointer away from the list: it stays where the
			// previous test left it.
			await user.hover(
				page.getByRole( 'button', { name: 'Render again' } )
			);
			expect( primaryActionWidth() ).toBe( 0 );

			expect( await renderedAfter( () => user.hover( row ) ) ).toEqual(
				[]
			);
			expect( primaryActionWidth() ).toBeGreaterThan( 0 );

			// It stays visible while the pointer is in the actions menu of
			// the item, which is rendered outside of it.
			await user.click( row.getByRole( 'button', { name: 'Actions' } ) );
			await user.hover( page.getByRole( 'menuitem', { name: 'Edit' } ) );
			expect( primaryActionWidth() ).toBeGreaterThan( 0 );
		} );

		it( 'keeps the active item when the component that renders it re-renders', async () => {
			const user = userEvent.setup();
			await render( <Harness view={ listView } /> );

			await user.click(
				page.getByRole( 'button', { name: 'Item 2', exact: true } )
			);
			await user.keyboard( '{ArrowDown}' );
			await expect
				.element(
					page.getByRole( 'button', { name: 'Item 3', exact: true } )
				)
				.toHaveFocus();

			expect(
				await renderedAfter( async () => {
					// Without moving the focus, as a click would.
					page.getByRole( 'button', { name: 'Render again' } )
						.element()
						.dispatchEvent(
							new MouseEvent( 'click', { bubbles: true } )
						);
				} )
			).toEqual( [] );
			// The selected item did not take the active item back.
			await user.keyboard( '{ArrowDown}' );
			await expect
				.element(
					page.getByRole( 'button', { name: 'Item 4', exact: true } )
				)
				.toHaveFocus();
		} );
	} );

	describe( 'infinite scroll', () => {
		it( 'does not re-render the items when the component that renders it does', async () => {
			const user = userEvent.setup();
			await render(
				<Harness
					view={ {
						...gridView,
						page: undefined,
						startPosition: 1,
						infiniteScrollEnabled: true,
					} }
				/>
			);

			expect(
				await renderedAfter( () =>
					user.click(
						page.getByRole( 'button', { name: 'Render again' } )
					)
				)
			).toEqual( [] );
		} );
	} );
} );
