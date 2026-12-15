import { render } from 'vitest-browser-react';
import { describe, expect, it } from 'vitest';
import '@wordpress/theme/design-tokens.css';
import '@wordpress/components/src/button/style.scss';
import DataViews from '../index';
import { LAYOUT_LIST, LAYOUT_TABLE } from '../../constants';
import type { Action, SupportedLayouts, View } from '../../types';
import '../../style.scss';

type Item = {
	id: string;
	title: string;
	order: number;
};

const data: Item[] = [
	{ id: '1', title: 'First', order: 0 },
	{ id: '2', title: 'Second', order: 1 },
	{ id: '3', title: 'Third', order: 2 },
];

const fields = [
	{ id: 'title', label: 'Title', type: 'text' as const },
	{
		id: 'order',
		label: 'Order',
		type: 'integer' as const,
		enableSorting: 'manual' as const,
	},
];

const bulkActions: Action< Item >[] = [
	{
		id: 'delete',
		label: 'Delete',
		supportsBulk: true,
		callback: () => {},
	},
];

function ReorderingDataViews( {
	layout = LAYOUT_TABLE,
	actions = [],
}: {
	layout?: typeof LAYOUT_TABLE | typeof LAYOUT_LIST;
	actions?: Action< Item >[];
} ) {
	const view: View = {
		type: layout,
		search: '',
		page: 1,
		perPage: 10,
		layout: {},
		filters: [],
		fields: [ 'title', 'order' ],
		titleField: 'title',
		sort: { field: 'order', direction: 'asc' },
	};
	const defaultLayouts: SupportedLayouts = {
		[ LAYOUT_TABLE ]: true,
		[ LAYOUT_LIST ]: true,
	};
	return (
		<DataViews
			data={ data }
			fields={ fields }
			view={ view }
			onChangeView={ () => {} }
			paginationInfo={ { totalItems: data.length, totalPages: 1 } }
			defaultLayouts={ defaultLayouts }
			actions={ actions }
			onMoveItem={ () => {} }
		/>
	);
}

describe( 'DataViews reordering layout', () => {
	it( 'keeps the table header columns aligned with the body columns when bulk actions are enabled', async () => {
		await render(
			<ReorderingDataViews
				layout={ LAYOUT_TABLE }
				actions={ bulkActions }
			/>
		);

		const headerCells = Array.from(
			document.querySelectorAll< HTMLElement >(
				'thead tr.dataviews-view-table__row > th'
			)
		);
		const headerReorder = headerCells.findIndex( ( cell ) =>
			cell.classList.contains( 'dataviews-view-table__reorder-column' )
		);
		const headerCheckbox = headerCells.findIndex( ( cell ) =>
			cell.classList.contains( 'dataviews-view-table__checkbox-column' )
		);
		expect( headerReorder ).toBeGreaterThanOrEqual( 0 );
		expect( headerCheckbox ).toBeGreaterThan( headerReorder );

		const firstRow = document.querySelector< HTMLElement >(
			'tbody tr.dataviews-view-table__row'
		)!;
		const bodyCells = Array.from( firstRow.children );
		const bodyReorder = bodyCells.findIndex( ( cell ) =>
			cell.classList.contains( 'dataviews-view-table__reorder-column' )
		);
		const bodyCheckbox = bodyCells.findIndex( ( cell ) =>
			cell.classList.contains( 'dataviews-view-table__checkbox-column' )
		);
		expect( bodyReorder ).toBeGreaterThanOrEqual( 0 );
		expect( bodyCheckbox ).toBeGreaterThan( bodyReorder );
	} );

	it( 'draws the table drop indicator across the row cells', async () => {
		await render( <ReorderingDataViews /> );

		const row = document.querySelector< HTMLElement >(
			'tbody tr.dataviews-view-table__row'
		)!;
		row.classList.add( 'is-drop-target-after' );
		const cells = Array.from( row.querySelectorAll< HTMLElement >( 'td' ) );
		expect( cells.length ).toBeGreaterThan( 0 );
		cells.forEach( ( cell ) => {
			expect( getComputedStyle( cell, '::after' ).content ).not.toBe(
				'none'
			);
		} );
		expect(
			getComputedStyle( cells[ 0 ], '::after' ).backgroundColor
		).not.toBe( 'rgba(0, 0, 0, 0)' );
		expect(
			getComputedStyle( cells[ cells.length - 1 ], '::after' )
				.backgroundColor
		).not.toBe( 'rgba(0, 0, 0, 0)' );
	} );

	it( 'keeps the list drag handle clickable above the row overlay', async () => {
		await render( <ReorderingDataViews layout={ LAYOUT_LIST } /> );

		const handle = document.querySelector< HTMLElement >(
			'.dataviews-view-list .dataviews-view__reorder-handle'
		)!;
		expect( handle ).not.toBeNull();
		const rect = handle.getBoundingClientRect();
		expect( rect.width ).toBeGreaterThan( 0 );
		expect( rect.height ).toBeGreaterThan( 0 );
		const elementAtPoint = document.elementFromPoint(
			rect.left + rect.width / 2,
			rect.top + rect.height / 2
		);
		expect(
			elementAtPoint === handle || handle.contains( elementAtPoint )
		).toBe( true );
	} );

	it( 'positions the list rows as the drop indicator containing block', async () => {
		await render( <ReorderingDataViews layout={ LAYOUT_LIST } /> );

		const row = document.querySelector< HTMLElement >(
			'.dataviews-view-list__row'
		)!;
		expect( row ).not.toBeNull();
		expect( getComputedStyle( row ).position ).toBe( 'relative' );
	} );
} );
