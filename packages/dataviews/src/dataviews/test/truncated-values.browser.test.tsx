import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '@wordpress/theme/design-tokens.css';
import DataViews from '../index';
import { LAYOUT_TABLE } from '../../constants';
import type { Field, View } from '../../types';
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

type Item = {
	id: string;
	title: string;
	summary: string;
	note: string;
	file: string;
	tags: string[];
};

const LONG_TEXT = 'A long value that does not fit in its column. '.repeat( 8 );
// A value with no break points, like a hash or a long file name.
const UNBROKEN_TEXT = 'a_long_file_name_with_no_spaces_'.repeat( 12 );
const LONG_LIST = Array.from( { length: 120 }, ( _, i ) => `tag-${ i }` );

const data: Item[] = [
	{
		id: '1',
		title: 'First',
		summary: LONG_TEXT,
		note: LONG_TEXT,
		file: UNBROKEN_TEXT,
		tags: LONG_LIST,
	},
	{
		id: '2',
		title: 'Second',
		summary: 'Short',
		note: 'Short',
		file: 'short.txt',
		tags: [ 'one' ],
	},
];

const fields: Field< Item >[] = [
	{ id: 'title', label: 'Title', type: 'text' },
	{ id: 'summary', label: 'Summary', type: 'text' },
	{ id: 'file', label: 'File', type: 'text' },
	{ id: 'tags', label: 'Tags', type: 'array' },
	{
		id: 'note',
		label: 'Note',
		type: 'text',
		render: ( { item } ) => (
			<span className="custom-note">{ item.note }</span>
		),
	},
];

function renderTable( viewOverrides: Partial< View > = {} ) {
	const view = {
		type: LAYOUT_TABLE,
		search: '',
		page: 1,
		perPage: 10,
		layout: {},
		filters: [],
		fields: [ 'title', 'summary' ],
		...viewOverrides,
	} as View;
	return render(
		<DataViews< Item >
			view={ view }
			onChangeView={ () => {} }
			fields={ fields }
			data={ data }
			getItemId={ ( item ) => item.id }
			paginationInfo={ { totalItems: 2, totalPages: 1 } }
			defaultLayouts={ { [ LAYOUT_TABLE ]: true } }
		/>
	);
}

function getCell( row: number, column: number ) {
	return document
		.querySelectorAll< HTMLElement >( '.dataviews-view-table tbody tr' )
		[ row ].querySelectorAll< HTMLElement >( 'td' )[ column ];
}

function getToggle( cell: HTMLElement ) {
	return cell.querySelector< HTMLButtonElement >(
		'.dataviews-truncated-value__toggle'
	);
}

function expectClampedInColumn( column: number ) {
	const text = getCell( 0, column ).querySelector< HTMLElement >(
		'.dataviews-truncated-value__text'
	)!;
	const wrapper = text.closest< HTMLElement >(
		'.dataviews-view-table__cell-content-wrapper'
	)!;

	expect( text.scrollHeight ).toBeGreaterThan( text.clientHeight );
	const lineHeight = parseFloat( getComputedStyle( text ).lineHeight );
	expect( Math.round( text.clientHeight / lineHeight ) ).toBe( 3 );
	// Nothing spills past the cell into the next column.
	expect( wrapper.scrollWidth ).toBe( wrapper.clientWidth );
	expect( text.scrollWidth ).toBe( text.clientWidth );
	expect( text.getBoundingClientRect().right ).toBeLessThanOrEqual(
		getCell( 0, column + 1 ).getBoundingClientRect().left
	);
}

describe( 'DataViews table truncated values', () => {
	it( 'clamps a long value to a few lines inside its column', async () => {
		await renderTable( { fields: [ 'summary', 'title' ] } );

		const text = getCell( 0, 0 ).querySelector< HTMLElement >(
			'.dataviews-truncated-value__text'
		)!;
		const wrapper = text.closest< HTMLElement >(
			'.dataviews-view-table__cell-content-wrapper'
		)!;

		await expect.poll( () => getToggle( getCell( 0, 0 ) ) ).not.toBeNull();
		expect( text.scrollHeight ).toBeGreaterThan( text.clientHeight );
		const lineHeight = parseFloat( getComputedStyle( text ).lineHeight );
		expect( Math.round( text.clientHeight / lineHeight ) ).toBe( 3 );
		// Nothing spills past the cell into the next column.
		expect( wrapper.scrollWidth ).toBe( wrapper.clientWidth );
		expect( text.getBoundingClientRect().right ).toBeLessThanOrEqual(
			getCell( 0, 1 ).getBoundingClientRect().left
		);

		// A value that fits has no button.
		expect( getToggle( getCell( 1, 0 ) ) ).toBeNull();
	} );

	it( 'wraps and clamps a long value with no break points', async () => {
		await renderTable( { fields: [ 'file', 'title' ] } );

		await expect.poll( () => getToggle( getCell( 0, 0 ) ) ).not.toBeNull();
		expectClampedInColumn( 0 );
		expect( getToggle( getCell( 1, 0 ) ) ).toBeNull();
	} );

	it( 'clamps a long list in an array field', async () => {
		await renderTable( { fields: [ 'tags', 'title' ] } );

		await expect.poll( () => getToggle( getCell( 0, 0 ) ) ).not.toBeNull();
		expectClampedInColumn( 0 );
		expect( getToggle( getCell( 1, 0 ) ) ).toBeNull();
	} );

	it( 'shows the rest of the value in place with the button', async () => {
		await renderTable();
		const user = userEvent.setup();
		const cell = getCell( 0, 1 );
		const text = cell.querySelector< HTMLElement >(
			'.dataviews-truncated-value__text'
		)!;
		await expect.poll( () => getToggle( cell ) ).not.toBeNull();
		const toggle = getToggle( cell )!;
		const clampedHeight = text.clientHeight;

		expect( toggle ).toHaveTextContent( 'Show more' );
		expect( toggle ).toHaveAttribute( 'aria-expanded', 'false' );
		expect( toggle ).toHaveAttribute( 'aria-controls', text.id );

		await user.click( toggle );
		expect( toggle ).toHaveTextContent( 'Show less' );
		expect( toggle ).toHaveAttribute( 'aria-expanded', 'true' );
		expect( text.clientHeight ).toBeGreaterThan( clampedHeight );
		expect( text.scrollHeight ).toBe( text.clientHeight );
		expect( toggle ).toHaveFocus();

		await user.keyboard( '{Enter}' );
		expect( toggle ).toHaveTextContent( 'Show more' );
		expect( text.clientHeight ).toBe( clampedHeight );
	} );

	it( 'leaves values from a field render and the description as they are', async () => {
		await renderTable( {
			fields: [ 'note' ],
			titleField: 'title',
			descriptionField: 'summary',
		} );

		// The field's own render decides how its value fits.
		expect(
			getCell( 0, 1 ).querySelector( '.dataviews-truncated-value' )
		).toBeNull();
		expect(
			getCell( 0, 1 ).querySelector( '.custom-note' )
		).not.toBeNull();

		// The description under the title wraps instead.
		expect(
			getCell( 0, 0 ).querySelector( '.dataviews-truncated-value' )
		).toBeNull();
	} );
} );
