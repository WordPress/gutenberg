import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMemo, useState } from '@wordpress/element';
import DataViews from '../index';
import { LAYOUT_LIST, LAYOUT_TABLE } from '../../constants';
import filterSortAndPaginate from '../../utils/filter-sort-and-paginate';
import type { ItemMoveArgs, SupportedLayouts, View } from '../../types';

globalThis.wpVitest.mockMatchMedia();
globalThis.wpVitest.mockPointerEvent();
globalThis.wpVitest.mockCSSSupports();
globalThis.wpVitest.mockResizeObserver();
globalThis.wpVitest.mockScrollIntoView();

type Data = {
	id: number;
	title: string;
	order: number;
};

const DEFAULT_VIEW: View = {
	type: LAYOUT_TABLE,
	search: '',
	page: 1,
	perPage: 10,
	layout: {},
	filters: [],
	sort: { field: 'order', direction: 'asc' },
};

const fields = [
	{
		id: 'title',
		label: 'Title',
		type: 'text' as const,
		enableGlobalSearch: true,
	},
	{
		id: 'order',
		label: 'Order',
		type: 'integer' as const,
		enableSorting: 'manual' as const,
	},
];

const initialData: Data[] = [
	{ id: 1, title: 'First', order: 0 },
	{ id: 2, title: 'Second', order: 1 },
	{ id: 3, title: 'Third', order: 2 },
];

const defaultLayouts: SupportedLayouts = {
	[ LAYOUT_TABLE ]: true,
	[ LAYOUT_LIST ]: true,
};

/**
 * A DataViews wrapper whose data updates when items are moved, sorting by
 * the manual `order` field: the classic consumer of the reordering API.
 */
function DataViewWithManualOrder( {
	initialView = DEFAULT_VIEW,
	layout = LAYOUT_TABLE,
	onMoveItem: onMoveItemProp,
	items: initialItems = initialData,
}: {
	initialView?: View;
	layout?: typeof LAYOUT_TABLE | typeof LAYOUT_LIST;
	onMoveItem?: ( args: ItemMoveArgs< Data > ) => void;
	items?: Data[];
} ) {
	const [ data, setData ] = useState( initialItems );
	const [ view, setView ] = useState< View >( {
		...initialView,
		type: layout,
		fields: [ 'title', 'order' ],
	} );
	const onMoveItem =
		onMoveItemProp ??
		( ( ( { source, target, position }: ItemMoveArgs< Data > ) => {
			setData( ( currentData ) => {
				// Items are identified by id: the objects DataViews signals
				// with may be enriched copies of the consumer data.
				const sourceId = source.id.toString();
				const targetId = target.id.toString();
				const sorted = filterSortAndPaginate(
					currentData,
					view,
					fields as any
				).data as Data[];
				const sourceIndex = sorted.findIndex(
					( item ) => item.id.toString() === sourceId
				);
				const next = [ ...sorted ];
				next.splice( sourceIndex, 1 );
				const insertIndex =
					next.findIndex(
						( item ) => item.id.toString() === targetId
					) + ( position === 'before' ? 0 : 1 );
				next.splice( insertIndex, 0, sorted[ sourceIndex ] );
				// The consumer's responsibility: write a new manual order
				// value, by position, to every item in the sequence.
				return next.map( ( item, index ) => ( {
					...item,
					order: index,
				} ) );
			} );
		} ) as ( args: ItemMoveArgs< Data > ) => void );
	const { data: shownData, paginationInfo } = useMemo( () => {
		return filterSortAndPaginate( data, view, fields as any );
	}, [ data, view ] );

	return (
		<DataViews
			data={ shownData as any }
			paginationInfo={ paginationInfo }
			fields={ fields as any }
			view={ view }
			onChangeView={ setView }
			getItemId={ ( item: Data ) => item.id.toString() }
			defaultLayouts={ defaultLayouts }
			onMoveItem={ onMoveItem }
		/>
	);
}

/**
 * jsdom does not implement DragEvent, so dispatch real mouse events with a
 * stubbed dataTransfer through fireEvent.
 */
const dragData = {
	types: [] as string[],
	setData: () => {},
	setDragImage: vi.fn(),
	dropEffect: 'move',
} as const;
const fireDragEvent = (
	element: Element,
	type: string,
	init: { clientX?: number; clientY?: number } = {}
) => {
	const event = new window.MouseEvent( type, {
		bubbles: true,
		cancelable: true,
		...init,
	} as MouseEventInit );
	Object.defineProperty( event, 'dataTransfer', { value: dragData } );
	fireEvent( element, event );
};

function getTableRows() {
	return screen
		.getByRole( 'table' )
		.querySelectorAll( 'tbody tr.dataviews-view-table__row' );
}

function getTableRow( index: number ) {
	return getTableRows()[ index ];
}

function getReorderHandles() {
	return screen.queryAllByRole( 'button', { name: /Reorder item/ } );
}

describe( 'reordering', () => {
	beforeEach( () => {
		dragData.setDragImage.mockClear();
	} );

	describe( 'table layout', () => {
		it( 'renders a drag handle per item when sorted by a manual field', () => {
			render( <DataViewWithManualOrder /> );
			expect( getReorderHandles() ).toHaveLength( 3 );
		} );

		it( 'does not render handles without an onMoveItem callback', () => {
			render( <DataViewWithManualOrderDataOnly sortField="order" /> );
			expect(
				screen.queryByRole( 'button', { name: /Reorder item/ } )
			).not.toBeInTheDocument();
		} );

		it( 'does not render handles when sorted by an algorithmic field', () => {
			render(
				<DataViewWithManualOrder
					initialView={ {
						...DEFAULT_VIEW,
						sort: { field: 'title', direction: 'asc' },
					} }
				/>
			);
			expect( getReorderHandles() ).toHaveLength( 0 );
		} );

		it( 'does not render handles when search hides items', () => {
			render(
				<DataViewWithManualOrder
					initialView={ {
						...DEFAULT_VIEW,
						search: 'First',
					} }
				/>
			);
			expect( getReorderHandles() ).toHaveLength( 0 );
		} );

		it( 'does not render handles when paginating', () => {
			render(
				<DataViewWithManualOrder
					initialView={ { ...DEFAULT_VIEW, perPage: 2 } }
				/>
			);
			expect( getReorderHandles() ).toHaveLength( 0 );
		} );

		it( 'does not render handles when filters hide items', () => {
			render(
				<DataViewWithManualOrder
					initialView={ {
						...DEFAULT_VIEW,
						filters: [
							{
								field: 'title',
								operator: 'is',
								value: 'First',
							},
						],
					} }
				/>
			);
			expect( getReorderHandles() ).toHaveLength( 0 );
		} );

		it( 'does not render handles when grouped', () => {
			render(
				<DataViewWithManualOrder
					initialView={ {
						...DEFAULT_VIEW,
						groupBy: { field: 'title', direction: 'asc' },
					} }
				/>
			);
			expect( getReorderHandles() ).toHaveLength( 0 );
		} );

		it( 'uses the whole row as the drag image and dims the original row', () => {
			render( <DataViewWithManualOrder /> );
			const handle = getReorderHandles()[ 0 ];
			const row = getTableRow( 0 );
			fireDragEvent( handle, 'dragstart', { clientX: 4, clientY: 6 } );
			expect( dragData.setDragImage ).toHaveBeenCalledTimes( 1 );
			expect( dragData.setDragImage ).toHaveBeenCalledWith(
				row,
				expect.any( Number ),
				expect.any( Number )
			);
			expect( row ).toHaveClass( 'is-dragging' );
			fireDragEvent( handle, 'dragend' );
			expect( row ).not.toHaveClass( 'is-dragging' );
		} );

		it( 'signals a move after the target when dropping below its middle', () => {
			const onMoveItem = vi.fn();
			render( <DataViewWithManualOrder onMoveItem={ onMoveItem } /> );
			const handles = getReorderHandles();
			fireDragEvent( handles[ 0 ], 'dragstart' );
			fireDragEvent( getTableRow( 1 ), 'dragover' );
			fireDragEvent( getTableRow( 1 ), 'drop' );
			expect( onMoveItem ).toHaveBeenCalledWith( {
				source: initialData[ 0 ],
				target: initialData[ 1 ],
				position: 'after',
			} );
		} );

		it( 'signals a move before the target when dropping above its middle', () => {
			const onMoveItem = vi.fn();
			render( <DataViewWithManualOrder onMoveItem={ onMoveItem } /> );
			const handles = getReorderHandles();
			fireDragEvent( handles[ 2 ], 'dragstart' );
			fireDragEvent( getTableRow( 1 ), 'dragover', { clientY: -1 } );
			fireDragEvent( getTableRow( 1 ), 'drop' );
			expect( onMoveItem ).toHaveBeenCalledWith( {
				source: initialData[ 2 ],
				target: initialData[ 1 ],
				position: 'before',
			} );
		} );

		it( 'signals a move before the target when dropping on the top half of a lower row', () => {
			const onMoveItem = vi.fn();
			render( <DataViewWithManualOrder onMoveItem={ onMoveItem } /> );
			const handles = getReorderHandles();
			fireDragEvent( handles[ 0 ], 'dragstart' );
			fireDragEvent( getTableRow( 2 ), 'dragover', { clientY: -1 } );
			expect( getTableRow( 2 ) ).toHaveClass( 'is-drop-target-before' );
			expect( getTableRow( 2 ) ).not.toHaveClass(
				'is-drop-target-after'
			);
			fireDragEvent( getTableRow( 2 ), 'drop' );
			expect( onMoveItem ).toHaveBeenCalledTimes( 1 );
			expect( onMoveItem ).toHaveBeenCalledWith( {
				source: initialData[ 0 ],
				target: initialData[ 2 ],
				position: 'before',
			} );
		} );

		it( 'signals a move after the target when dropping on the bottom half of an upper row', () => {
			const onMoveItem = vi.fn();
			render( <DataViewWithManualOrder onMoveItem={ onMoveItem } /> );
			const handles = getReorderHandles();
			fireDragEvent( handles[ 2 ], 'dragstart' );
			fireDragEvent( getTableRow( 0 ), 'dragover', { clientY: 0 } );
			fireDragEvent( getTableRow( 0 ), 'drop' );
			expect( onMoveItem ).toHaveBeenCalledTimes( 1 );
			expect( onMoveItem ).toHaveBeenCalledWith( {
				source: initialData[ 2 ],
				target: initialData[ 0 ],
				position: 'after',
			} );
		} );

		it( 'does not signal a move when drag ends without a drop', () => {
			const onMoveItem = vi.fn();
			render( <DataViewWithManualOrder onMoveItem={ onMoveItem } /> );
			const handles = getReorderHandles();
			fireDragEvent( handles[ 0 ], 'dragstart' );
			fireDragEvent( getTableRow( 2 ), 'dragover' );
			expect( getTableRow( 2 ) ).toHaveClass( 'is-drop-target-after' );
			fireDragEvent( handles[ 0 ], 'dragend' );
			expect( onMoveItem ).not.toHaveBeenCalled();
			expect( getTableRow( 2 ) ).not.toHaveClass(
				'is-drop-target-after'
			);
		} );

		it( 'signals exactly one move for a drop followed by dragend', () => {
			const onMoveItem = vi.fn();
			render( <DataViewWithManualOrder onMoveItem={ onMoveItem } /> );
			const handles = getReorderHandles();
			fireDragEvent( handles[ 0 ], 'dragstart' );
			fireDragEvent( getTableRow( 1 ), 'dragover' );
			fireDragEvent( getTableRow( 1 ), 'drop' );
			fireDragEvent( handles[ 0 ], 'dragend' );
			expect( onMoveItem ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'does not signal a move when the item is already at that position', () => {
			const onMoveItem = vi.fn();
			render( <DataViewWithManualOrder onMoveItem={ onMoveItem } /> );
			const handles = getReorderHandles();
			fireDragEvent( handles[ 1 ], 'dragstart' );
			// Dropping on its own row is a no-op.
			fireDragEvent( getTableRow( 1 ), 'dragover' );
			fireDragEvent( getTableRow( 1 ), 'drop' );
			expect( onMoveItem ).not.toHaveBeenCalled();
		} );

		it( 'supports reordering with the keyboard and updates the data', () => {
			render( <DataViewWithManualOrder /> );
			const handles = getReorderHandles();
			// Pick up, move down, drop.
			fireEvent.keyDown( handles[ 1 ], { key: ' ' } );
			fireEvent.keyDown( handles[ 1 ], { key: 'ArrowDown' } );
			fireEvent.keyDown( handles[ 1 ], { key: ' ' } );
			// The order becomes: First, Third, Second.
			const rows = getTableRows();
			expect( rows[ 0 ] ).toHaveTextContent( 'First' );
			expect( rows[ 1 ] ).toHaveTextContent( 'Third' );
			expect( rows[ 2 ] ).toHaveTextContent( 'Second' );
		} );

		it( 'buffers keyboard moves until the item is dropped', () => {
			const onMoveItem = vi.fn();
			render( <DataViewWithManualOrder onMoveItem={ onMoveItem } /> );
			const handles = getReorderHandles();
			fireEvent.keyDown( handles[ 1 ], { key: ' ' } );
			fireEvent.keyDown( handles[ 1 ], { key: 'ArrowDown' } );
			expect( onMoveItem ).not.toHaveBeenCalled();
			expect( getTableRow( 2 ) ).toHaveClass( 'is-drop-target-after' );
			fireEvent.keyDown( handles[ 1 ], { key: ' ' } );
			expect( onMoveItem ).toHaveBeenCalledTimes( 1 );
			expect( onMoveItem ).toHaveBeenCalledWith( {
				source: initialData[ 1 ],
				target: initialData[ 2 ],
				position: 'after',
			} );
		} );

		it( 'cancels a keyboard move on Escape without signaling onMoveItem', () => {
			const onMoveItem = vi.fn();
			render( <DataViewWithManualOrder onMoveItem={ onMoveItem } /> );
			const handles = getReorderHandles();
			expect( handles[ 0 ] ).toHaveAttribute(
				'aria-keyshortcuts',
				'Enter Space'
			);
			fireEvent.keyDown( handles[ 1 ], { key: ' ' } );
			expect( handles[ 1 ] ).toHaveAttribute(
				'aria-keyshortcuts',
				'ArrowUp ArrowDown Enter Space Escape'
			);
			fireEvent.keyDown( handles[ 1 ], { key: 'ArrowDown' } );
			expect( getTableRow( 2 ) ).toHaveClass( 'is-drop-target-after' );
			fireEvent.keyDown( handles[ 1 ], { key: 'Escape' } );
			expect( onMoveItem ).not.toHaveBeenCalled();
			expect( getTableRow( 2 ) ).not.toHaveClass(
				'is-drop-target-after'
			);
			const rows = getTableRows();
			expect( rows[ 0 ] ).toHaveTextContent( 'First' );
			expect( rows[ 1 ] ).toHaveTextContent( 'Second' );
			expect( rows[ 2 ] ).toHaveTextContent( 'Third' );
			// Pressing Enter after canceling only picks the item up again.
			fireEvent.keyDown( handles[ 1 ], { key: 'Enter' } );
			expect( onMoveItem ).not.toHaveBeenCalled();
			expect( getTableRow( 2 ) ).not.toHaveClass(
				'is-drop-target-after'
			);
			expect( getTableRows()[ 1 ] ).toHaveTextContent( 'Second' );
		} );

		it( 'ignores Enter and Space on another handle while an item is grabbed', () => {
			const onMoveItem = vi.fn();
			render( <DataViewWithManualOrder onMoveItem={ onMoveItem } /> );
			const handles = getReorderHandles();
			fireEvent.keyDown( handles[ 0 ], { key: ' ' } );
			expect( handles[ 0 ] ).toHaveAttribute( 'aria-pressed', 'true' );
			fireEvent.keyDown( handles[ 2 ], { key: 'Enter' } );
			fireEvent.keyDown( handles[ 2 ], { key: ' ' } );
			expect( onMoveItem ).not.toHaveBeenCalled();
			expect( handles[ 0 ] ).toHaveAttribute( 'aria-pressed', 'true' );
			expect( handles[ 2 ] ).toHaveAttribute( 'aria-pressed', 'false' );
			const rows = getTableRows();
			expect( rows[ 0 ] ).toHaveTextContent( 'First' );
			expect( rows[ 1 ] ).toHaveTextContent( 'Second' );
			expect( rows[ 2 ] ).toHaveTextContent( 'Third' );
			fireEvent.keyDown( handles[ 0 ], { key: 'Escape' } );
		} );

		it( 'does not render handles when there is only one item', () => {
			render(
				<DataViewWithManualOrder items={ [ initialData[ 0 ] ] } />
			);
			expect( getReorderHandles() ).toHaveLength( 0 );
		} );

		it( 'shows a drop indicator on the hovered row and clears it on dragend without signaling', () => {
			const onMoveItem = vi.fn();
			render( <DataViewWithManualOrder onMoveItem={ onMoveItem } /> );
			const handles = getReorderHandles();
			fireDragEvent( handles[ 0 ], 'dragstart' );
			fireDragEvent( getTableRow( 2 ), 'dragover' );
			expect( getTableRow( 2 ) ).toHaveClass( 'is-drop-target-after' );
			fireDragEvent( handles[ 0 ], 'dragend' );
			expect( getTableRow( 2 ) ).not.toHaveClass(
				'is-drop-target-after'
			);
			expect( onMoveItem ).not.toHaveBeenCalled();
		} );

		it( 'shows a drop indicator before the hovered row', () => {
			const onMoveItem = vi.fn();
			render( <DataViewWithManualOrder onMoveItem={ onMoveItem } /> );
			const handles = getReorderHandles();
			fireDragEvent( handles[ 0 ], 'dragstart' );
			fireDragEvent( getTableRow( 2 ), 'dragover', { clientY: -1 } );
			expect( getTableRow( 2 ) ).toHaveClass( 'is-drop-target-before' );
			fireDragEvent( handles[ 0 ], 'dragend' );
			expect( getTableRow( 2 ) ).not.toHaveClass(
				'is-drop-target-before'
			);
			expect( onMoveItem ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'Move action', () => {
		it( 'moves an item to a later position from the row action menu', async () => {
			const user = userEvent.setup();
			const onMoveItem = vi.fn();
			render(
				<DataViewWithManualOrder
					initialView={ { ...DEFAULT_VIEW, titleField: 'title' } }
					onMoveItem={ onMoveItem }
				/>
			);
			await user.click(
				screen.getAllByRole( 'button', { name: 'Actions' } )[ 0 ]
			);
			await user.click(
				await screen.findByRole( 'menuitem', { name: 'Move…' } )
			);
			const dialog = await screen.findByRole( 'dialog' );
			expect( dialog ).toHaveTextContent( 'Move “First”' );
			const input = within( dialog ).getByLabelText( 'Position' );
			expect( input ).toHaveValue( 1 );
			await user.clear( input );
			await user.type( input, '3' );
			await user.click(
				within( dialog ).getByRole( 'button', { name: 'Move' } )
			);
			expect( onMoveItem ).toHaveBeenCalledWith( {
				source: initialData[ 0 ],
				target: initialData[ 2 ],
				position: 'after',
			} );
			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		} );

		it( 'moves an item to an earlier position and submits with Enter', async () => {
			const user = userEvent.setup();
			const onMoveItem = vi.fn();
			render(
				<DataViewWithManualOrder
					initialView={ { ...DEFAULT_VIEW, titleField: 'title' } }
					onMoveItem={ onMoveItem }
				/>
			);
			await user.click(
				screen.getAllByRole( 'button', { name: 'Actions' } )[ 2 ]
			);
			await user.click(
				await screen.findByRole( 'menuitem', { name: 'Move…' } )
			);
			const dialog = await screen.findByRole( 'dialog' );
			expect( dialog ).toHaveTextContent( 'Move “Third”' );
			const input = within( dialog ).getByLabelText( 'Position' );
			await user.clear( input );
			await user.type( input, '1{Enter}' );
			expect( onMoveItem ).toHaveBeenCalledWith( {
				source: initialData[ 2 ],
				target: initialData[ 0 ],
				position: 'before',
			} );
		} );

		it( 'does not signal a move when the position does not change', async () => {
			const user = userEvent.setup();
			const onMoveItem = vi.fn();
			render( <DataViewWithManualOrder onMoveItem={ onMoveItem } /> );
			await user.click(
				screen.getAllByRole( 'button', { name: 'Actions' } )[ 0 ]
			);
			await user.click(
				await screen.findByRole( 'menuitem', { name: 'Move…' } )
			);
			const dialog = await screen.findByRole( 'dialog' );
			await user.click(
				within( dialog ).getByRole( 'button', { name: 'Move' } )
			);
			expect( onMoveItem ).not.toHaveBeenCalled();
		} );

		it( 'disables submitting an out of range position', async () => {
			const user = userEvent.setup();
			const onMoveItem = vi.fn();
			render( <DataViewWithManualOrder onMoveItem={ onMoveItem } /> );
			await user.click(
				screen.getAllByRole( 'button', { name: 'Actions' } )[ 0 ]
			);
			await user.click(
				await screen.findByRole( 'menuitem', { name: 'Move…' } )
			);
			const dialog = await screen.findByRole( 'dialog' );
			const input = within( dialog ).getByLabelText( 'Position' );
			expect(
				within( dialog ).getByRole( 'button', { name: 'Move' } )
			).toBeEnabled();
			await user.clear( input );
			await user.type( input, '9' );
			expect(
				within( dialog ).getByRole( 'button', { name: 'Move' } )
			).toHaveAttribute( 'aria-disabled', 'true' );
			expect( input ).toHaveAccessibleDescription(
				'Enter a position between 1 and 3.'
			);
			await user.clear( input );
			expect(
				within( dialog ).getByRole( 'button', { name: 'Move' } )
			).toHaveAttribute( 'aria-disabled', 'true' );
			expect( onMoveItem ).not.toHaveBeenCalled();
		} );

		it( 'does not offer the action when reordering is unavailable', () => {
			render(
				<DataViewWithManualOrder
					initialView={ {
						...DEFAULT_VIEW,
						sort: { field: 'title', direction: 'asc' },
					} }
				/>
			);
			expect(
				screen.queryByRole( 'button', { name: 'Actions' } )
			).not.toBeInTheDocument();
		} );

		it( 'is available in the list layout', async () => {
			const user = userEvent.setup();
			const onMoveItem = vi.fn();
			render(
				<DataViewWithManualOrder
					layout={ LAYOUT_LIST }
					onMoveItem={ onMoveItem }
				/>
			);
			await user.click(
				screen.getAllByRole( 'button', { name: 'Actions' } )[ 0 ]
			);
			await user.click(
				await screen.findByRole( 'menuitem', { name: 'Move…' } )
			);
			const dialog = await screen.findByRole( 'dialog' );
			const input = within( dialog ).getByLabelText( 'Position' );
			await user.clear( input );
			await user.type( input, '2' );
			await user.click(
				within( dialog ).getByRole( 'button', { name: 'Move' } )
			);
			expect( onMoveItem ).toHaveBeenCalledWith( {
				source: initialData[ 0 ],
				target: initialData[ 1 ],
				position: 'after',
			} );
		} );
	} );

	describe( 'list layout', () => {
		it( 'uses the whole list row as the drag image', async () => {
			render( <DataViewWithManualOrder layout={ LAYOUT_LIST } /> );
			const handle = getReorderHandles()[ 0 ];
			const row = screen.getAllByRole( 'row' )[ 0 ];
			await act( async () => {
				fireDragEvent( handle, 'dragstart', {
					clientX: 2,
					clientY: 3,
				} );
			} );
			expect( dragData.setDragImage ).toHaveBeenCalledTimes( 1 );
			expect( dragData.setDragImage ).toHaveBeenCalledWith(
				row,
				expect.any( Number ),
				expect.any( Number )
			);
			expect( row ).toHaveClass( 'is-dragging' );
			await act( async () => {
				fireDragEvent( handle, 'dragend' );
			} );
		} );

		it( 'renders handles and supports keyboard reordering', async () => {
			const user = userEvent.setup();
			render( <DataViewWithManualOrder layout={ LAYOUT_LIST } /> );
			expect( getReorderHandles() ).toHaveLength( 3 );
			const handle = getReorderHandles()[ 0 ];
			act( () => {
				handle.focus();
			} );
			// Pick up, move down, drop.
			await user.keyboard( ' ' );
			await user.keyboard( '{ArrowDown}' );
			await user.keyboard( ' ' );
			// The order becomes: Second, First, Third.
			const rows = screen.getAllByRole( 'row' );
			expect( rows[ 0 ] ).toHaveTextContent( 'Second' );
			expect( rows[ 1 ] ).toHaveTextContent( 'First' );
			expect( rows[ 2 ] ).toHaveTextContent( 'Third' );
		} );
	} );
} );

/**
 * A consumer without the onMoveItem callback.
 */
function DataViewWithManualOrderDataOnly( {
	sortField,
}: {
	sortField: string;
} ) {
	const [ view ] = useState< View >( {
		...DEFAULT_VIEW,
		fields: [ 'title', 'order' ],
		sort: { field: sortField, direction: 'asc' },
	} );
	const { data: shownData, paginationInfo } = useMemo( () => {
		return filterSortAndPaginate( initialData, view, fields as any );
	}, [ view ] );
	return (
		<DataViews
			data={ shownData as any }
			paginationInfo={ paginationInfo }
			fields={ fields as any }
			view={ view }
			onChangeView={ () => {} }
			getItemId={ ( item: Data ) => item.id.toString() }
			defaultLayouts={ defaultLayouts }
		/>
	);
}
