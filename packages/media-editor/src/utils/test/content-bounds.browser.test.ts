import { describe, expect, it } from 'vitest';
import { getContentBounds, loadPixels } from '../content-bounds';

/**
 * A PNG of a transparent canvas with one opaque rectangle on it.
 *
 * @param width       The canvas width.
 * @param height      The canvas height.
 * @param rect        The rectangle to draw.
 * @param rect.x
 * @param rect.y
 * @param rect.width
 * @param rect.height
 */
function makePng(
	width: number,
	height: number,
	rect: { x: number; y: number; width: number; height: number }
) {
	const canvas = document.createElement( 'canvas' );
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext( '2d' )!;
	context.fillStyle = '#c00';
	context.fillRect( rect.x, rect.y, rect.width, rect.height );
	return canvas.toDataURL( 'image/png' );
}

describe( 'loadPixels', () => {
	it( 'reads the decoded image, so the bounds land on exact pixels', async () => {
		const rect = { x: 3, y: 2, width: 5, height: 4 };

		const pixels = await loadPixels( makePng( 20, 10, rect ) );

		expect( pixels?.width ).toBe( 20 );
		expect( pixels?.height ).toBe( 10 );
		expect( getContentBounds( pixels! ) ).toEqual( rect );
	} );

	it( 'rejects an image that cannot be decoded', async () => {
		await expect(
			loadPixels( 'data:image/png;base64,bm90IGFuIGltYWdl' )
		).rejects.toThrow();
	} );
} );
