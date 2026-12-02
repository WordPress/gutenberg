import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { screen, waitFor, within } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { dispatch } from '@wordpress/data';
import Iframe from '../';
import { store as blockEditorStore } from '../../../store';

/**
 * Clicks inside the canvas, from the canvas realm.
 *
 * A click driven through the Playwright provider would be positioned against
 * the parent viewport, which does not address the iframe's own.
 *
 * @param element Element inside the iframe document to click.
 * @param clientX Horizontal position within the iframe's viewport.
 * @param clientY Vertical position within the iframe's viewport.
 */
function clickInCanvas( element: Element, clientX = 0, clientY = 0 ) {
	const canvasWindow = element.ownerDocument.defaultView!;
	element.dispatchEvent(
		new canvasWindow.PointerEvent( 'click', {
			bubbles: true,
			composed: true,
			clientX,
			clientY,
		} )
	);
}

/**
 * Renders a canvas holding a button, and waits for the iframe to load it.
 *
 * @param wrap Wraps the canvas in the tree the bubbled event should reach.
 */
async function renderCanvas(
	wrap: ( canvas: ReactNode ) => ReactElement = ( canvas ) => <>{ canvas }</>
) {
	await render(
		wrap(
			<Iframe>
				<button type="button">Canvas button</button>
			</Iframe>
		)
	);
	const frame: HTMLIFrameElement = screen.getByTitle( 'Editor canvas' );
	const button = await waitFor( () =>
		within( frame.contentDocument!.documentElement ).getByRole( 'button', {
			name: 'Canvas button',
		} )
	);

	return { frame, button };
}

describe( 'Iframe', () => {
	beforeEach( () => {
		dispatch( blockEditorStore ).updateSettings( {
			__internalIsInitialized: true,
			__unstableResolvedAssets: { styles: '', scripts: '' },
		} );
	} );

	it( 'redispatches a canvas click on the iframe element', async () => {
		const { frame, button } = await renderCanvas();
		const onClick = vi.fn();
		frame.addEventListener( 'click', onClick );

		clickInCanvas( button, 10, 20 );

		expect( onClick ).toHaveBeenCalledTimes( 1 );
		// The copy carries the canvas position, so a listener outside the
		// canvas reads the coordinates against its own viewport.
		const { left, top } = frame.getBoundingClientRect();
		const [ event ] = onClick.mock.calls[ 0 ] as [ MouseEvent ];
		expect( event.clientX ).toBe( 10 + left );
		expect( event.clientY ).toBe( 20 + top );
	} );

	it( 'composes the path of a canvas click with the path outside it', async () => {
		const { frame, button } = await renderCanvas();
		// The path is only composed while the event is being dispatched,
		// which is when outside-press logic reads it.
		let path: EventTarget[] = [];
		let target: EventTarget | null = null;
		frame.addEventListener( 'click', ( event ) => {
			path = event.composedPath();
			target = event.target;
		} );

		clickInCanvas( button );

		// The copy is retargeted to the frame, as a shadow root retargets to
		// its host, and the path reaches past it. Base UI and Floating UI
		// resolve an outside press through the path, so their dismissal holds
		// a popup open on a press on its own trigger in the canvas, and
		// closes it on a press anywhere else there.
		expect( target ).toBe( frame );
		// The frame leads, so a consumer reading the head of the path gets an
		// element of this document, which it can compare and listen to.
		expect( path[ 0 ] ).toBe( frame );
		expect( path ).toContain( document );
		// The canvas elements follow, so a search of the whole path still
		// finds what the press crossed inside the canvas.
		expect( path ).toContain( button );
		expect( path ).toContain( button.ownerDocument );
		expect( path.indexOf( frame ) ).toBeLessThan( path.indexOf( button ) );
	} );

	it( 'lets a deferred outside-press check resolve within the press', async () => {
		const { frame, button } = await renderCanvas();
		const dismiss = vi.fn();
		const deferredTo: EventTarget[] = [];

		// How Base UI and Floating UI dismiss: a capture listener on the
		// parent document reads the press, then waits for it to reach what it
		// targeted, so that a handler in between can stop it. The frame leads
		// the path, and the copy travels to it, so the wait resolves.
		document.addEventListener(
			'pointerdown',
			( event ) => {
				const target = event.composedPath()[ 0 ] as Element;
				deferredTo.push( target );
				target.addEventListener(
					'pointerdown',
					() => dismiss( event.composedPath() ),
					{ once: true }
				);
			},
			{ capture: true, once: true }
		);

		const canvasWindow = button.ownerDocument.defaultView!;
		button.dispatchEvent(
			new canvasWindow.PointerEvent( 'pointerdown', {
				bubbles: true,
				composed: true,
			} )
		);

		// The wait is placed on the frame, the one element of the path the
		// copy reaches. A canvas element would never see the copy.
		expect( deferredTo ).toEqual( [ frame ] );
		expect( dismiss ).toHaveBeenCalledTimes( 1 );
		// The check runs once the copy is done, and still reads what the
		// press crossed inside the canvas, so a press on a popup's own
		// trigger there is not taken for an outside press.
		expect( dismiss.mock.calls[ 0 ][ 0 ] ).toContain( button );
	} );

	it( 'calls a React click handler outside the canvas once', async () => {
		const onClick = vi.fn();
		const { frame, button } = await renderCanvas( ( canvas ) => (
			// eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- A plain parent listener is the behavior under test.
			<div onClick={ onClick }>{ canvas }</div>
		) );

		clickInCanvas( button );

		// The click arrives twice: as the React portal bubble, and as the copy
		// redispatched on the iframe. Only the copy reaches the handler.
		expect( onClick ).toHaveBeenCalledTimes( 1 );
		expect( onClick.mock.calls[ 0 ][ 0 ].target ).toBe( frame );
	} );
} );
