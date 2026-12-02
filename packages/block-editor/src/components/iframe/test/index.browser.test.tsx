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
 * @param element Element inside the iframe document to dispatch on.
 * @param type    Event type to dispatch (`pointerdown` or `click`).
 * @param clientX Horizontal position within the iframe's viewport.
 * @param clientY Vertical position within the iframe's viewport.
 */
function dispatchInCanvas(
	element: Element,
	type: 'pointerdown' | 'click',
	clientX = 0,
	clientY = 0
) {
	const canvasWindow = element.ownerDocument.defaultView!;
	element.dispatchEvent(
		new canvasWindow.PointerEvent( type, {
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

	it( 'redispatches a canvas pointerdown on the iframe element', async () => {
		const { frame, button } = await renderCanvas();
		const onPointerDown = vi.fn();
		frame.addEventListener( 'pointerdown', onPointerDown );

		dispatchInCanvas( button, 'pointerdown', 10, 20 );

		expect( onPointerDown ).toHaveBeenCalledTimes( 1 );
		// The copy carries the canvas position, so a listener outside the
		// canvas reads the coordinates against its own viewport.
		const { left, top } = frame.getBoundingClientRect();
		const [ event ] = onPointerDown.mock.calls[ 0 ] as [ MouseEvent ];
		expect( event.clientX ).toBe( 10 + left );
		expect( event.clientY ).toBe( 20 + top );
	} );

	it( 'calls a React pointerdown handler outside the canvas once', async () => {
		const onPointerDown = vi.fn();
		const { frame, button } = await renderCanvas( ( canvas ) => (
			<div onPointerDown={ onPointerDown }>{ canvas }</div>
		) );

		dispatchInCanvas( button, 'pointerdown' );

		// The pointerdown arrives twice: as the React portal bubble, and as the
		// copy redispatched on the iframe. Only the copy reaches the handler.
		expect( onPointerDown ).toHaveBeenCalledTimes( 1 );
		expect( onPointerDown.mock.calls[ 0 ][ 0 ].target ).toBe( frame );
	} );

	it( 'does not redispatch a canvas click onto the iframe element', async () => {
		const onNativeClick = vi.fn();
		const onReactClick = vi.fn();
		const { frame, button } = await renderCanvas( ( canvas ) => (
			// eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- A plain parent listener is the behavior under test.
			<div onClick={ onReactClick }>{ canvas }</div>
		) );
		frame.addEventListener( 'click', onNativeClick );

		dispatchInCanvas( button, 'click' );

		expect( onNativeClick ).not.toHaveBeenCalled();
		expect( onReactClick ).toHaveBeenCalledTimes( 1 );
	} );
} );
