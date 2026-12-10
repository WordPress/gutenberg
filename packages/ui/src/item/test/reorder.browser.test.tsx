import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { cdp, page } from 'vitest/browser';
import { useEffect, useState } from '@wordpress/element';
import type { ReactNode } from 'react';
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
	type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
	x: number,
	y: number
) {
	const session = cdp() as unknown as {
		send: ( method: string, params: object ) => Promise< unknown >;
	};
	await session.send( 'Input.dispatchTouchEvent', {
		type,
		touchPoints:
			type === 'touchEnd' || type === 'touchCancel' ? [] : [ { x, y } ],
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
		windowsVirtualKeyCode: { Escape: 27, Enter: 13 }[ name ] ?? 0,
		text: name === 'Enter' && type === 'keyDown' ? '\r' : undefined,
	} );
}

function SortableFields( {
	variant,
	initialFields = [ 'Title', 'Author', 'Date' ],
	height,
	groupHeight,
	after,
	disabled,
	fieldsetDisabled,
	onPrependReady,
}: {
	variant?: 'joined' | 'detached';
	initialFields?: string[];
	/** Puts the list in a scroll container of this height. */
	height?: number;
	/** Makes the list itself scroll, at this height. */
	groupHeight?: number;
	/** Content after the list, in the same container. */
	after?: ReactNode;
	/** Disables the handles. */
	disabled?: boolean;
	/** Puts the list in a `<fieldset>`, disabled when `true`. */
	fieldsetDisabled?: boolean;
	/** Receives a function that adds a row at the top, as new data would. */
	onPrependReady?: ( prepend: ( field: string ) => void ) => void;
} ) {
	const [ fields, setFields ] = useState( initialFields );

	useEffect( () => {
		onPrependReady?.( ( field ) =>
			setFields( ( current ) => [ field, ...current ] )
		);
	}, [ onPrependReady ] );

	const group = (
		<Item.Group
			aria-label="Fields"
			variant={ variant }
			style={
				groupHeight
					? { maxHeight: groupHeight, overflowY: 'auto' }
					: undefined
			}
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
					<Item.ReorderHandle
						label={ `Reorder ${ field }` }
						disabled={ disabled }
					/>
					<Item.Label>{ field }</Item.Label>
				</Item.LinkRow>
			) ) }
		</Item.Group>
	);

	return (
		<div
			data-testid="container"
			style={ {
				width: 400,
				height,
				overflowY: height ? 'auto' : undefined,
			} }
		>
			{ fieldsetDisabled === undefined ? (
				group
			) : (
				<fieldset disabled={ fieldsetDisabled }>{ group }</fieldset>
			) }
			{ after }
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

	it( 'slides on from where the rows are, when a move from the menu interrupts another', async () => {
		// Slow, steady slides, so that the second move comes mid-slide.
		const style = document.createElement( 'style' );
		style.textContent = `ul[aria-label="Fields"] {
			--_wp-ui-item-reorder-duration: 3000ms;
			--_wp-ui-item-reorder-easing: linear;
		}`;
		document.head.append( style );

		try {
			await render( <SortableFields /> );
			const items = screen.getAllByRole( 'listitem' );

			async function moveFromMenu( handleName: string, move: string ) {
				const handle = centerOf(
					screen.getByRole( 'button', { name: handleName } )
				);
				await mouse( 'mousePressed', handle.x, handle.y );
				await mouse( 'mouseReleased', handle.x, handle.y );
				const item = centerOf(
					await screen.findByRole( 'menuitem', { name: move } )
				);
				const before = items.map(
					( element ) => element.getBoundingClientRect().top
				);
				await mouse( 'mousePressed', item.x, item.y );
				await mouse( 'mouseReleased', item.x, item.y );
				await nextFrames();
				return before;
			}

			await moveFromMenu( 'Reorder Author', 'Move to top' );
			await new Promise( ( resolve ) => setTimeout( resolve, 500 ) );
			// Title, which is still sliding down, moves on down.
			const before = await moveFromMenu( 'Reorder Title', 'Move down' );

			expect( rowLabels() ).toEqual( [ 'Author', 'Date', 'Title' ] );
			items.forEach( ( element, index ) => {
				expect(
					Math.abs(
						element.getBoundingClientRect().top - before[ index ]
					)
				).toBeLessThan( 3 );
			} );
		} finally {
			style.remove();
		}
	} );

	it( 'slides the rows while the menu closes, without a ResizeObserver error', async () => {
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
			const menu = await screen.findByRole( 'menu' );
			const moveToTop = centerOf(
				within( menu ).getByRole( 'menuitem', { name: 'Move to top' } )
			);
			await mouse( 'mouseMoved', moveToTop.x, moveToTop.y );
			await mouse( 'mousePressed', moveToTop.x, moveToTop.y );
			await mouse( 'mouseReleased', moveToTop.x, moveToTop.y );

			await nextFrames();

			// The rows slide while the menu closes.
			expect( items[ 3 ].getAnimations() ).toHaveLength( 1 );
			await Promise.all(
				items[ 3 ].getAnimations().map( ( { finished } ) => finished )
			);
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
	it( 'drops the row where the pointer is, when the rows change during the drag', async () => {
		let prepend: ( field: string ) => void = () => {};
		await render(
			<SortableFields
				onPrependReady={ ( callback ) => ( prepend = callback ) }
			/>
		);
		const items = screen.getAllByRole( 'listitem' );

		const end = await pressAndMove(
			screen.getByRole( 'button', { name: 'Reorder Author' } ),
			centerOf( items[ 2 ] ).y - centerOf( items[ 1 ] ).y + 4
		);
		prepend( 'Tags' );
		await nextFrames();
		await mouse( 'mouseReleased', end.x, end.y );

		// The new row pushed the rows down under the pointer, which is now
		// over Author's own place again.
		expect( rowLabels() ).toEqual( [ 'Tags', 'Title', 'Author', 'Date' ] );
	} );

	it( 'moves the row of the handle when the rows change while its menu is open', async () => {
		let prepend: ( field: string ) => void = () => {};
		await render(
			<SortableFields
				onPrependReady={ ( callback ) => ( prepend = callback ) }
			/>
		);
		const handle = centerOf(
			screen.getByRole( 'button', { name: 'Reorder Author' } )
		);
		await mouse( 'mousePressed', handle.x, handle.y );
		await mouse( 'mouseReleased', handle.x, handle.y );
		const moveToBottom = await screen.findByRole( 'menuitem', {
			name: 'Move to bottom',
		} );

		prepend( 'Tags' );
		await nextFrames();
		const target = centerOf( moveToBottom );
		await mouse( 'mousePressed', target.x, target.y );
		await mouse( 'mouseReleased', target.x, target.y );

		expect( rowLabels() ).toEqual( [ 'Tags', 'Title', 'Date', 'Author' ] );
	} );

	it( 'brings the handle into view after a move from the menu takes it out of view', async () => {
		const fields = Array.from(
			{ length: 15 },
			( _, index ) => `Field ${ index + 1 }`
		);
		await render(
			<SortableFields initialFields={ fields } height={ 200 } />
		);
		const container = screen.getByTestId( 'container' );
		const handle = screen.getByRole( 'button', {
			name: 'Reorder Field 1',
		} );
		const { x, y } = centerOf( handle );
		await mouse( 'mousePressed', x, y );
		await mouse( 'mouseReleased', x, y );
		const target = centerOf(
			await screen.findByRole( 'menuitem', { name: 'Move to bottom' } )
		);
		await mouse( 'mousePressed', target.x, target.y );
		await mouse( 'mouseReleased', target.x, target.y );

		await expect.poll( () => rowLabels().at( -1 ) ).toBe( 'Field 1' );
		await expect.poll( () => handle.matches( ':focus' ) ).toBe( true );
		// Once the row has landed, its handle is inside the visible part of
		// the container.
		const moved = screen.getAllByRole( 'listitem' ).at( -1 )!;
		await expect
			.poll( () => moved.hasAttribute( 'data-lifted' ) )
			.toBe( false );
		await expect
			.poll( () => {
				const box = container.getBoundingClientRect();
				const { top, bottom } = handle.getBoundingClientRect();
				return top >= box.top && bottom <= box.bottom;
			} )
			.toBe( true );
	} );

	it( 'scrolls a group that scrolls itself, and keeps the row under the pointer', async () => {
		const fields = Array.from(
			{ length: 10 },
			( _, index ) => `Field ${ index + 1 }`
		);
		await render(
			<SortableFields initialFields={ fields } groupHeight={ 200 } />
		);
		const list = screen.getByRole( 'list', { name: 'Fields' } );
		const handle = screen.getByRole( 'button', {
			name: 'Reorder Field 1',
		} );
		const start = centerOf( handle );
		const bottom = list.getBoundingClientRect().bottom - 4;

		await pressAndMove( handle, bottom - start.y );
		await expect.poll( () => list.scrollTop ).toBeGreaterThan( 0 );
		// The dragged row follows the pointer, not the scrolled content.
		const dragged = handle.getBoundingClientRect();
		expect(
			Math.abs( dragged.top + dragged.height / 2 - bottom )
		).toBeLessThan( 20 );
		await expect
			.poll( () => Math.ceil( list.scrollTop + list.clientHeight ) )
			.toBeGreaterThanOrEqual( list.scrollHeight );
		await mouse( 'mouseReleased', start.x, bottom );

		expect( rowLabels().at( -1 ) ).toBe( 'Field 1' );
	} );

	it( 'tracks a second drag that starts while the dropped row still glides', async () => {
		await render( <SortableFields /> );
		const items = screen.getAllByRole( 'listitem' );
		const step = centerOf( items[ 1 ] ).y - centerOf( items[ 0 ] ).y;
		const handle = screen.getByRole( 'button', { name: 'Reorder Title' } );

		const end = await pressAndMove( handle, step * 0.75 );
		await mouse( 'mouseReleased', end.x, end.y );
		await nextFrames();
		expect( items[ 0 ].getAnimations() ).toHaveLength( 1 );

		// Pressed again at once, and moved by 40px.
		const start = centerOf( handle );
		const topAtPress = items[ 0 ].getBoundingClientRect().top;
		await mouse( 'mousePressed', start.x, start.y );
		for ( let i = 1; i <= 5; i++ ) {
			await mouse( 'mouseMoved', start.x, start.y + i * 8 );
		}
		await new Promise( ( resolve ) => setTimeout( resolve, 300 ) );

		expect(
			Math.abs( items[ 0 ].getBoundingClientRect().top - topAtPress - 40 )
		).toBeLessThan( 4 );
		// The first drop, which has landed by now, leaves the row lifted.
		expect( items[ 0 ] ).toHaveAttribute( 'data-lifted' );
		await mouse( 'mouseReleased', start.x, start.y + 40 );
	} );

	it( 'closes the menu when its handle is clicked again', async () => {
		await render( <SortableFields /> );
		const handle = screen.getByRole( 'button', { name: 'Reorder Title' } );
		const { x, y } = centerOf( handle );

		await mouse( 'mousePressed', x, y );
		await mouse( 'mouseReleased', x, y );
		await screen.findByRole( 'menu' );
		await mouse( 'mousePressed', x, y );
		await mouse( 'mouseReleased', x, y );

		await expect
			.poll( () => handle.getAttribute( 'aria-expanded' ) )
			.toBe( 'false' );
		await expect
			.poll( () => screen.queryByRole( 'menu' ) )
			.not.toBeInTheDocument();
	} );

	it( 'ignores a second pointer on a handle while a drag is in progress', async () => {
		await render( <SortableFields /> );
		const items = screen.getAllByRole( 'listitem' );
		const handle = screen.getByRole( 'button', { name: 'Reorder Title' } );

		const end = await pressAndMove(
			handle,
			centerOf( items[ 1 ] ).y - centerOf( items[ 0 ] ).y + 4
		);
		const tap = centerOf( handle );
		await touch( 'touchStart', tap.x, tap.y );
		await touch( 'touchEnd', tap.x, tap.y );
		await mouse( 'mouseReleased', end.x, end.y );

		expect( rowLabels() ).toEqual( [ 'Author', 'Title', 'Date' ] );
		expect(
			screen.getByRole( 'list', { name: 'Fields' } )
		).not.toHaveAttribute( 'data-sorting' );
		await expect
			.poll( () => items[ 0 ].hasAttribute( 'data-lifted' ) )
			.toBe( false );
	} );

	it( 'stops scrolling once the end of the list is in view', async () => {
		const fields = Array.from(
			{ length: 10 },
			( _, index ) => `Field ${ index + 1 }`
		);
		await render(
			<SortableFields
				initialFields={ fields }
				height={ 200 }
				after={ <div style={ { height: 800 } } /> }
			/>
		);
		const container = screen.getByTestId( 'container' );
		const list = screen.getByRole( 'list', { name: 'Fields' } );
		const handle = screen.getByRole( 'button', {
			name: 'Reorder Field 1',
		} );
		const start = centerOf( handle );
		const bottom = container.getBoundingClientRect().bottom - 4;

		await pressAndMove( handle, bottom - start.y );
		await new Promise( ( resolve ) => setTimeout( resolve, 1500 ) );

		// The content after the list does not carry it out of view.
		expect( list.getBoundingClientRect().bottom ).toBeGreaterThanOrEqual(
			container.getBoundingClientRect().bottom - 1
		);
		await mouse( 'mouseReleased', start.x, bottom );
		expect( rowLabels().at( -1 ) ).toBe( 'Field 1' );
	} );

	it( 'opens the menu from the keyboard after a touch drag is cancelled', async () => {
		await render( <SortableFields /> );
		const handle = screen.getByRole( 'button', { name: 'Reorder Title' } );
		const { x, y } = centerOf( handle );

		await touch( 'touchStart', x, y );
		for ( let i = 1; i <= 4; i++ ) {
			await touch( 'touchMove', x, y + i * 6 );
		}
		await touch( 'touchCancel', x, y + 24 );
		handle.focus();
		await key( 'keyDown', 'Enter' );
		await key( 'keyUp', 'Enter' );

		expect( await screen.findByRole( 'menu' ) ).toBeInTheDocument();
	} );

	it( 'drags while other animations run on the rows', async () => {
		await render( <SortableFields /> );
		const items = screen.getAllByRole( 'listitem' );
		// An animation of the page's own, which never ends.
		const pulse = items[ 1 ].animate(
			[ { opacity: 1 }, { opacity: 0.9 } ],
			{
				duration: 1000,
				iterations: Infinity,
			}
		);

		const end = await pressAndMove(
			screen.getByRole( 'button', { name: 'Reorder Title' } ),
			centerOf( items[ 1 ] ).y - centerOf( items[ 0 ] ).y + 4
		);
		await mouse( 'mouseReleased', end.x, end.y );

		expect( rowLabels() ).toEqual( [ 'Author', 'Title', 'Date' ] );
		expect( pulse.playState ).toBe( 'running' );
		pulse.cancel();
	} );

	it( 'drops by the rows as they are, when a row changes height during the drag', async () => {
		await render( <SortableFields /> );
		const items = screen.getAllByRole( 'listitem' );
		const height = items[ 0 ].getBoundingClientRect().height;
		const handle = screen.getByRole( 'button', { name: 'Reorder Title' } );
		const start = centerOf( handle );

		await pressAndMove( handle, 8 );
		// Author grows, as a row that shows more content would.
		items[ 1 ].style.height = '250px';
		// Past where Date's middle was, but not past Author's middle now.
		const y = start.y + height * 1.8;
		await mouse( 'mouseMoved', start.x, y );
		await mouse( 'mouseReleased', start.x, y );

		expect( rowLabels() ).toEqual( [ 'Title', 'Author', 'Date' ] );
	} );

	it( 'opens no menu when another pointer taps a handle during a drag', async () => {
		await render( <SortableFields /> );
		const items = screen.getAllByRole( 'listitem' );

		const end = await pressAndMove(
			screen.getByRole( 'button', { name: 'Reorder Title' } ),
			centerOf( items[ 1 ] ).y - centerOf( items[ 0 ] ).y + 4
		);
		const tap = centerOf(
			screen.getByRole( 'button', { name: 'Reorder Date' } )
		);
		await touch( 'touchStart', tap.x, tap.y );
		await touch( 'touchEnd', tap.x, tap.y );
		await mouse( 'mouseReleased', end.x, end.y );
		await nextFrames();

		expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument();
		expect( rowLabels() ).toEqual( [ 'Author', 'Title', 'Date' ] );
	} );

	it( 'opens no menu when another pointer lifts from a handle after the drop', async () => {
		await render( <SortableFields /> );
		const items = screen.getAllByRole( 'listitem' );

		const end = await pressAndMove(
			screen.getByRole( 'button', { name: 'Reorder Title' } ),
			centerOf( items[ 1 ] ).y - centerOf( items[ 0 ] ).y + 4
		);
		const tap = centerOf(
			screen.getByRole( 'button', { name: 'Reorder Date' } )
		);
		await touch( 'touchStart', tap.x, tap.y );
		await mouse( 'mouseReleased', end.x, end.y );
		await touch( 'touchEnd', tap.x, tap.y );
		await nextFrames();

		expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument();
		expect( rowLabels() ).toEqual( [ 'Author', 'Title', 'Date' ] );
	} );

	it( 'opens no menu when another pointer lifts from the dragged handle after the drop', async () => {
		await render( <SortableFields /> );
		const items = screen.getAllByRole( 'listitem' );
		const handle = screen.getByRole( 'button', { name: 'Reorder Date' } );

		const end = await pressAndMove(
			handle,
			centerOf( items[ 1 ] ).y - centerOf( items[ 2 ] ).y - 4
		);
		const tap = centerOf( handle );
		await touch( 'touchStart', tap.x, tap.y );
		await mouse( 'mouseReleased', end.x, end.y );
		await touch( 'touchEnd', tap.x, tap.y );
		await nextFrames();

		expect( rowLabels() ).toEqual( [ 'Title', 'Date', 'Author' ] );
		expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument();
	} );

	it( 'scrolls a body that scrolls on its own', async () => {
		const { documentElement, body } = document;
		documentElement.style.overflow = 'hidden';
		Object.assign( body.style, {
			height: '220px',
			margin: '0',
			overflow: 'auto',
		} );

		try {
			const fields = Array.from(
				{ length: 20 },
				( _, index ) => `Field ${ index + 1 }`
			);
			await render( <SortableFields initialFields={ fields } /> );
			const handle = screen.getByRole( 'button', {
				name: 'Reorder Field 1',
			} );
			const start = centerOf( handle );
			const bottom = body.getBoundingClientRect().bottom - 4;

			await pressAndMove( handle, bottom - start.y );
			await expect.poll( () => body.scrollTop ).toBeGreaterThan( 0 );
			await mouse( 'mouseReleased', start.x, bottom );
		} finally {
			documentElement.style.overflow = '';
			Object.assign( body.style, {
				height: '',
				margin: '',
				overflow: '',
			} );
		}
	} );

	it( 'scrolls a container that a scrolling panel clips', async () => {
		const fields = Array.from(
			{ length: 10 },
			( _, index ) => `Field ${ index + 1 }`
		);
		await render(
			<div
				data-testid="panel"
				style={ { height: 180, overflowY: 'auto' } }
			>
				<SortableFields initialFields={ fields } height={ 320 } />
			</div>
		);
		const panel = screen.getByTestId( 'panel' );
		const container = screen.getByTestId( 'container' );
		const handle = screen.getByRole( 'button', {
			name: 'Reorder Field 1',
		} );
		const start = centerOf( handle );
		// Near the visible bottom edge of the panel, which clips the
		// container: the container's own bottom edge is out of view.
		const bottom = panel.getBoundingClientRect().bottom - 6;

		await pressAndMove( handle, bottom - start.y );
		await expect.poll( () => container.scrollTop ).toBeGreaterThan( 0 );
		// Held there, the container scrolls to its end, and then the panel
		// scrolls the end of the list into view.
		await expect
			.poll( () => panel.scrollTop, { timeout: 3000 } )
			.toBeGreaterThan( 0 );
		await new Promise( ( resolve ) => setTimeout( resolve, 1000 ) );
		await mouse( 'mouseReleased', start.x, bottom );

		expect( rowLabels().at( -1 ) ).toBe( 'Field 1' );
	} );

	it( 'moves no row from a disabled handle, even when it becomes disabled during a drag', async () => {
		const { rerender } = await render( <SortableFields disabled /> );
		const items = screen.getAllByRole( 'listitem' );
		const handle = screen.getByRole( 'button', { name: 'Reorder Title' } );
		const step = centerOf( items[ 1 ] ).y - centerOf( items[ 0 ] ).y;

		let end = await pressAndMove( handle, step + 4 );
		await mouse( 'mouseReleased', end.x, end.y );
		expect( rowLabels() ).toEqual( [ 'Title', 'Author', 'Date' ] );

		await rerender( <SortableFields /> );
		end = await pressAndMove( handle, step + 4 );
		await rerender( <SortableFields disabled /> );
		await mouse( 'mouseReleased', end.x, end.y );

		expect( rowLabels() ).toEqual( [ 'Title', 'Author', 'Date' ] );
		expect(
			screen.getByRole( 'list', { name: 'Fields' } )
		).not.toHaveAttribute( 'data-sorting' );
	} );

	it( 'closes the menu when its handle becomes disabled', async () => {
		const { rerender } = await render( <SortableFields /> );
		const { x, y } = centerOf(
			screen.getByRole( 'button', { name: 'Reorder Title' } )
		);
		await mouse( 'mousePressed', x, y );
		await mouse( 'mouseReleased', x, y );
		await screen.findByRole( 'menu' );

		await rerender( <SortableFields disabled /> );

		await expect
			.poll( () => screen.queryByRole( 'menu' ) )
			.not.toBeInTheDocument();
	} );

	it( 'moves no row by dragging a handle in a disabled fieldset', async () => {
		await render( <SortableFields fieldsetDisabled /> );
		const items = screen.getAllByRole( 'listitem' );
		const handle = screen.getByRole( 'button', { name: 'Reorder Title' } );
		const step = centerOf( items[ 1 ] ).y - centerOf( items[ 0 ] ).y;

		const end = await pressAndMove( handle, step + 4 );
		// No drag starts.
		expect(
			screen.getByRole( 'list', { name: 'Fields' } )
		).not.toHaveAttribute( 'data-sorting' );
		await mouse( 'mouseReleased', end.x, end.y );

		expect( rowLabels() ).toEqual( [ 'Title', 'Author', 'Date' ] );
	} );

	it( 'moves no row from an open menu once its fieldset is disabled', async () => {
		const { rerender } = await render(
			<SortableFields fieldsetDisabled={ false } />
		);
		const handle = centerOf(
			screen.getByRole( 'button', { name: 'Reorder Title' } )
		);
		await mouse( 'mousePressed', handle.x, handle.y );
		await mouse( 'mouseReleased', handle.x, handle.y );
		const moveToBottom = centerOf(
			await screen.findByRole( 'menuitem', { name: 'Move to bottom' } )
		);

		// As a form does while it saves.
		await rerender( <SortableFields fieldsetDisabled /> );
		await mouse( 'mousePressed', moveToBottom.x, moveToBottom.y );
		await mouse( 'mouseReleased', moveToBottom.x, moveToBottom.y );

		expect( rowLabels() ).toEqual( [ 'Title', 'Author', 'Date' ] );
	} );

	it( 'scrolls a panel that starts to overflow during the drag', async () => {
		let prepend: ( field: string ) => void = () => {};
		await render(
			<SortableFields
				height={ 250 }
				onPrependReady={ ( callback ) => ( prepend = callback ) }
			/>
		);
		const container = screen.getByTestId( 'container' );
		const handle = screen.getByRole( 'button', { name: 'Reorder Title' } );
		const start = centerOf( handle );
		const bottom = container.getBoundingClientRect().bottom - 3;

		await pressAndMove( handle, 8 );
		for ( let i = 1; i <= 8; i++ ) {
			prepend( `New ${ i }` );
		}
		await nextFrames();
		await mouse( 'mouseMoved', start.x, bottom );

		await expect.poll( () => container.scrollTop ).toBeGreaterThan( 0 );
		await mouse( 'mouseReleased', start.x, bottom );
	} );

	it( 'leaves the row untinted while its handle is hovered', async () => {
		await render( <SortableFields /> );
		const handle = screen.getByRole( 'button', { name: 'Reorder Title' } );
		// eslint-disable-next-line testing-library/no-node-access
		const row = handle.parentElement!;
		const untinted = getComputedStyle( row ).backgroundColor;
		const { x, y } = centerOf( handle );

		await mouse( 'mouseMoved', x, y );
		await new Promise( ( resolve ) => setTimeout( resolve, 300 ) );

		expect( getComputedStyle( row ).backgroundColor ).toBe( untinted );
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
