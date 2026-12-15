import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { useLayoutEffect, useState } from '@wordpress/element';
import '@wordpress/theme/design-tokens.css';
import DataViews from '../index';
import type { Action, Field, View } from '../../types';
import filterSortAndPaginate from '../../utils/filter-sort-and-paginate';
import '../../style.scss';

const initialViewport = {
	width: window.innerWidth,
	height: window.innerHeight,
};
beforeEach( async () => {
	await page.viewport( 1280, 900 );
} );
afterEach( async () => {
	await page.viewport( initialViewport.width, initialViewport.height );
} );

type Post = { id: string; title: string; author: string };
const posts: Post[] = [
	{ id: '1', title: 'First post', author: 'Alice' },
	{ id: '2', title: 'Second post', author: 'Bob' },
];
const fields: Field< Post >[] = [
	{ id: 'title', label: 'Title', type: 'text' },
	{ id: 'author', label: 'Author', type: 'text' },
];
const actions: Action< Post >[] = [
	{ id: 'edit', label: 'Edit', supportsBulk: true, callback: () => {} },
];

function SelectableTable( { isLoading = false } = {} ) {
	const [ view, setView ] = useState< View >( {
		type: 'table',
		titleField: 'title',
		fields: [ 'author' ],
		sort: { field: 'author', direction: 'desc' },
		page: 1,
		perPage: 10,
	} );
	const { data, paginationInfo } = filterSortAndPaginate(
		posts,
		view,
		fields
	);
	return (
		<DataViews
			data={ data }
			fields={ fields }
			view={ view }
			onChangeView={ setView }
			actions={ actions }
			isLoading={ isLoading }
			paginationInfo={ paginationInfo }
			defaultLayouts={ { table: true } }
		/>
	);
}

it( 'keeps column names and sorting accessible during selection, skips covered controls, and restores sorting after deselection', async () => {
	const user = userEvent.setup();
	await render( <SelectableTable /> );
	await user.click(
		page.getByRole( 'checkbox', { name: 'Select all', exact: true } )
	);

	await expect
		.element(
			page.getByRole( 'columnheader', { name: 'Title', exact: true } )
		)
		.toBeVisible();
	await expect
		.element(
			page.getByRole( 'columnheader', { name: 'Author', exact: true } )
		)
		.toHaveAttribute( 'aria-sort', 'descending' );
	await expect
		.element( page.getByRole( 'button', { name: /^Title/ } ) )
		.not.toBeInTheDocument();
	await expect
		.element( page.getByRole( 'button', { name: /^Author/ } ) )
		.not.toBeInTheDocument();

	await expect
		.element(
			page.getByRole( 'checkbox', { name: 'Deselect all', exact: true } )
		)
		.toHaveFocus();
	await user.keyboard( '{Tab}' );
	await expect
		.element( page.getByRole( 'button', { name: 'Edit', exact: true } ) )
		.toHaveFocus();
	await user.keyboard( '{Tab}' );
	await expect
		.element( page.getByRole( 'button', { name: 'Cancel', exact: true } ) )
		.toHaveFocus();
	await user.click(
		page.getByRole( 'button', { name: 'Cancel', exact: true } )
	);

	await expect
		.element(
			page.getByRole( 'checkbox', { name: 'Select all', exact: true } )
		)
		.toHaveFocus();
	await user.keyboard( '{Tab}' );
	await expect
		.element( page.getByRole( 'button', { name: /^Title/ } ) )
		.toHaveFocus();
	await user.keyboard( '{Enter}' );
	await user.click(
		page.getByRole( 'menuitemradio', {
			name: 'Sort descending',
			exact: true,
		} )
	);
	await user.keyboard( '{Escape}' );
	await expect
		.element( page.getByRole( 'columnheader', { name: /Title/ } ) )
		.toHaveAttribute( 'aria-sort', 'descending' );
	await expect
		.element( page.getByRole( 'columnheader', { name: /Author/ } ) )
		.not.toHaveAttribute( 'aria-sort' );
} );

it( 'does not move focus when the selection is cleared without an interaction', async () => {
	const renderTable = ( selection: string[] ) => (
		<DataViews
			data={ posts }
			fields={ fields }
			view={ {
				type: 'table',
				titleField: 'title',
				fields: [ 'author' ],
			} }
			onChangeView={ () => {} }
			actions={ actions }
			selection={ selection }
			onChangeSelection={ () => {} }
			paginationInfo={ { totalItems: posts.length, totalPages: 1 } }
			defaultLayouts={ { table: true } }
		/>
	);
	const { rerender } = await render( renderTable( [ '1', '2' ] ) );
	const { ownerDocument } = page.getByRole( 'table' ).element();
	await expect
		.element( page.getByRole( 'button', { name: 'Cancel', exact: true } ) )
		.toBeVisible();
	( ownerDocument.activeElement as HTMLElement | null )?.blur();

	await rerender( renderTable( [] ) );

	await expect
		.element(
			page.getByRole( 'checkbox', { name: 'Select all', exact: true } )
		)
		.toBeVisible();
	expect( ownerDocument.activeElement ).toBe( ownerDocument.body );
} );

it( 'blocks focus on bulk actions and covers column headings while loading', async () => {
	const { rerender } = await render( <SelectableTable /> );
	const user = userEvent.setup();
	await user.click(
		page.getByRole( 'checkbox', { name: 'Select all', exact: true } )
	);
	const cancel = page
		.getByRole( 'button', { name: 'Cancel', exact: true } )
		.element();
	const table = page.getByRole( 'table' ).element();
	const toolbar = document.querySelector( '.dataviews-bulk-actions' )!;
	const overlay = toolbar.parentElement!;
	await rerender( <SelectableTable isLoading /> );
	cancel.focus();
	expect( cancel ).not.toHaveFocus();
	await expect
		.poll( () => {
			const style = getComputedStyle( table );
			return (
				style.animationName !== 'none' || Number( style.opacity ) < 1
			);
		} )
		.toBe( true );
	expect( getComputedStyle( overlay ).opacity ).toBe( '1' );
	expect( getComputedStyle( overlay ).animationName ).toBe( 'none' );
	const toolbarStyle = getComputedStyle( toolbar );
	expect(
		toolbarStyle.animationName !== 'none' ||
			Number( toolbarStyle.opacity ) < 1
	).toBe( true );
	const backing = getComputedStyle( overlay, '::before' );
	expect( backing.content ).toBe( '""' );
	expect( backing.backgroundColor ).toBe(
		getComputedStyle( toolbar ).backgroundColor
	);
	expect( backing.backgroundColor ).not.toBe( 'rgba(0, 0, 0, 0)' );
	await rerender( <SelectableTable /> );
	cancel.focus();
	expect( cancel ).toHaveFocus();
} );

it.each( [ 'balanced', 'compact', 'comfortable' ] as const )(
	'keeps the %s table toolbar aligned during scrolling and resizing',
	async ( density ) => {
		const data = Array.from( { length: 20 }, ( _, index ) => ( {
			...posts[ 0 ],
			id: String( index ),
			title: `Post ${ index }`,
		} ) );
		await render(
			<div style={ { height: 300 } }>
				<DataViews
					data={ data }
					fields={ fields }
					view={ {
						type: 'table',
						titleField: 'title',
						fields: [ 'author' ],
						layout: {
							density,
							styles: { author: { minWidth: '1400.625px' } },
						},
					} }
					onChangeView={ () => {} }
					actions={ actions }
					paginationInfo={ {
						totalItems: data.length,
						totalPages: 1,
					} }
					defaultLayouts={ { table: true } }
				/>
			</div>
		);
		const table = page.getByRole( 'table' ).element();
		const header = table.querySelector( 'thead' )!;
		const scroller = table.parentElement!;
		const firstRowTop = table
			.querySelector( 'tbody' )!
			.getBoundingClientRect().top;
		const user = userEvent.setup();
		await user.click(
			page.getByRole( 'checkbox', { name: 'Select all', exact: true } )
		);
		const toolbar = document.querySelector< HTMLDivElement >(
			'.dataviews-bulk-actions'
		)!;
		expect( table ).not.toContainElement( toolbar );
		expect(
			table.querySelector( 'tbody' )!.getBoundingClientRect().top
		).toBe( firstRowTop );

		for ( const width of [ 1280, 390 ] ) {
			await page.viewport( width, 900 );
			scroller.scrollTop = scroller.scrollHeight;
			scroller.scrollLeft = scroller.scrollWidth;
			expect( scroller.scrollTop ).toBeGreaterThan( 0 );
			expect( scroller.scrollLeft ).toBeGreaterThan( 0 );
			await expect
				.poll( () => toolbar.getBoundingClientRect().height )
				.toBe( header.getBoundingClientRect().height );
			await expect
				.poll( () => toolbar.getBoundingClientRect().top )
				.toBe( scroller.getBoundingClientRect().top );
			// Scroll extents round to whole pixels, unlike fractional sticky bounds.
			expect(
				Math.abs(
					toolbar.getBoundingClientRect().left -
						scroller.getBoundingClientRect().left
				)
			).toBeLessThanOrEqual( 0.5 );
			expect(
				Math.abs(
					toolbar.getBoundingClientRect().width - scroller.clientWidth
				)
			).toBeLessThanOrEqual( 0.5 );
			await expect
				.element(
					page.getByRole( 'button', { name: 'Cancel', exact: true } )
				)
				.toBeInViewport();
		}

		// Custom headers can change height after mount, independently of density.
		header.style.height = '96px';
		await expect
			.poll( () => toolbar.getBoundingClientRect().height )
			.toBe( 96 );
		await user.click(
			page.getByRole( 'button', { name: 'Cancel', exact: true } )
		);
		await expect
			.element(
				page.getByRole( 'checkbox', {
					name: 'Select all',
					exact: true,
				} )
			)
			.toHaveFocus();
	}
);

it.each( [ 'balanced', 'compact', 'comfortable' ] as const )(
	'sizes the %s table toolbar to the header before the first paint',
	async ( density ) => {
		const heights: Array< { toolbar: number; header: number } > = [];
		// Layout effects of a later sibling run after the table commits and
		// before the browser paints, so this records the first painted frame.
		function MeasureFirstFrame() {
			useLayoutEffect( () => {
				heights.push( {
					toolbar: document
						.querySelector( '.dataviews-bulk-actions' )!
						.getBoundingClientRect().height,
					header: document
						.querySelector( 'thead' )!
						.getBoundingClientRect().height,
				} );
			}, [] );
			return null;
		}
		await render(
			<>
				<DataViews
					data={ posts }
					fields={ fields }
					view={ {
						type: 'table',
						titleField: 'title',
						fields: [ 'author' ],
						layout: { density },
					} }
					onChangeView={ () => {} }
					actions={ actions }
					selection={ [ '1' ] }
					onChangeSelection={ () => {} }
					paginationInfo={ { totalItems: 2, totalPages: 1 } }
					defaultLayouts={ { table: true } }
				/>
				<MeasureFirstFrame />
			</>
		);
		expect( heights ).toHaveLength( 1 );
		expect( heights[ 0 ].toolbar ).toBe( heights[ 0 ].header );
	}
);

it( 'keeps the table toolbar over a header that consumers offset', async () => {
	const data = Array.from( { length: 20 }, ( _, index ) => ( {
		...posts[ 0 ],
		id: String( index ),
		title: `Post ${ index }`,
	} ) );
	await render(
		<div style={ { height: 300 } }>
			<style>
				{ '.offset-layout thead { inset-block-start: 40px; }' }
			</style>
			<DataViews
				data={ data }
				fields={ fields }
				view={ { type: 'table', titleField: 'title', fields: [] } }
				onChangeView={ () => {} }
				actions={ actions }
				paginationInfo={ { totalItems: data.length, totalPages: 1 } }
				defaultLayouts={ { table: true } }
			>
				<DataViews.Layout className="offset-layout" />
			</DataViews>
		</div>
	);
	await userEvent.click(
		page.getByRole( 'checkbox', { name: 'Select all', exact: true } )
	);
	const header = document.querySelector( 'thead' )!;
	const toolbar = document.querySelector( '.dataviews-bulk-actions' )!;
	const scroller = document.querySelector( '.dataviews-layout__container' )!;
	for ( const scrollTop of [ 0, scroller.scrollHeight ] ) {
		scroller.scrollTop = scrollTop;
		await expect
			.poll( () => toolbar.getBoundingClientRect().top )
			.toBe( header.getBoundingClientRect().top );
	}
} );

it( 'keeps the table toolbar below sticky page elements', async () => {
	const data = Array.from( { length: 20 }, ( _, index ) => ( {
		...posts[ 0 ],
		id: String( index ),
		title: `Post ${ index }`,
	} ) );
	await render(
		<>
			<div
				data-testid="page-heading"
				style={ {
					position: 'sticky',
					top: 0,
					zIndex: 2,
					height: 60,
					background: '#fff',
				} }
			/>
			<DataViews
				data={ data }
				fields={ fields }
				view={ { type: 'table', titleField: 'title', fields: [] } }
				onChangeView={ () => {} }
				actions={ actions }
				paginationInfo={ { totalItems: data.length, totalPages: 1 } }
				defaultLayouts={ { table: true } }
			/>
		</>
	);
	await userEvent.click(
		page.getByRole( 'checkbox', { name: 'Select all', exact: true } )
	);
	const toolbar = document.querySelector( '.dataviews-bulk-actions' )!;
	// Scroll the page so the toolbar passes under the sticky heading.
	window.scrollBy( 0, toolbar.getBoundingClientRect().top - 20 );
	const { left, width } = toolbar.getBoundingClientRect();
	await expect
		.poll( () => document.elementFromPoint( left + width / 2, 40 ) )
		.toBe( page.getByTestId( 'page-heading' ).element() );
	window.scrollTo( 0, 0 );
} );

it( 'keeps a grid item checkbox below the sticky toolbar after arrow navigation and Tab', async () => {
	const data = Array.from( { length: 8 }, ( _, index ) => ( {
		...posts[ 0 ],
		id: String( index ),
		title: `Post ${ index }`,
	} ) );
	await render(
		<div style={ { height: 300, width: 400, overflow: 'auto' } }>
			<DataViews
				data={ data }
				fields={ [ fields[ 0 ] ] }
				view={ { type: 'grid', titleField: 'title', fields: [] } }
				onChangeView={ () => {} }
				onClickItem={ () => {} }
				actions={ actions }
				paginationInfo={ { totalItems: data.length, totalPages: 1 } }
				defaultLayouts={ { grid: true } }
			/>
		</div>
	);
	const user = userEvent.setup();
	page.getByRole( 'gridcell' ).first().element().focus();
	await user.keyboard( '{ArrowDown}{ArrowDown}{ArrowUp}{Tab}{Tab}' );
	const checkbox = page.getByRole( 'checkbox', {
		name: 'Select Post 1',
		exact: true,
	} );
	await expect.element( checkbox ).toHaveFocus();
	await expect
		.poll( () => {
			const header = document.querySelector(
				'.dataviews-view-grid__bulk-actions-header'
			)!;
			return (
				checkbox.element().getBoundingClientRect().top >=
				header.getBoundingClientRect().bottom
			);
		} )
		.toBe( true );
} );

it( 'selects a grid item on a modifier click on the edge of its selection background', async () => {
	function SelectableGrid() {
		const [ selection, setSelection ] = useState< string[] >( [ '1' ] );
		return (
			<DataViews
				data={ posts }
				fields={ fields }
				view={ { type: 'grid', titleField: 'title', fields: [] } }
				onChangeView={ () => {} }
				actions={ actions }
				selection={ selection }
				onChangeSelection={ setSelection }
				paginationInfo={ { totalItems: posts.length, totalPages: 1 } }
				defaultLayouts={ { grid: true } }
			/>
		);
	}
	await render( <SelectableGrid /> );
	const checkbox = page.getByRole( 'checkbox', {
		name: 'Select First post',
		exact: true,
	} );
	await expect.element( checkbox ).toBeChecked();

	// The background reaches past the card, so click just outside the card.
	const card = checkbox.element().closest( '.dataviews-view-grid__card' )!;
	const { height } = card.getBoundingClientRect();
	await userEvent.click( card, {
		position: { x: -2, y: height / 2 },
		modifiers: [ 'ControlOrMeta' ],
	} );

	await expect.element( checkbox ).not.toBeChecked();
} );

function TableWithLockedItem( {
	getSelectionDisabledReason,
}: {
	getSelectionDisabledReason?: ( item: Post ) => string | undefined;
} ) {
	return (
		<DataViews
			data={ posts }
			fields={ fields }
			view={ {
				type: 'table',
				titleField: 'title',
				fields: [ 'author' ],
			} }
			onChangeView={ () => {} }
			actions={ [
				{
					id: 'edit',
					label: 'Edit',
					supportsBulk: true,
					isEligible: ( item: Post ) => item.id !== '2',
					callback: () => {},
				},
			] }
			getSelectionDisabledReason={ getSelectionDisabledReason }
			paginationInfo={ { totalItems: 2, totalPages: 1 } }
			defaultLayouts={ { table: true } }
		/>
	);
}

it( 'explains why a disabled selection checkbox is disabled when the consumer provides a reason', async () => {
	const user = userEvent.setup();
	await render(
		<TableWithLockedItem
			getSelectionDisabledReason={ ( item ) =>
				item.id === '2' ? 'This post is locked.' : undefined
			}
		/>
	);

	const lockedCheckbox = page.getByRole( 'checkbox', {
		name: 'Select Second post',
		exact: true,
	} );
	await expect
		.element( lockedCheckbox )
		.toHaveAttribute( 'aria-disabled', 'true' );
	await expect
		.element(
			page.getByRole( 'checkbox', {
				name: 'Select First post',
				exact: true,
			} )
		)
		.not.toHaveAttribute( 'aria-disabled', 'true' );

	// The tooltip is visual only, so the reason is also the accessible
	// description of the checkbox and of the focusable wrapper.
	const trigger = page.elementLocator(
		lockedCheckbox.element().parentElement as HTMLElement
	);
	await expect
		.element( lockedCheckbox )
		.toHaveAccessibleDescription( 'This post is locked.' );
	await expect
		.element( trigger )
		.toHaveAccessibleDescription( 'This post is locked.' );

	const getTooltipPopup = () =>
		document.querySelector( '[data-open][data-side]:not([role])' );
	expect( getTooltipPopup() ).toBeNull();

	// Keyboard: Tab reaches the wrapper, which opens the tooltip.
	await user.click(
		page.getByRole( 'checkbox', {
			name: 'Select First post',
			exact: true,
		} )
	);
	// The wrapper is in the Tab order, after the first row's controls.
	for (
		let i = 0;
		i < 10 &&
		trigger.element().ownerDocument.activeElement !== trigger.element();
		i++
	) {
		await user.keyboard( '{Tab}' );
	}
	await expect.element( trigger ).toHaveFocus();
	await expect
		.poll( () => getTooltipPopup()?.textContent )
		.toBe( 'This post is locked.' );
	await user.keyboard( '{Escape}' );
	await expect.poll( getTooltipPopup ).toBeNull();

	// Pointer: clicking the wrapper opens the tooltip.
	await user.click( trigger );
	await expect
		.poll( () => getTooltipPopup()?.textContent )
		.toBe( 'This post is locked.' );
} );

it( 'renders a disabled selection checkbox without a tooltip when no reason is provided', async () => {
	await render( <TableWithLockedItem /> );

	const lockedCheckbox = page.getByRole( 'checkbox', {
		name: 'Select Second post',
		exact: true,
	} );
	await expect
		.element( lockedCheckbox )
		.toHaveAttribute( 'aria-disabled', 'true' );
	expect(
		lockedCheckbox
			.element()
			.closest( '.dataviews-selection-checkbox__tooltip-trigger' )
	).toBeNull();
} );
