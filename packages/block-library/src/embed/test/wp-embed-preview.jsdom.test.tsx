import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import WpEmbedPreview from '../wp-embed-preview';

const html =
	'<iframe title="Post" data-secret="abc" src="https://example.com/embed/"></iframe>';

function getIframe() {
	return screen.getByTitle< HTMLIFrameElement >( 'Post' );
}

function postMessage(
	data: unknown,
	source: MessageEventSource | null = getIframe().contentWindow
) {
	window.dispatchEvent( new MessageEvent( 'message', { data, source } ) );
}

describe( 'WpEmbedPreview', () => {
	// jsdom reports errors thrown by event listeners instead of rethrowing them.
	const onError = vi.fn( ( event: ErrorEvent ) => event.preventDefault() );

	beforeEach( () => {
		onError.mockClear();
		window.addEventListener( 'error', onError );
	} );

	afterEach( () => {
		window.removeEventListener( 'error', onError );
	} );

	test( 'resizes the iframe on a height message with its secret', () => {
		render( <WpEmbedPreview html={ html } /> );

		postMessage( { secret: 'abc', message: 'height', value: 300 } );

		expect( getIframe() ).toHaveAttribute( 'height', '300' );
	} );

	test.each( [
		[ 99999, '1000' ],
		[ 50, '200' ],
		[ 'tall', '200' ],
	] )( 'limits a height of %s to %s', ( value, expected ) => {
		render( <WpEmbedPreview html={ html } /> );

		postMessage( { secret: 'abc', message: 'height', value } );

		expect( getIframe() ).toHaveAttribute( 'height', expected );
	} );

	test( 'ignores a height message with another secret', () => {
		render( <WpEmbedPreview html={ html } /> );

		postMessage( { secret: 'xyz', message: 'height', value: 300 } );

		expect( getIframe() ).not.toHaveAttribute( 'height' );
	} );

	test( 'ignores a height message from another window', () => {
		render( <WpEmbedPreview html={ html } /> );

		postMessage( { secret: 'abc', message: 'height', value: 300 }, window );

		expect( getIframe() ).not.toHaveAttribute( 'height' );
	} );

	test( 'ignores another window when the iframe has no secret', () => {
		render(
			<WpEmbedPreview html={ html.replace( ' data-secret="abc"', '' ) } />
		);

		postMessage( { message: 'height', value: 300 }, window );

		expect( getIframe() ).not.toHaveAttribute( 'height' );
	} );

	test.each( [ null, undefined, 'a string' ] )(
		'ignores a message with %s data',
		( data ) => {
			render( <WpEmbedPreview html={ html } /> );

			postMessage( data );

			expect( onError ).not.toHaveBeenCalled();
		}
	);
} );
