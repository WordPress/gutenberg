import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { fireEvent, screen } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import _Picker from '..';
import type { FocalPointPickerProps } from '../types';

type Log = { name: string; args: unknown[] };
type EventLogger = ( name: string, args: unknown[] ) => void;

const Picker = ( props: React.ComponentProps< typeof _Picker > ) => {
	return <_Picker { ...props } />;
};

const props: FocalPointPickerProps = {
	onChange: vi.fn(),
	url: 'test-url',
	value: {
		x: 0,
		y: 0,
	},
};

describe( 'FocalPointPicker', () => {
	describe( 'focus and blur', () => {
		it( 'clicking the draggable area should focus it', async () => {
			const user = userEvent;

			const mockOnChange = vi.fn();

			await render( <Picker { ...props } onChange={ mockOnChange } /> );

			const draggableArea = screen.getByRole( 'button' );

			await user.click( draggableArea );

			expect( draggableArea ).toHaveFocus();
		} );

		it( 'should stop a drag operation when focus is lost', async () => {
			const mockOnDrag = vi.fn();
			const mockOnDragEnd = vi.fn();
			const mockOnChange = vi.fn();

			await render(
				<Picker
					{ ...props }
					onChange={ mockOnChange }
					onDrag={ mockOnDrag }
					onDragEnd={ mockOnDragEnd }
				/>
			);

			const draggableArea = screen.getByRole( 'button' );

			// Start a gesture without releasing it so Tab can interrupt it.
			fireEvent.mouseDown( draggableArea );

			expect( mockOnDrag ).not.toHaveBeenCalled();
			expect( mockOnDragEnd ).not.toHaveBeenCalled();

			expect( draggableArea ).toHaveFocus();
			await userEvent.tab();
			expect( draggableArea ).not.toHaveFocus();
			await userEvent.hover( draggableArea );

			expect( mockOnDrag ).not.toHaveBeenCalled();
			expect( mockOnDragEnd ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	describe( 'drag gestures', () => {
		it( 'should call onDragStart, onDrag, onDragEnd and onChange in that order', async () => {
			const logs: Log[] = [];
			const eventLogger: EventLogger = ( name, args ) =>
				logs.push( { name, args } );
			const events = [ 'onDragStart', 'onDrag', 'onDragEnd', 'onChange' ];
			const handlers: { [ key: string ]: EventLogger } = {};
			events.forEach( ( name ) => {
				handlers[ name ] = ( ...all ) => eventLogger( name, all );
			} );

			await render( <Picker { ...props } { ...handlers } /> );

			const dragArea = screen.getByRole( 'button' );

			await userEvent.dragAndDrop( dragArea, dragArea, {
				sourcePosition: { x: 10, y: 10 },
				targetPosition: { x: 20, y: 20 },
			} );

			expect(
				events.reduce( ( last, eventName, index ) => {
					return last && logs[ index ].name === eventName;
				}, true )
			).toBe( true );
		} );

		it( 'ends the drag when the pointer is released over an iframe', async () => {
			const onDragEnd = vi.fn();
			const onChange = vi.fn();

			await render(
				<>
					<Picker
						{ ...props }
						onChange={ onChange }
						onDragEnd={ onDragEnd }
					/>
					<iframe
						title="Editor canvas"
						srcDoc="<body>canvas</body>"
						style={ {
							display: 'block',
							width: 240,
							height: 160,
						} }
					/>
				</>
			);

			await userEvent.dragAndDrop(
				screen.getByRole( 'button' ),
				screen.getByTitle( 'Editor canvas' )
			);

			expect( onDragEnd ).toHaveBeenCalledTimes( 1 );
			expect( onChange ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	describe( 'position input dragging', () => {
		it.each( [ 'left', 'top' ] )(
			'keeps the %s position unchanged when dragging its input horizontally',
			async ( position ) => {
				await render(
					<Picker { ...props } value={ { x: 0.5, y: 0.5 } } />
				);

				const input = screen.getByRole( 'spinbutton', {
					name: `Focal point ${ position } position`,
				} );

				await userEvent.dragAndDrop( input, input, {
					sourcePosition: { x: 10, y: 20 },
					targetPosition: { x: 50, y: 20 },
				} );

				expect( input ).toHaveValue( 50 );
			}
		);

		it.each( [
			[ 'left', 'x' ],
			[ 'top', 'y' ],
		] as const )(
			'increases the %s position when dragging its input upward',
			async ( position, axis ) => {
				const onChange = vi.fn();
				await render(
					<Picker
						{ ...props }
						value={ { x: 0.5, y: 0.5 } }
						onChange={ onChange }
					/>
				);

				const input = screen.getByRole( 'spinbutton', {
					name: `Focal point ${ position } position`,
				} );

				await userEvent.dragAndDrop( input, input, {
					sourcePosition: { x: 10, y: 30 },
					targetPosition: { x: 10, y: 0 },
				} );

				expect( onChange ).toHaveBeenCalled();
				expect( onChange.mock.lastCall![ 0 ][ axis ] ).toBeGreaterThan(
					0.5
				);
			}
		);
	} );

	describe( 'resolvePoint handling', () => {
		it( 'should allow value altering', async () => {
			const user = userEvent;

			const spyChange = vi.fn();
			const spy = vi.fn();

			await render(
				<Picker
					{ ...props }
					value={ { x: 0.25, y: 0.25 } }
					onChange={ spyChange }
					resolvePoint={ () => {
						spy();
						return { x: 0.91, y: 0.42 };
					} }
				/>
			);

			// Click and press arrow up
			const dragArea = screen.getByRole( 'button' );

			await user.click( dragArea );
			await user.keyboard( '[ArrowUp]' );

			expect( spy ).toHaveBeenCalled();
			expect( spyChange ).toHaveBeenLastCalledWith( {
				x: 0.91,
				y: 0.42,
			} );
		} );
	} );

	describe( 'controllability', () => {
		it( 'should update value from props', async () => {
			const { rerender } = await render(
				<Picker { ...props } value={ { x: 0.25, y: 0.5 } } />
			);
			const xInput = screen.getByRole( 'spinbutton', {
				name: 'Focal point left position',
			} ) as HTMLButtonElement;
			await rerender(
				<Picker { ...props } value={ { x: 0.93, y: 0.5 } } />
			);
			expect( xInput.value ).toBe( '93' );
		} );
		it( 'call onChange with the expected values', async () => {
			const user = userEvent;

			const spyChange = vi.fn();
			await render(
				<Picker
					{ ...props }
					value={ { x: 0.14, y: 0.62 } }
					onChange={ spyChange }
				/>
			);
			// Focus and press arrow up
			const dragArea = screen.getByRole( 'button' );

			await user.click( dragArea );
			await user.keyboard( '[ArrowDown]' );

			expect( spyChange ).toHaveBeenLastCalledWith( {
				x: 0.14,
				y: 0.63,
			} );
		} );
	} );

	describe( 'value handling', () => {
		it( 'should handle legacy string values', async () => {
			const onChangeSpy = vi.fn();
			await render(
				<Picker
					{ ...props }
					value={ {
						x: '0.1' as unknown as number,
						y: '0.2' as unknown as number,
					} }
					onChange={ onChangeSpy }
				/>
			);
			expect(
				(
					screen.getByRole( 'spinbutton', {
						name: 'Focal point left position',
					} ) as HTMLButtonElement
				 ).value
			).toBe( '10' );
			expect(
				(
					screen.getByRole( 'spinbutton', {
						name: 'Focal point top position',
					} ) as HTMLButtonElement
				 ).value
			).toBe( '20' );
			expect( onChangeSpy ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'label', () => {
		it( 'should render the label as a visible legend', async () => {
			await render( <Picker { ...props } label="Focal point" /> );

			expect(
				screen.getByRole( 'group', { name: 'Focal point' } )
			).toBeVisible();

			const legend = screen.getByText( 'Focal point' );

			expect( legend.tagName ).toBe( 'LEGEND' );
			expect( legend ).toBeVisible();
			expect( legend ).not.toHaveAttribute( 'data-visually-hidden' );
		} );

		it( 'should visually hide the legend when `hideLabelFromVision` is enabled', async () => {
			await render(
				<Picker { ...props } label="Focal point" hideLabelFromVision />
			);

			expect(
				screen.getByRole( 'group', { name: 'Focal point' } )
			).toBeVisible();

			const legend = screen.getByText( 'Focal point' );

			expect( legend.tagName ).toBe( 'LEGEND' );
			expect( legend ).toHaveAttribute( 'data-visually-hidden' );
		} );
	} );
} );
