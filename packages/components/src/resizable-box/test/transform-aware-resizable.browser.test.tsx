import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { useState } from '@wordpress/element';
import ResizableBox from '..';
import { measureGain } from '../utils';
import '../style.scss';

vi.mock( import( '../utils' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return { ...actual, measureGain: vi.fn( actual.measureGain ) };
} );

function nextFrame() {
	return new Promise( ( resolve ) => requestAnimationFrame( resolve ) );
}

function getBottomHandle( container: HTMLElement ) {
	return container.querySelector(
		'.components-resizable-box__side-handle.components-resizable-box__handle-bottom'
	) as HTMLElement;
}

async function dragBottomHandle(
	container: HTMLElement,
	deltaX: number,
	deltaY: number,
	{ release = 'after settling' } = {}
) {
	const handle = getBottomHandle( container );
	const rect = handle.getBoundingClientRect();
	const start = {
		clientX: rect.x + rect.width / 2,
		clientY: rect.y + rect.height / 2,
	};
	const end = {
		clientX: start.clientX + deltaX,
		clientY: start.clientY + deltaY,
	};
	handle.dispatchEvent(
		new MouseEvent( 'mousedown', { ...start, bubbles: true } )
	);
	// `re-resizable` ignores moves until the resize start has rendered.
	await nextFrame();
	window.dispatchEvent( new MouseEvent( 'mousemove', end ) );
	// Let the transformed drag settle so the handle catches up.
	if ( release === 'after settling' ) {
		for ( let frame = 0; frame < 30; frame++ ) {
			await nextFrame();
		}
	}
	window.dispatchEvent( new MouseEvent( 'mouseup', end ) );
	return end;
}

async function renderBox( style?: React.CSSProperties ) {
	const onResizeStop = vi.fn();
	const { container } = await render(
		<div style={ { padding: 200, ...style } }>
			<ResizableBox
				defaultSize={ { width: 200, height: 200 } }
				onResizeStop={ onResizeStop }
			/>
		</div>
	);
	return { container, onResizeStop };
}

// Like Image: the wrapper is sized from the delta in `onResize`, which
// renders outside `re-resizable`'s own `flushSync`.
function ImageLike( {
	onResizeStop,
}: {
	onResizeStop: ( delta: { height: number } ) => void;
} ) {
	const [ height, setHeight ] = useState( 200 );
	const [ delta, setDelta ] = useState( 0 );
	return (
		<div style={ { padding: 200, rotate: '90deg' } }>
			<div style={ { position: 'relative', height: height + delta } }>
				<ResizableBox
					size={ { width: 200, height } }
					style={ { position: 'absolute', top: 0, left: 0 } }
					onResize={ ( _event, _direction, _element, change ) =>
						setDelta( change.height )
					}
					onResizeStop={ ( _event, _direction, _element, change ) => {
						setHeight( height + change.height );
						setDelta( 0 );
						onResizeStop( change );
					} }
				/>
			</div>
		</div>
	);
}

describe( 'TransformAwareResizable', () => {
	it( 'resizes by the pointer movement when untransformed', async () => {
		const { container, onResizeStop } = await renderBox();
		await dragBottomHandle( container, 0, 100 );
		expect( onResizeStop ).toHaveBeenCalledTimes( 1 );
		expect( onResizeStop.mock.calls[ 0 ][ 3 ].height ).toBe( 100 );
	} );

	it( 'reports no change when a handle is clicked after a drag', async () => {
		const { container, onResizeStop } = await renderBox();
		await dragBottomHandle( container, 0, 100 );
		await nextFrame();
		const handle = getBottomHandle( container );
		handle.dispatchEvent(
			new MouseEvent( 'mousedown', { bubbles: true } )
		);
		await nextFrame();
		window.dispatchEvent( new MouseEvent( 'mouseup' ) );
		expect( onResizeStop ).toHaveBeenCalledTimes( 2 );
		expect( onResizeStop.mock.calls[ 0 ][ 3 ].height ).toBe( 100 );
		expect( onResizeStop.mock.calls[ 1 ][ 3 ] ).toEqual( {
			width: 0,
			height: 0,
		} );
	} );

	it( 'keeps the handle under the pointer inside a rotated parent', async () => {
		const { container, onResizeStop } = await renderBox( {
			rotate: '90deg',
		} );
		const end = await dragBottomHandle( container, -100, 0 );
		const handle = getBottomHandle( container ).getBoundingClientRect();
		expect( onResizeStop ).toHaveBeenCalledTimes( 1 );
		expect(
			Math.abs( handle.x + handle.width / 2 - end.clientX )
		).toBeLessThanOrEqual( 2 );
	} );

	it.each( [
		[ 'scaled below a third', { scale: '0.3' }, 0 ],
		[ 'scaled to a fifth', { scale: '0.2' }, 0 ],
		[ 'scaled and rotated', { scale: '0.25', rotate: '20deg' }, 20 ],
	] )(
		'keeps the handle under the pointer inside a growing parent %s',
		async ( _, style, degrees ) => {
			const { container } = await render(
				<div style={ { padding: 200 } }>
					<div style={ style }>
						<ResizableBox
							defaultSize={ { width: 200, height: 200 } }
						/>
					</div>
				</div>
			);
			const angle = ( degrees * Math.PI ) / 180;
			const end = await dragBottomHandle(
				container,
				-30 * Math.sin( angle ),
				30 * Math.cos( angle )
			);
			const handle = getBottomHandle( container ).getBoundingClientRect();
			// Along the handle's axis: the growing parent also drifts it sideways.
			const overshoot =
				-( handle.x + handle.width / 2 - end.clientX ) *
					Math.sin( angle ) +
				( handle.y + handle.height / 2 - end.clientY ) *
					Math.cos( angle );
			expect( Math.abs( overshoot ) ).toBeLessThanOrEqual( 2 );
		}
	);

	it( 'keeps the handle under the pointer when only the other axis is scaled', async () => {
		const { container } = await render(
			<div style={ { padding: 200 } }>
				<div style={ { scale: '0.1 1' } }>
					<div className="content-above" />
					<ResizableBox defaultSize={ { width: 200, height: 200 } } />
				</div>
			</div>
		);
		const handle = getBottomHandle( container );
		const rect = handle.getBoundingClientRect();
		const start = {
			clientX: rect.x + rect.width / 2,
			clientY: rect.y + rect.height / 2,
		};
		handle.dispatchEvent(
			new MouseEvent( 'mousedown', { ...start, bubbles: true } )
		);
		await nextFrame();
		const move = ( deltaY: number ) =>
			window.dispatchEvent(
				new MouseEvent( 'mousemove', {
					clientX: start.clientX,
					clientY: start.clientY + deltaY,
				} )
			);
		move( 1 );
		// Render the 1px growth, then grow the content above before the
		// next measurement, so the handle moves 16px for 1px of growth.
		await new Promise( ( resolve ) => setTimeout( resolve ) );
		(
			container.querySelector( '.content-above' ) as HTMLElement
		 ).style.height = '15px';
		move( 22 );
		for ( let frame = 0; frame < 30; frame++ ) {
			await nextFrame();
		}
		const end = getBottomHandle( container ).getBoundingClientRect();
		window.dispatchEvent( new MouseEvent( 'mouseup' ) );
		expect(
			Math.abs( end.y + end.height / 2 - ( start.clientY + 22 ) )
		).toBeLessThanOrEqual( 2 );
	} );

	it( 'keeps following the pointer after one low gain inside a growing rotated parent', async () => {
		// Like a centred image that re-centres a render late.
		vi.mocked( measureGain ).mockReturnValueOnce( 0 );
		const { container } = await renderBox( { rotate: '90deg' } );
		const end = await dragBottomHandle( container, -60, 0 );
		const handle = getBottomHandle( container ).getBoundingClientRect();
		expect(
			Math.abs( handle.x + handle.width / 2 - end.clientX )
		).toBeLessThanOrEqual( 2 );
	} );

	it( 'maps the pointer into the box axes when the handle cannot follow', async () => {
		// Turned 180deg inside a growing parent, the handle stays put.
		const { container, onResizeStop } = await renderBox( {
			rotate: '180deg',
		} );
		const handle = getBottomHandle( container );
		const rect = handle.getBoundingClientRect();
		const start = {
			clientX: rect.x + rect.width / 2,
			clientY: rect.y + rect.height / 2,
		};
		handle.dispatchEvent(
			new MouseEvent( 'mousedown', { ...start, bubbles: true } )
		);
		await nextFrame();
		for ( let move = 1; move <= 4; move++ ) {
			window.dispatchEvent(
				new MouseEvent( 'mousemove', {
					clientX: start.clientX,
					clientY: start.clientY - 10 * move,
				} )
			);
			await nextFrame();
			await nextFrame();
		}
		for ( let frame = 0; frame < 30; frame++ ) {
			await nextFrame();
		}
		window.dispatchEvent( new MouseEvent( 'mouseup' ) );
		expect( onResizeStop ).toHaveBeenCalledTimes( 1 );
		expect( onResizeStop.mock.calls[ 0 ][ 3 ].height ).toBeCloseTo( 40, 0 );
	} );

	it( 'keeps the handle under the pointer when released straight after one move', async () => {
		const { container, onResizeStop } = await renderBox( {
			rotate: '90deg',
		} );
		const end = await dragBottomHandle( container, -60, 0, {
			release: 'at once',
		} );
		for ( let frame = 0; frame < 30; frame++ ) {
			await nextFrame();
		}
		const handle = getBottomHandle( container ).getBoundingClientRect();
		expect( onResizeStop ).toHaveBeenCalledTimes( 1 );
		expect(
			Math.abs( handle.x + handle.width / 2 - end.clientX )
		).toBeLessThanOrEqual( 2 );
	} );

	it.each( [
		[ 'in the same task as the last move', true ],
		[ 'after the consumer renders the last move', false ],
	] )(
		'keeps the handle under the pointer of a consumer sized in onResize when released %s',
		async ( _, isSameTask ) => {
			const onResizeStop = vi.fn();
			const { container } = await render(
				<ImageLike onResizeStop={ onResizeStop } />
			);
			const handle = getBottomHandle( container );
			const rect = handle.getBoundingClientRect();
			const start = {
				clientX: rect.x + rect.width / 2,
				clientY: rect.y + rect.height / 2,
			};
			const end = { clientX: start.clientX - 60, clientY: start.clientY };
			handle.dispatchEvent(
				new MouseEvent( 'mousedown', { ...start, bubbles: true } )
			);
			await nextFrame();
			window.dispatchEvent( new MouseEvent( 'mousemove', end ) );
			if ( ! isSameTask ) {
				await new Promise( ( resolve ) => setTimeout( resolve ) );
			}
			window.dispatchEvent( new MouseEvent( 'mouseup', end ) );
			await nextFrame();
			const after = getBottomHandle( container ).getBoundingClientRect();
			expect( onResizeStop ).toHaveBeenCalledTimes( 1 );
			expect( onResizeStop.mock.calls[ 0 ][ 0 ].height ).toBeCloseTo(
				120,
				0
			);
			expect(
				Math.abs( after.x + after.width / 2 - end.clientX )
			).toBeLessThanOrEqual( 2 );
		}
	);
} );
