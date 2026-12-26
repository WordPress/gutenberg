import { render } from 'vitest-browser-react';
import { describe, expect, it, vi } from 'vitest';
import { DashboardGrid } from '..';

const wait = ( ms: number ) =>
	new Promise( ( resolve ) => setTimeout( resolve, ms ) );

function pointer( type: string, target: EventTarget, x: number, y: number ) {
	target.dispatchEvent(
		new PointerEvent( type, {
			bubbles: true,
			cancelable: true,
			isPrimary: true,
			pointerId: 1,
			button: 0,
			buttons: type === 'pointerup' ? 0 : 1,
			clientX: x,
			clientY: y,
		} )
	);
}

describe( 'DashboardGrid resize in a scrolled container', () => {
	it( 'keeps the scroll position while a last-row tile shrinks', async () => {
		const onChangeLayout = vi.fn();
		const { container } = await render(
			<div style={ { height: 200, overflow: 'auto' } }>
				<DashboardGrid
					layout={ [
						{ key: 'a', width: 2, height: 1 },
						{ key: 'b', width: 1, height: 3 },
					] }
					columns={ 2 }
					rowHeight={ 100 }
					editMode
					onChangeLayout={ onChangeLayout }
				>
					<div key="a">A</div>
					<div key="b">B</div>
				</DashboardGrid>
			</div>
		);
		const scroller = container.firstElementChild as HTMLElement;
		scroller.scrollTop = scroller.scrollHeight;
		await wait( 50 );
		const startScrollTop = scroller.scrollTop;

		const handle = container.querySelectorAll(
			'[aria-roledescription="draggable"]'
		)[ 1 ];
		const { left, top, width, height } = handle.getBoundingClientRect();
		const x = left + width / 2;
		const y = top + height / 2;
		const doc = handle.ownerDocument;

		// A scroll correction mid-gesture reads as pointer travel and shrinks the tile further.
		const scrollTops: number[] = [];
		pointer( 'pointerdown', handle, x, y );
		for ( let step = 1; step <= 14; step++ ) {
			pointer( 'pointermove', doc, x, y - step * 5 );
			await wait( 30 );
			scrollTops.push( scroller.scrollTop );
		}
		pointer( 'pointerup', doc, x, y - 70 );
		await wait( 50 );

		expect( Math.min( ...scrollTops ) ).toBe( startScrollTop );
		expect(
			onChangeLayout.mock.lastCall?.[ 0 ].find(
				( item: { key: string } ) => item.key === 'b'
			)?.height
		).toBe( 2 );
	} );
} );
