import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { cdp, page } from 'vitest/browser';
import { useState } from '@wordpress/element';
import '@wordpress/theme/design-tokens.css';
import { Button } from '../../button';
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

async function touch(
	type: 'touchStart' | 'touchMove' | 'touchEnd',
	x: number,
	y: number
) {
	const session = cdp() as unknown as {
		send: ( method: string, params: object ) => Promise< unknown >;
	};
	await session.send( 'Input.dispatchTouchEvent', {
		type,
		touchPoints: type === 'touchEnd' ? [] : [ { x, y } ],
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

function SortableFields( {
	variant,
	initialFields = [ 'Title', 'Author', 'Date' ],
	height,
}: {
	variant?: 'joined' | 'detached';
	initialFields?: string[];
	/** Puts the list in a scroll container of this height. */
	height?: number;
} ) {
	const [ fields, setFields ] = useState( initialFields );

	return (
		<div
			data-testid="container"
			style={ {
				width: 400,
				height,
				overflowY: height ? 'auto' : undefined,
			} }
		>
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

/** Waits until the animations started in the next frame are running. */
function nextFrames() {
	return new Promise( ( resolve ) =>
		requestAnimationFrame( () => requestAnimationFrame( resolve ) )
	);
}

/**
 * Compact content rows with an action, as in the editor sidebar, where the
 * menu of a low row is limited by the height of a short viewport.
 */
function CompactFields() {
	const [ fields, setFields ] = useState( [
		'Title',
		'Author',
		'Date',
		'Status',
		'Tags',
	] );

	return (
		<div style={ { width: 320, padding: 24 } }>
			<Item.Group
				aria-label="Fields"
				density="compact"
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
					<Item.ContentRow key={ field }>
						<Item.ReorderHandle label={ `Reorder ${ field }` } />
						<Item.Label>{ field }</Item.Label>
						<Item.Actions>
							<Button size="small" variant="minimal">
								Hide
							</Button>
						</Item.Actions>
					</Item.ContentRow>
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
			expect( items[ 0 ] ).toHaveAttribute( 'data-lifted' );
			expect( items[ 1 ].style.transform ).toMatch( /translateY\(-/ );
			expect( rowLabels() ).toEqual( [ 'Title', 'Author', 'Date' ] );

			await mouse( 'mouseReleased', end.x, end.y );

			expect( rowLabels() ).toEqual( [ 'Author', 'Date', 'Title' ] );

			await expect
				.poll( () => items[ 0 ].hasAttribute( 'data-lifted' ) )
				.toBe( false );
			for ( const item of screen.getAllByRole( 'listitem' ) ) {
				expect( item ).toHaveStyle( { transform: 'none' } );
			}
			expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument();
			expect( window.location.hash ).not.toBe( '#Title' );
		}
	);

	it( 'glides the dropped row from the pointer into its place', async () => {
		await render( <SortableFields /> );
		const items = screen.getAllByRole( 'listitem' );
		const step = centerOf( items[ 1 ] ).y - centerOf( items[ 0 ] ).y;

		// Three quarters of a row: past the middle of the next row, but
		// short of its place.
		const end = await pressAndMove(
			screen.getByRole( 'button', { name: 'Reorder Title' } ),
			step * 0.75
		);
		await mouse( 'mouseReleased', end.x, end.y );
		await nextFrames();

		expect( rowLabels() ).toEqual( [ 'Author', 'Title', 'Date' ] );
		const [ animation ] = items[ 0 ].getAnimations();
		const [ first ] = ( animation.effect as KeyframeEffect ).getKeyframes();
		// It starts a quarter of a row above its place, where it was dropped,
		// give or take the line between the rows.
		const start = parseFloat( String( first.transform ).slice( 11 ) );
		expect( Math.abs( start + step / 4 ) ).toBeLessThan( 2 );
		// It floats until it lands.
		expect( items[ 0 ] ).toHaveAttribute( 'data-lifted' );
		await animation.finished;
		await expect
			.poll( () => items[ 0 ].hasAttribute( 'data-lifted' ) )
			.toBe( false );
	} );

	it( 'scrolls its container near the edge, and drops the row in the rows it reveals', async () => {
		const fields = Array.from(
			{ length: 10 },
			( _, index ) => `Field ${ index + 1 }`
		);
		await render(
			<SortableFields initialFields={ fields } height={ 200 } />
		);
		const container = screen.getByTestId( 'container' );
		const start = centerOf(
			screen.getByRole( 'button', { name: 'Reorder Field 1' } )
		);
		const bottom = container.getBoundingClientRect().bottom - 4;

		await pressAndMove(
			screen.getByRole( 'button', { name: 'Reorder Field 1' } ),
			bottom - start.y
		);
		// Held at the edge, the container scrolls to its end.
		await expect
			.poll( () =>
				Math.ceil( container.scrollTop + container.clientHeight )
			)
			.toBeGreaterThanOrEqual( container.scrollHeight );
		await mouse( 'mouseReleased', start.x, bottom );

		expect( rowLabels().at( -1 ) ).toBe( 'Field 1' );
	} );

	it( 'moves a row with touch', async () => {
		await render( <SortableFields /> );
		const items = screen.getAllByRole( 'listitem' );
		const start = centerOf(
			screen.getByRole( 'button', { name: 'Reorder Title' } )
		);
		const distance =
			centerOf( items[ 1 ] ).y - centerOf( items[ 0 ] ).y + 4;

		await touch( 'touchStart', start.x, start.y );
		for ( let step = 1; step <= 5; step++ ) {
			await touch(
				'touchMove',
				start.x,
				start.y + ( distance * step ) / 5
			);
		}
		await touch( 'touchEnd', start.x, start.y + distance );

		expect( rowLabels() ).toEqual( [ 'Author', 'Title', 'Date' ] );
		expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument();
	} );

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

	it( 'slides the rows into their new places after a move from the menu', async () => {
		await render( <SortableFields /> );
		const items = screen.getAllByRole( 'listitem' );
		const handle = screen.getByRole( 'button', { name: 'Reorder Title' } );
		const { x, y } = centerOf( handle );

		await mouse( 'mousePressed', x, y );
		await mouse( 'mouseReleased', x, y );
		const moveDown = await screen.findByRole( 'menuitem', {
			name: 'Move down',
		} );
		const target = centerOf( moveDown );
		await mouse( 'mousePressed', target.x, target.y );
		await mouse( 'mouseReleased', target.x, target.y );
		await nextFrames();

		expect( rowLabels() ).toEqual( [ 'Author', 'Title', 'Date' ] );
		// The two rows that swapped places slide; the third stays. The
		// moved row floats above the other until it lands.
		expect( items[ 0 ].getAnimations() ).toHaveLength( 1 );
		expect( items[ 1 ].getAnimations() ).toHaveLength( 1 );
		expect( items[ 2 ].getAnimations() ).toHaveLength( 0 );
		expect( items[ 0 ] ).toHaveAttribute( 'data-lifted' );
		await expect
			.poll( () => items[ 0 ].hasAttribute( 'data-lifted' ) )
			.toBe( false );
	} );

	it( 'slides the rows after the menu has closed, so that the menu does not follow its handle', async () => {
		// A short viewport, where the menu of a low row is limited in
		// height. A menu that followed its moving handle while it closed
		// resized in a loop, and the browser reported a ResizeObserver error.
		const { innerWidth, innerHeight } = window;
		await page.viewport( 400, 330 );

		try {
			await render( <CompactFields /> );
			const items = screen.getAllByRole( 'listitem' );
			const handle = centerOf(
				screen.getByRole( 'button', { name: 'Reorder Status' } )
			);
			// Over each target first, as a real pointer is.
			await mouse( 'mouseMoved', handle.x, handle.y );
			await mouse( 'mousePressed', handle.x, handle.y );
			await mouse( 'mouseReleased', handle.x, handle.y );
			const moveToTop = centerOf(
				await screen.findByRole( 'menuitem', { name: 'Move to top' } )
			);
			await mouse( 'mouseMoved', moveToTop.x, moveToTop.y );
			await mouse( 'mousePressed', moveToTop.x, moveToTop.y );
			await mouse( 'mouseReleased', moveToTop.x, moveToTop.y );
			const movedAt = performance.now();
			await nextFrames();

			// The rows hold their old places while the menu is in the page.
			const [ animation ] = items[ 3 ].getAnimations();
			const statesWithMenu: string[] = [];
			while ( screen.queryByRole( 'menu', { hidden: true } ) ) {
				statesWithMenu.push( animation.playState );
				await new Promise( ( resolve ) =>
					requestAnimationFrame( resolve )
				);
			}
			expect( statesWithMenu ).not.toContain( 'running' );

			// Then they slide, once the menu reports that it has closed,
			// well before the fallback of 500ms.
			await expect.poll( () => animation.playState ).not.toBe( 'paused' );
			expect( performance.now() - movedAt ).toBeLessThan( 450 );
			await animation.finished;
			expect(
				screen
					.getAllByRole( 'button', { name: /^Reorder / } )
					.map( ( button ) => button.getAttribute( 'aria-label' ) )
			).toEqual( [
				'Reorder Status',
				'Reorder Title',
				'Reorder Author',
				'Reorder Date',
				'Reorder Tags',
			] );
		} finally {
			await page.viewport( innerWidth, innerHeight );
		}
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

		// The row glides back, and the release no longer drops it.
		await nextFrames();
		expect( items[ 0 ].getAnimations() ).toHaveLength( 1 );
		await mouse( 'mouseReleased', end.x, end.y );
		await expect
			.poll( () => items[ 0 ].hasAttribute( 'data-lifted' ) )
			.toBe( false );
		expect( items[ 0 ] ).toHaveStyle( { transform: 'none' } );

		expect( rowLabels() ).toEqual( [ 'Title', 'Author', 'Date' ] );
		expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument();
	} );
} );
