import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { cdp } from 'vitest/browser';
import { useState } from '@wordpress/element';
import '@wordpress/theme/design-tokens.css';
import * as Item from '../index';

/**
 * Sends a real mouse event through Chromium, so that pointer capture and
 * the click after a press behave as they do for users. The `CDPSession`
 * type of Vitest gains its methods from the Playwright provider, which
 * only the test runner depends on.
 */
async function mouse(
	type: 'mousePressed' | 'mouseMoved' | 'mouseReleased',
	x: number,
	y: number
) {
	const session = cdp() as unknown as {
		send: ( method: string, params: object ) => Promise< unknown >;
	};
	await session.send( 'Input.dispatchMouseEvent', {
		type,
		x,
		y,
		button: 'left',
		buttons: type === 'mouseReleased' ? 0 : 1,
		clickCount: type === 'mouseMoved' ? 0 : 1,
	} );
}

async function key( type: 'keyDown' | 'keyUp', name: string ) {
	const session = cdp() as unknown as {
		send: ( method: string, params: object ) => Promise< unknown >;
	};
	await session.send( 'Input.dispatchKeyEvent', {
		type,
		key: name,
		code: name,
		windowsVirtualKeyCode: name === 'Escape' ? 27 : 0,
	} );
}

function SortableFields( { variant }: { variant?: 'joined' | 'detached' } ) {
	const [ fields, setFields ] = useState( [ 'Title', 'Author', 'Date' ] );

	return (
		<div style={ { width: 400 } }>
			<Item.Group
				aria-label="Fields"
				variant={ variant }
				onReorder={ ( { fromIndex, toIndex } ) =>
					setFields( ( current ) => {
						const next = [ ...current ];
						const [ moved ] = next.splice( fromIndex, 1 );
						next.splice( toIndex, 0, moved );
						return next;
					} )
				}
			>
				{ fields.map( ( field ) => (
					<Item.LinkRow href={ `#${ field }` } key={ field }>
						<Item.ReorderHandle label={ `Reorder ${ field }` } />
						<Item.Label>{ field }</Item.Label>
					</Item.LinkRow>
				) ) }
			</Item.Group>
		</div>
	);
}

function rowLabels() {
	return within( screen.getByRole( 'list', { name: 'Fields' } ) )
		.getAllByRole( 'listitem' )
		.map( ( item ) => item.textContent );
}

function centerOf( element: Element ) {
	const { left, top, width, height } = element.getBoundingClientRect();
	return { x: left + width / 2, y: top + height / 2 };
}

/** Presses the handle, and moves the pointer down by `distance` in steps. */
async function pressAndMove( handle: Element, distance: number ) {
	const start = centerOf( handle );
	await mouse( 'mousePressed', start.x, start.y );
	for ( let step = 1; step <= 5; step++ ) {
		await mouse( 'mouseMoved', start.x, start.y + ( distance * step ) / 5 );
	}
	return { x: start.x, y: start.y + distance };
}

describe( 'Item.ReorderHandle drag', () => {
	it.each( [ 'joined', 'detached' ] as const )(
		'moves a %s row to where it is dropped, without opening the menu or following the link',
		async ( variant ) => {
			await render( <SortableFields variant={ variant } /> );
			const items = screen.getAllByRole( 'listitem' );
			// Beyond the end of the list, where the drag stops. Rows of the
			// same height must still reach the last position.
			const distance =
				centerOf( items[ 2 ] ).y - centerOf( items[ 0 ] ).y + 100;

			const end = await pressAndMove(
				screen.getByRole( 'button', { name: 'Reorder Title' } ),
				distance
			);

			// While dragging, the rows in between make room, and nothing
			// moves in the DOM yet.
			expect( items[ 0 ] ).toHaveAttribute( 'data-dragging' );
			expect( items[ 1 ].style.transform ).toMatch( /translateY\(-/ );
			expect( rowLabels() ).toEqual( [ 'Title', 'Author', 'Date' ] );

			await mouse( 'mouseReleased', end.x, end.y );

			expect( rowLabels() ).toEqual( [ 'Author', 'Date', 'Title' ] );
			for ( const item of screen.getAllByRole( 'listitem' ) ) {
				expect( item ).toHaveStyle( { transform: 'none' } );
				expect( item ).not.toHaveAttribute( 'data-dragging' );
			}
			expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument();
			expect( window.location.hash ).not.toBe( '#Title' );
		}
	);

	it( 'opens the menu on a click that does not move', async () => {
		await render( <SortableFields /> );
		const handle = screen.getByRole( 'button', { name: 'Reorder Date' } );
		const { x, y } = centerOf( handle );

		await mouse( 'mousePressed', x, y );
		// Base UI opens menus on press. The handle waits for the click.
		expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument();
		await mouse( 'mouseReleased', x, y );

		expect(
			await screen.findByRole( 'menuitem', { name: 'Move up' } )
		).toBeInTheDocument();
		expect( rowLabels() ).toEqual( [ 'Title', 'Author', 'Date' ] );
	} );

	it( 'puts the row back when Escape is pressed during the drag', async () => {
		await render( <SortableFields /> );
		const items = screen.getAllByRole( 'listitem' );

		const end = await pressAndMove(
			screen.getByRole( 'button', { name: 'Reorder Title' } ),
			centerOf( items[ 2 ] ).y - centerOf( items[ 0 ] ).y
		);
		await key( 'keyDown', 'Escape' );
		await key( 'keyUp', 'Escape' );

		expect( items[ 0 ] ).not.toHaveAttribute( 'data-dragging' );
		expect( items[ 0 ] ).toHaveStyle( { transform: 'none' } );

		await mouse( 'mouseReleased', end.x, end.y );

		expect( rowLabels() ).toEqual( [ 'Title', 'Author', 'Date' ] );
		expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument();
	} );
} );
