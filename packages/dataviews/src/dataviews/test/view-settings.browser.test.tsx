import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { useState } from '@wordpress/element';
import '@wordpress/theme/design-tokens.css';
import '@wordpress/components/src/style.scss';
import '../../style.scss';
import DataViews from '../index';
import type { Field, View } from '../../types';
import filterSortAndPaginate from '../../utils/filter-sort-and-paginate';

type Post = { id: number; title: string; author: string };
const posts: Post[] = [
	{ id: 1, title: 'Hello World', author: 'jane' },
	{ id: 2, title: 'Homepage', author: 'john' },
];
const fields: Field< Post >[] = [
	{ id: 'title', label: 'Title', type: 'text', filterBy: false },
	{
		id: 'author',
		label: 'Author',
		type: 'text',
		elements: [
			{ value: 'jane', label: 'Jane' },
			{ value: 'john', label: 'John' },
		],
		filterBy: { operators: [ 'is' ] },
	},
];
const defaultView: View = {
	type: 'table',
	titleField: 'title',
	fields: [ 'author' ],
	sort: { field: 'title', direction: 'asc' },
	page: 1,
	perPage: 10,
	filters: [],
};

function ViewSettingsExample( {
	onChange = () => {},
	initialView = defaultView,
}: {
	onChange?: ( view: View ) => void;
	initialView?: View;
} ) {
	const [ view, setView ] = useState( initialView );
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
			onChangeView={ ( nextView ) => {
				onChange( nextView );
				setView( nextView );
			} }
			onReset={
				view === defaultView ? false : () => setView( defaultView )
			}
			getItemId={ ( post ) => post.id.toString() }
			paginationInfo={ paginationInfo }
			defaultLayouts={ { table: {}, grid: {} } }
		/>
	);
}

describe( 'View settings', () => {
	it( 'focuses the first tab when the drawer opens', async () => {
		await render(
			<ViewSettingsExample
				initialView={ { ...defaultView, fields: [] } }
			/>
		);
		await userEvent.click(
			page.getByRole( 'button', { name: 'View options' } )
		);
		const drawer = page.getByRole( 'dialog', { name: 'View settings' } );
		await expect
			.element( drawer.getByRole( 'tab', { name: 'Appearance' } ) )
			.toHaveFocus();
	} );

	it( 'lists title and description when there are no other properties', async () => {
		const onChange = vi.fn();
		await render(
			<ViewSettingsExample
				onChange={ onChange }
				initialView={ {
					...defaultView,
					fields: [],
					descriptionField: 'author',
				} }
			/>
		);
		await userEvent.click(
			page.getByRole( 'button', { name: 'View options' } )
		);
		const drawer = page.getByRole( 'dialog', { name: 'View settings' } );
		await userEvent.click(
			drawer.getByRole( 'tab', { name: 'Property visibility' } )
		);
		await expect
			.element( drawer.getByText( 'No properties available.' ) )
			.not.toBeInTheDocument();
		await userEvent.click(
			drawer.getByRole( 'button', { name: 'Author', exact: true } )
		);
		expect( onChange ).toHaveBeenLastCalledWith(
			expect.objectContaining( { showDescription: false } )
		);
	} );

	it( 'updates the view from the settings drawer', async () => {
		const onChange = vi.fn();
		await render( <ViewSettingsExample onChange={ onChange } /> );
		await userEvent.click(
			page.getByRole( 'button', { name: 'View options' } )
		);
		const drawer = page.getByRole( 'dialog', { name: 'View settings' } );
		await userEvent.click(
			drawer.getByRole( 'combobox', { name: 'Layout', exact: true } )
		);
		await userEvent.click(
			page.getByRole( 'option', { name: 'Grid', exact: true } )
		);
		expect( onChange ).toHaveBeenLastCalledWith(
			expect.objectContaining( { type: 'grid' } )
		);
		await expect.element( drawer ).toBeVisible();
		await userEvent.click(
			drawer.getByRole( 'tab', { name: 'Property visibility' } )
		);
		await userEvent.click(
			drawer.getByRole( 'button', { name: 'Author', exact: true } )
		);
		expect( onChange ).toHaveBeenLastCalledWith(
			expect.objectContaining( { type: 'grid', fields: [] } )
		);
	} );

	it( 'resets the view from the settings drawer', async () => {
		await render(
			<ViewSettingsExample
				initialView={ {
					...defaultView,
					type: 'grid',
					filters: [
						{ field: 'author', operator: 'is', value: 'john' },
					],
				} }
			/>
		);
		await userEvent.click(
			page.getByRole( 'button', { name: 'View options' } )
		);
		const drawer = page.getByRole( 'dialog', { name: 'View settings' } );
		await userEvent.click(
			drawer.getByRole( 'button', { name: 'Reset view', exact: true } )
		);
		await expect
			.element( drawer.getByRole( 'button', { name: 'Reset view' } ) )
			.toHaveAttribute( 'aria-disabled', 'true' );
		await userEvent.click(
			drawer.getByRole( 'button', { name: 'Close', exact: true } )
		);
		await expect
			.element(
				page
					.getByRole( 'table' )
					.getByRole( 'cell', { name: 'Hello World' } )
			)
			.toBeVisible();
		await expect
			.element(
				page
					.getByRole( 'table' )
					.getByRole( 'cell', { name: 'Homepage' } )
			)
			.toBeVisible();
	} );
} );
