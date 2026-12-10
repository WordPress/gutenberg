import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { speak } from '@wordpress/a11y';
import { useState } from '@wordpress/element';
import * as Item from '../index';
import type { ReorderDetails } from '../types';

vi.mock( import( '@wordpress/a11y' ), () => ( { speak: vi.fn() } ) );

function SortableFields( {
	onReorder,
}: {
	onReorder?: ( details: ReorderDetails ) => void;
} ) {
	const [ fields, setFields ] = useState( [ 'Title', 'Author', 'Date' ] );

	return (
		<Item.Group
			aria-label="Fields"
			onReorder={ ( details ) => {
				onReorder?.( details );
				setFields( ( current ) => {
					const next = [ ...current ];
					const [ moved ] = next.splice( details.fromIndex, 1 );
					next.splice( details.toIndex, 0, moved );
					return next;
				} );
			} }
		>
			{ fields.map( ( field ) => (
				<Item.ContentRow key={ field }>
					<Item.ReorderHandle label={ `Reorder ${ field }` } />
					<Item.Label>{ field }</Item.Label>
				</Item.ContentRow>
			) ) }
		</Item.Group>
	);
}

function rowLabels() {
	return within( screen.getByRole( 'list', { name: 'Fields' } ) )
		.getAllByRole( 'listitem' )
		.map( ( item ) => item.textContent );
}

describe( 'Item.ReorderHandle', () => {
	it( 'moves the row from its menu, announces the move, and keeps focus on the handle', async () => {
		const user = userEvent.setup();
		const onReorder = vi.fn();
		render( <SortableFields onReorder={ onReorder } /> );

		const handle = screen.getByRole( 'button', { name: 'Reorder Title' } );
		await user.click( handle );
		await user.click(
			await screen.findByRole( 'menuitem', { name: 'Move down' } )
		);

		expect( onReorder ).toHaveBeenCalledWith( {
			fromIndex: 0,
			toIndex: 1,
		} );
		expect( rowLabels() ).toEqual( [ 'Author', 'Title', 'Date' ] );
		expect( speak ).toHaveBeenCalledWith( 'Moved to position 2 of 3.' );
		expect(
			screen.queryByRole( 'menu', { hidden: false } )
		).not.toBeInTheDocument();
		expect( handle ).toHaveFocus();
	} );

	it( 'opens the menu from the keyboard, and moves the row to the bottom', async () => {
		const user = userEvent.setup();
		render( <SortableFields /> );

		await user.tab();
		expect(
			screen.getByRole( 'button', { name: 'Reorder Title' } )
		).toHaveFocus();
		await user.keyboard( '{Enter}' );
		await user.click(
			await screen.findByRole( 'menuitem', { name: 'Move to bottom' } )
		);

		expect( rowLabels() ).toEqual( [ 'Author', 'Date', 'Title' ] );
	} );

	it( 'disables the moves that would not move the row', async () => {
		const user = userEvent.setup();
		render( <SortableFields /> );

		await user.click(
			screen.getByRole( 'button', { name: 'Reorder Title' } )
		);
		const menu = await screen.findByRole( 'menu' );

		for ( const name of [ 'Move up', 'Move to top' ] ) {
			expect(
				within( menu ).getByRole( 'menuitem', { name } )
			).toHaveAttribute( 'aria-disabled', 'true' );
		}
		for ( const name of [ 'Move down', 'Move to bottom' ] ) {
			expect(
				within( menu ).getByRole( 'menuitem', { name } )
			).not.toHaveAttribute( 'aria-disabled', 'true' );
		}
	} );

	it( 'calls the mouse handlers passed to the handle', async () => {
		const user = userEvent.setup();
		const onMouseDown = vi.fn();
		render(
			<Item.Group aria-label="Fields" onReorder={ () => {} }>
				<Item.ContentRow>
					<Item.ReorderHandle
						label="Reorder Title"
						onMouseDown={ onMouseDown }
					/>
					<Item.Label>Title</Item.Label>
				</Item.ContentRow>
			</Item.Group>
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Reorder Title' } )
		);

		expect( onMouseDown ).toHaveBeenCalledTimes( 1 );
		expect( await screen.findByRole( 'menu' ) ).toBeInTheDocument();
	} );

	it( 'requires a sortable group', () => {
		// React logs the error that the test expects.
		vi.spyOn( console, 'error' ).mockImplementation( () => {} );

		expect( () =>
			render(
				<Item.Group aria-label="Fields">
					<Item.ContentRow>
						<Item.ReorderHandle label="Reorder Title" />
						<Item.Label>Title</Item.Label>
					</Item.ContentRow>
				</Item.Group>
			)
		).toThrow( /must be rendered in a row of an <Item.Group> with/ );
	} );
} );
