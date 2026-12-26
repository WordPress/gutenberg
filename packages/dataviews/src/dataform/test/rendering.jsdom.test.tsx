import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffect, useState } from '@wordpress/element';
import DataForm from '../index';
import type { DataFormControlProps, Field, Form } from '../../types';

globalThis.wpVitest.mockMatchMedia();

// The ids of the fields whose control rendered.
const renderedControls = new Set< string >();
beforeEach( () => {
	renderedControls.clear();
} );

// Passed as the `prefix` of a built-in control to record its renders.
function createProbe( id: string ) {
	return function Probe() {
		useEffect( () => {
			renderedControls.add( id );
		} );
		return null;
	};
}

function StatefulDataForm< Item extends object >( {
	data: initialData,
	onData,
	...props
}: Omit< React.ComponentProps< typeof DataForm< Item > >, 'onChange' > & {
	onData?: ( data: Item ) => void;
} ) {
	const [ data, setData ] = useState( initialData );
	return (
		<DataForm< Item >
			{ ...props }
			data={ data }
			onChange={ ( edits ) => {
				const newData = { ...data, ...edits };
				setData( newData );
				onData?.( newData );
			} }
		/>
	);
}

describe( 'DataForm rendering', () => {
	it( 'only re-renders the control of the field that changes', async () => {
		type Item = { title: string; excerpt: string; date: string };
		const fields: Field< Item >[] = [
			{
				id: 'title',
				label: 'Title',
				type: 'text',
				Edit: { control: 'text', prefix: createProbe( 'title' ) },
			},
			{
				id: 'excerpt',
				label: 'Excerpt',
				type: 'text',
				Edit: { control: 'text', prefix: createProbe( 'excerpt' ) },
			},
			{ id: 'date', label: 'Date', type: 'date' },
		];
		const form: Form = { fields: [ 'title', 'excerpt', 'date' ] };
		const onData = vi.fn();
		const user = userEvent.setup();
		render(
			<StatefulDataForm< Item >
				data={ { title: '', excerpt: '', date: '2026-01-01' } }
				fields={ fields }
				form={ form }
				onData={ onData }
			/>
		);
		expect( [ ...renderedControls ].sort() ).toEqual( [
			'excerpt',
			'title',
		] );

		renderedControls.clear();
		await user.type(
			screen.getByRole( 'textbox', { name: 'Title' } ),
			'a'
		);
		expect( [ ...renderedControls ] ).toEqual( [ 'title' ] );

		renderedControls.clear();
		await user.type(
			screen.getByRole( 'textbox', { name: 'Excerpt' } ),
			'b'
		);
		expect( [ ...renderedControls ] ).toEqual( [ 'excerpt' ] );
		expect( onData ).toHaveBeenLastCalledWith( {
			title: 'a',
			excerpt: 'b',
			date: '2026-01-01',
		} );
	} );

	it( 're-renders a control provided by the consumer when another field changes', async () => {
		type Item = { country: string; region: string };
		const fields: Field< Item >[] = [
			{ id: 'country', label: 'Country', type: 'text' },
			{
				id: 'region',
				label: 'Region',
				Edit: ( { data }: DataFormControlProps< Item > ) => (
					<p>{ `Regions of: ${ data.country }` }</p>
				),
			},
		];
		const user = userEvent.setup();
		render(
			<StatefulDataForm< Item >
				data={ { country: '', region: '' } }
				fields={ fields }
				form={ { fields: [ 'country', 'region' ] } }
			/>
		);

		await user.type(
			screen.getByRole( 'textbox', { name: 'Country' } ),
			'Peru'
		);
		expect( screen.getByText( 'Regions of: Peru' ) ).toBeVisible();
	} );

	it( 're-renders a control when another field changes whether it is disabled', async () => {
		type Item = { locked: boolean; title: string };
		const fields: Field< Item >[] = [
			{ id: 'locked', label: 'Locked', type: 'boolean' },
			{
				id: 'title',
				label: 'Title',
				type: 'text',
				isDisabled: ( { item } ) => item.locked,
			},
		];
		const user = userEvent.setup();
		render(
			<StatefulDataForm< Item >
				data={ { locked: false, title: 'Hello' } }
				fields={ fields }
				form={ { fields: [ 'locked', 'title' ] } }
			/>
		);
		const title = screen.getByRole( 'textbox', { name: 'Title' } );
		expect( title ).toBeEnabled();

		await user.click( screen.getByRole( 'checkbox', { name: 'Locked' } ) );
		expect( title ).toBeDisabled();
	} );

	describe( 'with a `setValue` that derives the edits from the item', () => {
		type Item = { meta: { first: string; second: string } };
		const fields: Field< Item >[] = [
			{
				id: 'first',
				label: 'First',
				type: 'text',
				getValue: ( { item } ) => item.meta.first,
				setValue: ( { item, value } ) => ( {
					meta: { ...item.meta, first: value },
				} ),
			},
			{
				id: 'second',
				label: 'Second',
				type: 'text',
				getValue: ( { item } ) => item.meta.second,
				setValue: ( { item, value } ) => ( {
					meta: { ...item.meta, second: value },
				} ),
			},
		];

		it( 'keeps the changes made to the item by other fields', async () => {
			const onData = vi.fn();
			const user = userEvent.setup();
			render(
				<StatefulDataForm< Item >
					data={ { meta: { first: '', second: '' } } }
					fields={ fields }
					form={ { fields: [ 'first', 'second' ] } }
					onData={ onData }
				/>
			);

			await user.type(
				screen.getByRole( 'textbox', { name: 'First' } ),
				'a'
			);
			// The second control still holds the item from before this edit.
			await user.type(
				screen.getByRole( 'textbox', { name: 'Second' } ),
				'b'
			);
			expect( onData ).toHaveBeenLastCalledWith( {
				meta: { first: 'a', second: 'b' },
			} );
		} );

		it( 'keeps the changes pending in a panel that opens as a modal', async () => {
			const onData = vi.fn();
			const user = userEvent.setup();
			render(
				<StatefulDataForm< Item >
					data={ { meta: { first: '', second: '' } } }
					fields={ fields }
					form={ {
						layout: { type: 'panel', openAs: 'modal' },
						fields: [
							{
								id: 'group',
								label: 'Group',
								children: [ 'first', 'second' ],
							},
						],
					} }
					onData={ onData }
				/>
			);

			await user.click(
				screen.getByRole( 'button', { name: 'Edit Group' } )
			);
			await user.type(
				screen.getByRole( 'textbox', { name: 'First' } ),
				'a'
			);
			await user.type(
				screen.getByRole( 'textbox', { name: 'Second' } ),
				'b'
			);
			await user.click( screen.getByRole( 'button', { name: 'Apply' } ) );
			expect( onData ).toHaveBeenLastCalledWith( {
				meta: { first: 'a', second: 'b' },
			} );
		} );
	} );
} );
