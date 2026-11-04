import {
	act,
	isInaccessible,
	render,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from '@wordpress/element';
import { speak } from '@wordpress/a11y';
import { getSettings, setSettings } from '@wordpress/date';
import Dataform from '../index';
import useFormValidity from '../../hooks/use-form-validity';

globalThis.wpVitest.mockMatchMedia();

vi.mock( import( '@wordpress/a11y' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	speak: vi.fn(),
} ) );

const noop = () => {};

// Applies the edits reported by `onChange` back to `data`, the way real
// consumers do. Text controls are strictly controlled, so without this
// feedback loop typed characters would not accumulate in the input.
function StatefulDataform< Item extends object >( {
	data: initialData,
	onChange,
	...props
}: React.ComponentProps< typeof Dataform< Item > > ) {
	const [ currentData, setCurrentData ] = useState( initialData );
	return (
		<Dataform< Item >
			{ ...props }
			data={ currentData }
			onChange={ ( edits ) => {
				setCurrentData( ( prev ) => ( { ...prev, ...edits } ) );
				onChange( edits );
			} }
		/>
	);
}

const fields = [
	{
		id: 'title',
		label: 'Title',
		type: 'text' as const,
	},
	{
		id: 'order',
		label: 'Order',
		type: 'integer' as const,
	},
	{
		id: 'author',
		label: 'Author',
		type: 'integer' as const,
		elements: [
			{ value: 1, label: 'Jane' },
			{ value: 2, label: 'John' },
		],
	},
];

const form = {
	fields: [ 'title', 'order', 'author' ],
};

const data = {
	title: 'Hello World',
	author: 1,
	order: 1,
};

const fieldsSelector = {
	title: {
		view: () =>
			screen.getByRole( 'button', {
				name: /edit title/i,
			} ),
		edit: () =>
			screen.getByRole( 'textbox', {
				name: /title/i,
			} ),
	},
	author: {
		view: () =>
			screen.getByRole( 'button', {
				name: /edit author/i,
			} ),
		edit: () =>
			screen.queryByRole( 'combobox', {
				name: /author/i,
			} ),
	},
	order: {
		view: () =>
			screen.getByRole( 'button', {
				name: /edit order/i,
			} ),
		edit: () =>
			screen.getByRole( 'spinbutton', {
				name: /order/i,
			} ),
	},
};

describe( 'DataForm component', () => {
	describe( 'in regular mode', () => {
		it.each( [ 'top', 'side', 'none' ] as const )(
			'renders a read-only field without an edit control with %s labels',
			( labelPosition ) => {
				render(
					<Dataform
						onChange={ noop }
						fields={ [
							{
								id: 'status',
								label: 'Account status',
								readOnly: true,
								render: () => <span>Account connected</span>,
							},
						] }
						form={ {
							layout: { type: 'regular', labelPosition },
							fields: [ 'status' ],
						} }
						data={ {} }
					/>
				);

				expect( screen.getByText( 'Account connected' ) ).toBeVisible();
				expect(
					screen.queryAllByText( 'Account status' )
				).toHaveLength( labelPosition === 'none' ? 0 : 1 );
			}
		);

		it( 'passes the form field config to the edit control', () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ [
						{
							id: 'title',
							label: 'Title',
							Edit: ( { config } ) => (
								<span>
									Variant: { String( config?.variant ) }
								</span>
							),
						},
					] }
					form={ {
						fields: [
							{ id: 'title', config: { variant: 'compact' } },
						],
					} }
					data={ data }
				/>
			);

			expect( screen.getByText( 'Variant: compact' ) ).toBeVisible();
		} );

		it( 'merges the form field config over the field edit config', () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ [
						{
							id: 'notes',
							label: 'Notes',
							type: 'text',
							Edit: { control: 'textarea', rows: 2 },
						},
					] }
					form={ {
						fields: [ { id: 'notes', config: { rows: 7 } } ],
					} }
					data={ { notes: '' } }
				/>
			);

			expect(
				screen.getByRole( 'textbox', { name: 'Notes' } )
			).toHaveAttribute( 'rows', '7' );
		} );

		it( 'keeps an editable field without an edit control hidden', () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ [
						{
							id: 'status',
							label: 'Account status',
							render: () => <span>Account connected</span>,
						},
					] }
					form={ { fields: [ 'status' ] } }
					data={ {} }
				/>
			);

			expect(
				screen.queryByText( 'Account connected' )
			).not.toBeInTheDocument();
			expect(
				screen.queryByText( 'Account status' )
			).not.toBeInTheDocument();
		} );

		it( 'should display fields', () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ fields }
					form={ form }
					data={ data }
				/>
			);

			expect( fieldsSelector.title.edit() ).toBeInTheDocument();
			expect( fieldsSelector.order.edit() ).toBeInTheDocument();
			expect( fieldsSelector.author.edit() ).toBeInTheDocument();
		} );

		it( 'should render custom Edit component', () => {
			const fieldsWithCustomEditComponent = fields.map( ( field ) => {
				if ( field.id === 'title' ) {
					return {
						...field,
						Edit: () => {
							return <span>This is the Title Field</span>;
						},
					};
				}
				return field;
			} );

			render(
				<Dataform
					onChange={ noop }
					fields={ fieldsWithCustomEditComponent }
					form={ form }
					data={ data }
				/>
			);

			const titleField = screen.getByText( 'This is the Title Field' );
			expect( titleField ).toBeInTheDocument();
		} );

		it( 'should call onChange with the correct value for each typed character', async () => {
			const onChange = vi.fn();
			render(
				<StatefulDataform
					onChange={ onChange }
					fields={ fields }
					form={ form }
					data={ { ...data, title: '' } }
				/>
			);

			const titleInput = fieldsSelector.title.edit();
			const user = userEvent.setup();
			await user.clear( titleInput );
			expect( titleInput ).toHaveValue( '' );
			const newValue = 'Hello folks!';
			await user.type( titleInput, newValue );
			expect( onChange ).toHaveBeenCalledTimes( newValue.length );
			for ( let i = 0; i < newValue.length; i++ ) {
				expect( onChange ).toHaveBeenNthCalledWith( i + 1, {
					title: newValue.slice( 0, i + 1 ),
				} );
			}
		} );

		it( 'should allow decimal input for number fields', async () => {
			const onChange = vi.fn();
			const fieldsWithNumber = [
				...fields,
				{
					id: 'price',
					label: 'Price',
					type: 'number' as const,
				},
			];
			const formWithNumber = {
				...form,
				fields: [ ...form.fields, 'price' ],
			};
			render(
				<Dataform
					onChange={ onChange }
					fields={ fieldsWithNumber }
					form={ formWithNumber }
					data={ { ...data, price: 2.5 } }
				/>
			);

			const priceInput = screen.getByRole( 'spinbutton', {
				name: /price/i,
			} );
			expect( priceInput ).toHaveValue( 2.5 );

			const user = userEvent.setup();
			await user.clear( priceInput );
			await user.type( priceInput, '3.75' );

			expect( onChange ).toHaveBeenLastCalledWith( { price: 3.75 } );
			expect( priceInput ).toHaveValue( 3.75 );
		} );

		it( 'should edit time fields with a time input', async () => {
			const onChange = vi.fn();
			const fieldsWithTime = [
				...fields,
				{
					id: 'startTime',
					label: 'Start time',
					type: 'time' as const,
				},
			];
			render(
				<StatefulDataform
					onChange={ onChange }
					fields={ fieldsWithTime }
					form={ { ...form, fields: [ 'startTime' ] } }
					data={ { ...data, startTime: '14:30' } }
				/>
			);

			const timeInput = screen.getByLabelText( /start time/i );
			expect( timeInput ).toHaveAttribute( 'type', 'time' );
			expect( timeInput ).toHaveValue( '14:30' );

			const user = userEvent.setup();
			await user.clear( timeInput );
			await user.type( timeInput, '18:45' );

			expect( onChange ).toHaveBeenLastCalledWith( {
				startTime: '18:45',
			} );
		} );

		it( 'should constrain the time input to the field min, max and format', () => {
			const fieldsWithTime = [
				...fields,
				{
					id: 'startTime',
					label: 'Start time',
					type: 'time' as const,
					format: { time: 'H:i:s' },
					isValid: { min: '09:00', max: '17:00' },
				},
			];
			render(
				<Dataform
					onChange={ noop }
					fields={ fieldsWithTime }
					form={ { ...form, fields: [ 'startTime' ] } }
					data={ { ...data, startTime: '14:30' } }
				/>
			);

			const timeInput = screen.getByLabelText( /start time/i );
			expect( timeInput ).toHaveAttribute( 'min', '09:00' );
			expect( timeInput ).toHaveAttribute( 'max', '17:00' );
			// Seconds in the format make the input offer a seconds field.
			expect( timeInput ).toHaveAttribute( 'step', '1' );
		} );

		it( 'should normalize tolerated time values for the time input', () => {
			const fieldsWithTime = [
				...fields,
				{
					id: 'startTime',
					label: 'Start time',
					type: 'time' as const,
				},
			];
			const renderWithValue = ( startTime: string ) => (
				<Dataform
					onChange={ noop }
					fields={ fieldsWithTime }
					form={ { ...form, fields: [ 'startTime' ] } }
					data={ { ...data, startTime } }
				/>
			);
			const { rerender } = render( renderWithValue( '9:30' ) );

			// `input[type=time]` accepts only zero-padded `HH:mm[:ss]`.
			const timeInput = screen.getByLabelText( /start time/i );
			expect( timeInput ).toHaveValue( '09:30' );

			rerender( renderWithValue( '14:30Z' ) );
			expect( timeInput ).toHaveValue( '14:30' );

			// A value carrying seconds gets a seconds field even when the
			// format does not ask for them.
			rerender( renderWithValue( '14:30:45' ) );
			expect( timeInput ).toHaveValue( '14:30:45' );
			expect( timeInput ).toHaveAttribute( 'step', '1' );
		} );

		it( 'should render combined fields correctly', async () => {
			const formWithCombinedFields = {
				fields: [
					'order',
					{
						id: 'title',
						children: [ 'title', 'author' ],
						label: "Title and author's name",
					},
				],
			};

			render(
				<Dataform
					onChange={ noop }
					fields={ fields }
					form={ formWithCombinedFields }
					data={ data }
				/>
			);

			expect(
				screen.getByText( "Title and author's name" )
			).toBeInTheDocument();
		} );
	} );

	describe( 'in panel mode', () => {
		const formPanelMode = {
			...form,
			layout: {
				type: 'panel',
				labelPosition: 'side',
			} as const,
		};
		it( 'should display fields', async () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ fields }
					form={ formPanelMode }
					data={ data }
				/>
			);

			const user = await userEvent.setup();

			for ( const field of Object.values( fieldsSelector ) ) {
				const button = field.view();
				await user.click( button );
				expect( field.edit() ).toBeInTheDocument();
			}
		} );

		it( 'passes the form field config to the edit control in the panel', async () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ [
						{
							id: 'title',
							label: 'Title',
							Edit: ( { config } ) => (
								<span>
									Variant: { String( config?.variant ) }
								</span>
							),
						},
					] }
					form={ {
						layout: { type: 'panel' },
						fields: [
							{ id: 'title', config: { variant: 'compact' } },
						],
					} }
					data={ data }
				/>
			);

			const user = await userEvent.setup();
			await user.click( fieldsSelector.title.view() );

			expect( screen.getByText( 'Variant: compact' ) ).toBeVisible();
		} );

		it( 'should use dropdown panel type by default', async () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ fields }
					form={ formPanelMode }
					data={ data }
				/>
			);

			const user = await userEvent.setup();
			const titleButton = fieldsSelector.title.view();
			await user.click( titleButton );

			// Should show dropdown content (not modal)
			expect(
				screen.getByRole( 'textbox', { name: /title/i } )
			).toBeInTheDocument();
			// Should not have modal dialog
			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
			// Should not have modal buttons (Cancel/Apply)
			expect(
				screen.queryByRole( 'button', { name: /cancel/i } )
			).not.toBeInTheDocument();
			expect(
				screen.queryByRole( 'button', { name: /apply/i } )
			).not.toBeInTheDocument();
		} );

		it( 'should use dropdown panel type when explicitly set', async () => {
			const formWithDropdownPanel = {
				...form,
				layout: {
					type: 'panel',
					labelPosition: 'side',
					openAs: 'dropdown',
				} as const,
			};

			render(
				<Dataform
					onChange={ noop }
					fields={ fields }
					form={ formWithDropdownPanel }
					data={ data }
				/>
			);

			const user = await userEvent.setup();
			const titleButton = fieldsSelector.title.view();
			await user.click( titleButton );

			// Should show dropdown content
			expect(
				screen.getByRole( 'textbox', { name: /title/i } )
			).toBeInTheDocument();
		} );

		it( 'should use modal panel type when set', async () => {
			const formWithModalPanel = {
				...form,
				layout: {
					type: 'panel',
					labelPosition: 'side',
					openAs: 'modal',
				} as const,
			};

			render(
				<Dataform
					onChange={ noop }
					fields={ fields }
					form={ formWithModalPanel }
					data={ data }
				/>
			);

			const user = await userEvent.setup();
			const titleButton = fieldsSelector.title.view();
			await user.click( titleButton );

			// Should show modal content
			expect( screen.getByRole( 'dialog' ) ).toBeInTheDocument();
			expect(
				screen.getByRole( 'textbox', { name: /title/i } )
			).toBeInTheDocument();
		} );

		it( 'should close modal when cancel button is clicked', async () => {
			const formWithModalPanel = {
				...form,
				layout: {
					type: 'panel',
					labelPosition: 'side',
					openAs: 'modal',
				} as const,
			};

			render(
				<Dataform
					onChange={ noop }
					fields={ fields }
					form={ formWithModalPanel }
					data={ data }
				/>
			);

			const user = await userEvent.setup();
			const titleButton = fieldsSelector.title.view();
			await user.click( titleButton );

			// Modal should be open
			expect( screen.getByRole( 'dialog' ) ).toBeInTheDocument();

			// Click cancel button
			const cancelButton = screen.getByRole( 'button', {
				name: /cancel/i,
			} );
			await user.click( cancelButton );

			// Modal should be closed
			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		} );

		it( 'should apply changes and close modal when apply button is clicked', async () => {
			const onChange = vi.fn();
			const formWithModalPanel = {
				...form,
				layout: {
					type: 'panel',
					labelPosition: 'side',
					openAs: 'modal',
				} as const,
			};

			render(
				<Dataform
					onChange={ onChange }
					fields={ fields }
					form={ formWithModalPanel }
					data={ data }
				/>
			);

			const user = await userEvent.setup();
			const titleButton = fieldsSelector.title.view();
			await user.click( titleButton );

			// Modal should be open
			expect( screen.getByRole( 'dialog' ) ).toBeInTheDocument();

			// Type in the input
			const titleInput = screen.getByRole( 'textbox', {
				name: /title/i,
			} );
			await user.clear( titleInput );
			await user.type( titleInput, 'New Title' );

			// Click apply button
			const applyButton = screen.getByRole( 'button', {
				name: /apply/i,
			} );
			await user.click( applyButton );

			// Modal should be closed and onChange should be called
			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
			expect( onChange ).toHaveBeenCalledWith( { title: 'New Title' } );
		} );

		it( 'should call onChange with the correct value for each typed character', async () => {
			const onChange = vi.fn();
			render(
				<StatefulDataform
					onChange={ onChange }
					fields={ fields }
					form={ formPanelMode }
					data={ { ...data, title: '' } }
				/>
			);

			const titleButton = fieldsSelector.title.view();
			const user = await userEvent.setup();
			await user.click( titleButton );
			const input = fieldsSelector.title.edit();
			expect( input ).toHaveValue( '' );
			const newValue = 'Hello folks!';
			await user.type( input, newValue );
			expect( onChange ).toHaveBeenCalledTimes( newValue.length );
			for ( let i = 0; i < newValue.length; i++ ) {
				expect( onChange ).toHaveBeenNthCalledWith( i + 1, {
					title: newValue.slice( 0, i + 1 ),
				} );
			}
		} );

		it( 'should render combined fields correctly', async () => {
			const formWithCombinedFields = {
				...formPanelMode,
				fields: [
					'order',
					{
						id: 'title',
						children: [ 'title', 'author' ],
						label: "Title and author's name",
					},
				],
			};

			render(
				<Dataform
					onChange={ noop }
					fields={ fields }
					form={ formWithCombinedFields }
					data={ data }
				/>
			);

			const button = screen.getByRole( 'button', {
				name: /edit title and author's name/i,
			} );
			const user = await userEvent.setup();
			await user.click( button );
			expect( fieldsSelector.title.edit() ).toBeInTheDocument();
			expect( fieldsSelector.author.edit() ).toBeInTheDocument();
		} );

		it.each( [ 'dropdown', 'modal' ] as const )(
			'renders a disabled field as text without an edit button (%s)',
			( openAs ) => {
				render(
					<Dataform
						onChange={ noop }
						fields={ fields.map( ( field ) =>
							field.id === 'title'
								? {
										...field,
										isDisabled: ( {
											item,
										}: {
											item: typeof data;
										} ) => item.order === 1,
									}
								: field
						) }
						form={ {
							...formPanelMode,
							layout: { ...formPanelMode.layout, openAs },
						} }
						data={ data }
					/>
				);

				expect( screen.getByText( 'Hello World' ) ).toBeInTheDocument();
				expect(
					screen.queryByRole( 'button', { name: /edit title/i } )
				).not.toBeInTheDocument();
				expect( fieldsSelector.order.view() ).toBeInTheDocument();
			}
		);

		it( 'should render custom render component', async () => {
			const fieldsWithCustomRenderFunction = fields.map( ( field ) => {
				return {
					...field,
					render: () => {
						return <span>This is the { field.id } field</span>;
					},
				};
			} );

			render(
				<Dataform
					onChange={ noop }
					fields={ fieldsWithCustomRenderFunction }
					form={ formPanelMode }
					data={ data }
				/>
			);

			const titleField = screen.getByText( 'This is the title field' );
			const orderField = screen.getByText( 'This is the order field' );
			const authorField = screen.getByText( 'This is the author field' );
			expect( titleField ).toBeInTheDocument();
			expect( orderField ).toBeInTheDocument();
			expect( authorField ).toBeInTheDocument();
		} );

		it( 'should show the placeholder of an empty field when the layout opts in', () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ [
						{
							id: 'title',
							label: 'Title',
							type: 'text',
							placeholder: 'Add a title',
						},
					] }
					form={ {
						layout: { type: 'panel', showPlaceholderIfEmpty: true },
						fields: [ 'title' ],
					} }
					data={ { title: '' } }
				/>
			);

			expect( screen.getByText( 'Add a title' ) ).toBeInTheDocument();
		} );

		it( 'should show the value of a non-empty field before its placeholder', () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ [
						{
							id: 'title',
							label: 'Title',
							type: 'text',
							placeholder: 'Add a title',
						},
					] }
					form={ {
						layout: { type: 'panel', showPlaceholderIfEmpty: true },
						fields: [ 'title' ],
					} }
					data={ { title: 'Hello World' } }
				/>
			);

			// The placeholder follows the value, and the styles hide it while
			// the value renders something.
			expect( screen.getByText( 'Hello World' ) ).toBeInTheDocument();
			expect( screen.getByText( 'Add a title' ) ).toBeInTheDocument();
		} );

		it( 'should follow an empty render output of a non-empty field with its placeholder', () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ [
						{
							id: 'author',
							label: 'Author',
							type: 'integer',
							placeholder: 'No author',
							// Like an id matching no record.
							render: () => null,
						},
					] }
					form={ {
						layout: { type: 'panel', showPlaceholderIfEmpty: true },
						fields: [ 'author' ],
					} }
					data={ { author: 99 } }
				/>
			);

			expect( screen.getByText( 'No author' ) ).toBeInTheDocument();
		} );

		it( 'should fall back to the render output when an empty field has no placeholder', () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ [
						{
							id: 'title',
							label: 'Title',
							type: 'text',
							render: () => <span>No title yet</span>,
						},
					] }
					form={ {
						layout: { type: 'panel', showPlaceholderIfEmpty: true },
						fields: [ 'title' ],
					} }
					data={ { title: '' } }
				/>
			);

			expect( screen.getByText( 'No title yet' ) ).toBeInTheDocument();
		} );

		it( 'should not show the placeholder of an empty field by default', () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ [
						{
							id: 'title',
							label: 'Title',
							type: 'text',
							placeholder: 'Add a title',
						},
					] }
					form={ {
						layout: { type: 'panel' },
						fields: [ 'title' ],
					} }
					data={ { title: '' } }
				/>
			);

			expect(
				screen.queryByText( 'Add a title' )
			).not.toBeInTheDocument();
		} );

		it( 'should render custom Edit component', async () => {
			const fieldsWithTitleCustomEditComponent = fields.map(
				( field ) => {
					if ( field.id === 'title' ) {
						return {
							...field,
							Edit: () => {
								return <span>This is the Title Field</span>;
							},
						};
					}
					return field;
				}
			);

			render(
				<Dataform
					onChange={ noop }
					fields={ fieldsWithTitleCustomEditComponent }
					form={ formPanelMode }
					data={ data }
				/>
			);

			const titleButton = fieldsSelector.title.view();
			const user = await userEvent.setup();
			await user.click( titleButton );
			const titleEditField = screen.getByText(
				'This is the Title Field'
			);
			expect( titleEditField ).toBeInTheDocument();
		} );

		it( 'should describe an invalid field trigger with its error message', async () => {
			const user = userEvent.setup();
			render(
				<Dataform
					onChange={ noop }
					fields={ fields }
					form={ formPanelMode }
					data={ { ...data, title: '' } }
					validity={ {
						title: {
							required: {
								type: 'invalid' as const,
								message: 'Title is required.',
							},
						},
					} }
				/>
			);

			// The row only reveals the error after its flyout has been
			// open once.
			await user.click( fieldsSelector.title.view() );
			await user.keyboard( '{Escape}' );
			const titleButton = await screen.findByRole( 'button', {
				name: 'Edit Title (has errors)',
			} );
			expect( titleButton ).toHaveAccessibleDescription(
				/Title is required\./
			);
		} );

		it( 'should describe an invalid field trigger when labels are hidden', async () => {
			const user = userEvent.setup();
			const formPanelNoLabel = {
				...form,
				layout: {
					type: 'panel',
					labelPosition: 'none',
				} as const,
			};
			render(
				<Dataform
					onChange={ noop }
					fields={ fields }
					form={ formPanelNoLabel }
					data={ { ...data, title: '' } }
					validity={ {
						title: {
							required: {
								type: 'invalid' as const,
								message: 'Title is required.',
							},
						},
					} }
				/>
			);

			// The row only reveals the error after its flyout has been
			// open once.
			await user.click( fieldsSelector.title.view() );
			await user.keyboard( '{Escape}' );

			const titleButton = await screen.findByRole( 'button', {
				name: 'Edit Title (has errors)',
			} );
			expect( titleButton ).toHaveAccessibleDescription(
				/Title is required\./
			);
		} );
	} );

	describe( 'in card mode', () => {
		it( 'renders a read-only field without an edit control as its own card', () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ [
						{
							id: 'status',
							label: 'Account status',
							readOnly: true,
							render: () => <span>Account connected</span>,
						},
					] }
					form={ { layout: { type: 'card' }, fields: [ 'status' ] } }
					data={ {} }
				/>
			);

			expect( screen.getByText( 'Account connected' ) ).toBeVisible();
			expect( screen.getAllByText( 'Account status' ) ).toHaveLength( 1 );
		} );

		it( 'renders the header summary of a card that cannot be collapsed', () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ [
						...fields,
						{
							id: 'status',
							label: 'Status',
							readOnly: true,
							render: () => <span>Published</span>,
						},
					] }
					form={ {
						fields: [
							{
								id: 'details',
								label: 'Details',
								layout: {
									type: 'card',
									isCollapsible: false,
									summary: [
										{ id: 'status', visibility: 'always' },
									],
								},
								children: [ 'title' ],
							},
						],
					} }
					data={ data }
				/>
			);

			const summary = screen.getByText( 'Published' );
			expect( summary ).toBeVisible();
			// No toggle describes it, so it mustn't be hidden from assistive
			// technology.
			expect( isInaccessible( summary ) ).toBe( false );
			// The summary is a div, which a span can't contain.
			// eslint-disable-next-line testing-library/no-node-access
			const summaryList = summary.closest(
				'.dataforms-layouts-card__field-summary'
			);
			expect( summaryList?.parentElement?.tagName ).toBe( 'DIV' );
		} );

		it( 'does not render an empty card for an editable field without an edit control', () => {
			const { container } = render(
				<Dataform
					onChange={ noop }
					fields={ [
						{
							id: 'status',
							label: 'Account status',
							render: () => <span>Account connected</span>,
						},
					] }
					form={ { layout: { type: 'card' }, fields: [ 'status' ] } }
					data={ {} }
				/>
			);

			expect(
				screen.queryByText( 'Account connected' )
			).not.toBeInTheDocument();
			expect(
				screen.queryByText( 'Account status' )
			).not.toBeInTheDocument();
			expect(
				// An empty card has no accessible role or text to query.
				// eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
				container.querySelector( '.dataforms-layouts-card__field' )
			).not.toBeInTheDocument();
		} );

		it( 'wraps the toggle of a collapsible card in a heading when headingLevel is set', () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ fields }
					form={ {
						layout: { type: 'card', headingLevel: 3 },
						fields: [
							{
								id: 'mainCard',
								label: 'Main card',
								children: [ 'title' ],
							},
						],
					} }
					data={ data }
				/>
			);

			const heading = screen.getByRole( 'heading', {
				level: 3,
				name: /main card/i,
			} );
			// A native heading can't contain the toggle, so the wrapper takes
			// heading semantics through ARIA.
			expect( heading ).toHaveAttribute( 'role', 'heading' );
			expect(
				within( heading ).getByRole( 'button', { name: /main card/i } )
			).toBeVisible();
		} );

		it( 'renders the title of a static card as a heading when headingLevel is set', () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ fields }
					form={ {
						layout: {
							type: 'card',
							isCollapsible: false,
							headingLevel: 2,
						},
						fields: [
							{
								id: 'mainCard',
								label: 'Main card',
								children: [ 'title' ],
							},
						],
					} }
					data={ data }
				/>
			);

			expect(
				screen.getByRole( 'heading', { level: 2, name: 'Main card' } )
			).toBeVisible();
		} );

		it( 'does not render a heading when headingLevel is not set', () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ fields }
					form={ {
						layout: { type: 'card' },
						fields: [
							{
								id: 'mainCard',
								label: 'Main card',
								children: [ 'title' ],
							},
						],
					} }
					data={ data }
				/>
			);

			expect( screen.queryByRole( 'heading' ) ).not.toBeInTheDocument();
		} );

		it( 'shows the description of a card only while the card is open by default', async () => {
			const user = userEvent.setup();
			render(
				<Dataform
					onChange={ noop }
					fields={ fields }
					form={ {
						layout: { type: 'card', isOpened: false },
						fields: [
							{
								id: 'mainCard',
								label: 'Main card',
								description: 'The main details of the post.',
								children: [ 'title' ],
							},
						],
					} }
					data={ data }
				/>
			);

			expect(
				screen.getByText( 'The main details of the post.' )
			).not.toBeVisible();

			await user.click(
				screen.getByRole( 'button', { name: /main card/i } )
			);

			expect(
				screen.getByText( 'The main details of the post.' )
			).toBeVisible();
		} );

		it( 'shows the description of a collapsed card in its header when descriptionVisibility is always', () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ fields }
					form={ {
						layout: {
							type: 'card',
							isOpened: false,
							descriptionVisibility: 'always',
						},
						fields: [
							{
								id: 'mainCard',
								label: 'Main card',
								description: 'The main details of the post.',
								children: [ 'title' ],
							},
						],
					} }
					data={ data }
				/>
			);

			expect(
				screen.getByText( 'The main details of the post.' )
			).toBeVisible();
			expect(
				screen.getByRole( 'button', { name: /main card/i } )
			).toHaveAccessibleDescription( 'The main details of the post.' );
		} );

		it( 'shows the description of a static card in its header when descriptionVisibility is always', () => {
			render(
				<Dataform
					onChange={ noop }
					fields={ fields }
					form={ {
						layout: {
							type: 'card',
							isCollapsible: false,
							descriptionVisibility: 'always',
						},
						fields: [
							{
								id: 'mainCard',
								label: 'Main card',
								description: 'The main details of the post.',
								children: [ 'title' ],
							},
						],
					} }
					data={ data }
				/>
			);

			const description = screen.getByText(
				'The main details of the post.'
			);
			expect( description ).toBeVisible();
			// No toggle describes it, so it mustn't be hidden from assistive
			// technology.
			expect( isInaccessible( description ) ).toBe( false );
		} );

		const fieldsWithRequiredTitle = fields.map( ( field ) =>
			field.id === 'title'
				? { ...field, isValid: { required: true } }
				: field
		);

		const formCardMode = {
			layout: { type: 'card' } as const,
			fields: [
				{
					id: 'mainCard',
					label: 'Main card',
					children: [ 'title', 'order', 'author' ],
				},
			],
		};

		it( 'should preserve the natural tab order when a field inside the card is blurred', async () => {
			const user = userEvent.setup();
			render(
				<Dataform
					onChange={ noop }
					fields={ fieldsWithRequiredTitle }
					form={ formCardMode }
					// Empty title makes the required field invalid.
					data={ { ...data, title: '' } }
				/>
			);

			const titleInput = screen.getByRole( 'textbox', {
				name: /title/i,
			} );
			const orderInput = fieldsSelector.order.edit();
			await user.click( orderInput );
			await user.tab();

			// Focus is not hijacked by the invalid field...
			expect( titleInput ).not.toHaveFocus();
			// ...and moving focus within the card doesn't show errors
			// for fields the user hasn't interacted with.
			expect(
				screen.queryByText( 'Constraints not satisfied' )
			).not.toBeInTheDocument();
		} );

		it( 'should show errors for invalid fields when focus leaves the card, without moving focus', async () => {
			const user = userEvent.setup();
			render(
				<>
					<Dataform
						onChange={ noop }
						fields={ fieldsWithRequiredTitle }
						form={ formCardMode }
						data={ { ...data, title: '' } }
					/>
					<button type="button">Outside</button>
				</>
			);

			const orderInput = fieldsSelector.order.edit();
			await user.click( orderInput );

			const outsideButton = screen.getByRole( 'button', {
				name: 'Outside',
			} );
			await user.click( outsideButton );

			// The required error for the untouched title field is shown...
			expect(
				await screen.findByText( 'Constraints not satisfied' )
			).toBeVisible();
			// ...but focus is not moved back into the card.
			expect( outsideButton ).toHaveFocus();
		} );

		it( 'should not show errors when tabbing past the header of a collapsed card', async () => {
			const user = userEvent.setup();
			// TODO: jsdom-only reset; browsers keep a content-visibility:hidden panel out of the tab order, but user-event only skips display:none.
			const collapsedPanelReset = document.createElement( 'style' );
			collapsedPanelReset.textContent =
				'[hidden="until-found"] { display: none; }';
			document.head.appendChild( collapsedPanelReset );
			render(
				<>
					<Dataform
						onChange={ noop }
						fields={ fieldsWithRequiredTitle }
						form={ {
							...formCardMode,
							fields: [
								{
									...formCardMode.fields[ 0 ],
									layout: {
										type: 'card' as const,
										isOpened: false,
									},
								},
							],
						} }
						data={ { ...data, title: '' } }
					/>
					<button type="button">Outside</button>
				</>
			);

			// Tab to the collapse toggle, then past it, without ever
			// expanding the card.
			await user.tab();
			expect(
				screen.getByRole( 'button', { name: /main card/i } )
			).toHaveFocus();
			await user.tab();

			expect(
				screen.getByRole( 'button', { name: 'Outside' } )
			).toHaveFocus();
			expect(
				screen.queryByText( /needs? attention/ )
			).not.toBeInTheDocument();

			collapsedPanelReset.remove();
		} );

		it( 'should show errors for fields that become invalid after focus already left the card once', async () => {
			const user = userEvent.setup();

			// The title is only valid while the order is 1, so it can become
			// invalid without the user ever focusing it.
			const fieldsWithCrossFieldRule = fields.map( ( field ) =>
				field.id === 'title'
					? {
							...field,
							isValid: {
								custom: ( item: typeof data ) =>
									item.order === 1
										? null
										: 'Title is not allowed for this order.',
							},
						}
					: field
			);

			function ControlledForm() {
				const [ item, setItem ] = useState( data );
				const { validity } = useFormValidity(
					item,
					fieldsWithCrossFieldRule,
					formCardMode
				);
				return (
					<>
						<Dataform
							onChange={ ( edits ) =>
								setItem( ( prev ) => ( {
									...prev,
									...edits,
								} ) )
							}
							fields={ fieldsWithCrossFieldRule }
							form={ formCardMode }
							data={ item }
							validity={ validity }
						/>
						<button type="button">Outside</button>
					</>
				);
			}

			render( <ControlledForm /> );

			const outsideButton = screen.getByRole( 'button', {
				name: 'Outside',
			} );
			const errorText = 'Title is not allowed for this order.';

			// Leave the card once while every field is still valid.
			await user.click( fieldsSelector.order.edit() );
			await user.click( outsideButton );
			expect( screen.queryByText( errorText ) ).not.toBeInTheDocument();

			// Invalidate the never-focused title field, then leave again.
			await user.type( fieldsSelector.order.edit(), '2' );
			await user.click( outsideButton );

			expect( await screen.findByText( errorText ) ).toBeVisible();
		} );

		it( 'should announce how many fields need attention when focus leaves the card', async () => {
			const user = userEvent.setup();
			render(
				<>
					<Dataform
						onChange={ noop }
						fields={ fieldsWithRequiredTitle }
						form={ formCardMode }
						data={ { ...data, title: '' } }
						validity={ {
							mainCard: {
								children: {
									title: {
										required: {
											type: 'invalid' as const,
											message: 'Title is required.',
										},
									},
								},
							},
						} }
					/>
					<button type="button">Outside</button>
				</>
			);

			await user.click( fieldsSelector.order.edit() );
			await user.click(
				screen.getByRole( 'button', { name: 'Outside' } )
			);

			expect( speak ).toHaveBeenCalledWith(
				'1 field needs attention',
				'polite'
			);
		} );

		it( 'should not announce when focus leaves the card while it is collapsed', async () => {
			const user = userEvent.setup();
			render(
				<>
					<Dataform
						onChange={ noop }
						fields={ fieldsWithRequiredTitle }
						form={ formCardMode }
						data={ { ...data, title: '' } }
						validity={ {
							mainCard: {
								children: {
									title: {
										required: {
											type: 'invalid' as const,
											message: 'Title is required.',
										},
									},
								},
							},
						} }
					/>
					<button type="button">Outside</button>
				</>
			);

			// Focus a field inside the card, then collapse it. The toggle is
			// inside the card, so focus hasn't left it yet.
			await user.click( fieldsSelector.order.edit() );
			await user.click(
				screen.getByRole( 'button', { name: /main card/i } )
			);
			vi.mocked( speak ).mockClear();

			await user.click(
				screen.getByRole( 'button', { name: 'Outside' } )
			);

			expect( speak ).not.toHaveBeenCalled();
		} );

		it( 'should show errors for invalid fields after the card is collapsed and expanded', async () => {
			const user = userEvent.setup();
			render(
				<Dataform
					onChange={ noop }
					fields={ fieldsWithRequiredTitle }
					form={ formCardMode }
					data={ { ...data, title: '' } }
				/>
			);

			expect(
				screen.queryByText( 'Constraints not satisfied' )
			).not.toBeInTheDocument();

			const toggle = screen.getByRole( 'button', {
				name: /main card/i,
			} );
			await user.click( toggle );
			await user.click( toggle );

			expect(
				await screen.findByText( 'Constraints not satisfied' )
			).toBeVisible();
		} );
	} );

	describe( 'in details mode', () => {
		const fieldsWithRequiredTitle = fields.map( ( field ) =>
			field.id === 'title'
				? { ...field, isValid: { required: true } }
				: field
		);

		const formDetailsMode = {
			layout: { type: 'details' as const },
			fields: [
				{
					id: 'moreDetails',
					label: 'More details',
					children: [ 'title', 'order' ],
				},
			],
		};

		it( 'should show errors for invalid fields once focus leaves it', async () => {
			const user = userEvent.setup();
			render(
				<>
					<Dataform
						onChange={ noop }
						fields={ fieldsWithRequiredTitle }
						form={ formDetailsMode }
						data={ { ...data, title: '' } }
					/>
					<button type="button">Outside</button>
				</>
			);

			// Expand the disclosure so its fields, and any error they show,
			// are visible.
			await user.click( screen.getByText( 'More details' ) );
			await waitFor( () =>
				expect( fieldsSelector.order.edit() ).toBeVisible()
			);
			await user.click( fieldsSelector.order.edit() );

			// Leave by keyboard: a click would re-assign focus afterwards and
			// mask a focus steal.
			await user.tab();

			expect(
				await screen.findByText( 'Constraints not satisfied' )
			).toBeVisible();
			expect(
				screen.getByRole( 'button', { name: 'Outside' } )
			).toHaveFocus();
		} );

		it( 'should not announce when focus leaves it while collapsed', async () => {
			const user = userEvent.setup();
			render(
				<>
					<Dataform
						onChange={ noop }
						fields={ fieldsWithRequiredTitle }
						form={ formDetailsMode }
						data={ { ...data, title: '' } }
						validity={ {
							moreDetails: {
								children: {
									title: {
										required: {
											type: 'invalid' as const,
											message: 'Title is required.',
										},
									},
								},
							},
						} }
					/>
					<button type="button">Outside</button>
				</>
			);

			// Expand the disclosure and focus a field inside it.
			const summary = screen.getByText( 'More details' );
			await user.click( summary );
			await waitFor( () =>
				expect( fieldsSelector.order.edit() ).toBeVisible()
			);
			await user.click( fieldsSelector.order.edit() );

			// Close it while focus is still inside, as when the summary is
			// clicked in a browser, where it receives focus. jsdom leaves
			// focus where it was, so close programmatically instead.
			// eslint-disable-next-line testing-library/no-node-access
			const details = summary.closest( 'details' );
			await act( async () => {
				details!.open = false;
			} );
			vi.mocked( speak ).mockClear();

			await user.click(
				screen.getByRole( 'button', { name: 'Outside' } )
			);

			expect( speak ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'datetime fields', () => {
		const originalSettings = getSettings();

		beforeEach( () => {
			setSettings( {
				...originalSettings,
				timezone: {
					...originalSettings.timezone,
					string: 'UTC',
				},
			} );
		} );

		afterEach( () => {
			setSettings( originalSettings );
		} );

		const datetimeFields = [
			{
				id: 'date',
				label: 'Date',
				type: 'datetime' as const,
				isValid: { required: true },
			},
		];

		const datetimeForm = {
			fields: [ 'date' ],
		};

		const dayButton = ( date: Date ) =>
			screen.getByRole( 'button', {
				name: new RegExp(
					new Intl.DateTimeFormat( 'en-US', {
						weekday: 'long',
						year: 'numeric',
						month: 'long',
						day: 'numeric',
					} ).format( date )
				),
			} );

		// Waits out any timeouts scheduled by the control, so that a
		// duplicate update scheduled for a later tick is not missed.
		const flushTimeouts = () =>
			act(
				() => new Promise( ( resolve ) => setTimeout( resolve, 10 ) )
			);

		function ControlledForm( {
			onChange: onChangeProp = noop,
		}: {
			onChange?: ( edits: { date?: string } ) => void;
		} ) {
			const [ item, setItem ] = useState< {
				date: string | undefined;
			} >( { date: '2026-01-10T10:00:00.000Z' } );
			return (
				<Dataform
					onChange={ ( edits ) => {
						onChangeProp( edits );
						setItem( ( prev ) => ( { ...prev, ...edits } ) );
					} }
					fields={ datetimeFields }
					form={ datetimeForm }
					data={ item }
				/>
			);
		}

		it( 'should call onChange once when a date is selected in the calendar', async () => {
			const onChange = vi.fn();
			const user = userEvent.setup();
			render(
				<Dataform
					onChange={ onChange }
					fields={ datetimeFields }
					form={ datetimeForm }
					data={ { date: '2026-01-10T10:00:00.000Z' } }
				/>
			);

			await user.click( dayButton( new Date( 2026, 0, 15 ) ) );
			await flushTimeouts();

			expect( onChange ).toHaveBeenCalledTimes( 1 );
			// The time is preserved from the previous value.
			expect( onChange ).toHaveBeenCalledWith( {
				date: '2026-01-15T10:00:00.000Z',
			} );
			expect( speak ).not.toHaveBeenCalled();
		} );

		it( 'should call onChange once and show the required error when the date is cleared, keeping focus on the day button', async () => {
			const onChange = vi.fn();
			const user = userEvent.setup();

			render( <ControlledForm onChange={ onChange } /> );

			// Clicking the selected day deselects it.
			await user.click( dayButton( new Date( 2026, 0, 10 ) ) );
			await flushTimeouts();

			expect( onChange ).toHaveBeenCalledTimes( 1 );
			expect( onChange ).toHaveBeenCalledWith( { date: undefined } );
			expect(
				await screen.findByText( 'Constraints not satisfied' )
			).toBeVisible();
			// Focus does not move, so the error is announced instead.
			expect( speak ).toHaveBeenCalledWith( 'Constraints not satisfied' );
			expect( dayButton( new Date( 2026, 0, 10 ) ) ).toHaveFocus();
		} );

		it( 'should clear the revealed error when a valid date is selected in the calendar', async () => {
			const user = userEvent.setup();

			render( <ControlledForm /> );

			// Clicking the selected day deselects it, making the field invalid.
			await user.click( dayButton( new Date( 2026, 0, 10 ) ) );
			await flushTimeouts();

			expect(
				await screen.findByText( 'Constraints not satisfied' )
			).toBeVisible();

			await user.click( dayButton( new Date( 2026, 0, 15 ) ) );
			await flushTimeouts();

			expect(
				screen.queryByText( 'Constraints not satisfied' )
			).not.toBeInTheDocument();
		} );
	} );
} );
