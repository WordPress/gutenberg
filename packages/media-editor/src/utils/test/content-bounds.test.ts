import { describe, expect, it } from 'vitest';
import {
	getContentBounds,
	getContentBoundsInRegion,
	type PixelData,
} from '../content-bounds';

type Rgba = [ number, number, number, number ];

const TRANSPARENT: Rgba = [ 0, 0, 0, 0 ];
const WHITE: Rgba = [ 255, 255, 255, 255 ];
const RED: Rgba = [ 200, 0, 0, 255 ];

/**
 * An image filled with `background`, with `content` painted over a box.
 *
 * @param width      Image width.
 * @param height     Image height.
 * @param background Fill colour.
 * @param boxes      Boxes to paint, each with its colour.
 */
function makePixels(
	width: number,
	height: number,
	background: Rgba,
	boxes: Array< { x: number; y: number; w: number; h: number; c: Rgba } >
): PixelData {
	const data = new Uint8ClampedArray( width * height * 4 );
	for ( let y = 0; y < height; y++ ) {
		for ( let x = 0; x < width; x++ ) {
			const box = boxes.find(
				( b ) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h
			);
			data.set( box ? box.c : background, ( y * width + x ) * 4 );
		}
	}
	return { data, width, height };
}

describe( 'getContentBounds', () => {
	it( 'finds content on a transparent background', () => {
		const pixels = makePixels( 20, 10, TRANSPARENT, [
			{ x: 3, y: 2, w: 5, h: 4, c: RED },
		] );
		expect( getContentBounds( pixels ) ).toEqual( {
			x: 3,
			y: 2,
			width: 5,
			height: 4,
		} );
	} );

	it( 'keeps faint, nearly transparent pixels as content', () => {
		const pixels = makePixels( 20, 10, TRANSPARENT, [
			{ x: 3, y: 2, w: 5, h: 4, c: RED },
			// A soft shadow: alpha 1 is still part of the image.
			{ x: 1, y: 7, w: 1, h: 1, c: [ 0, 0, 0, 1 ] },
		] );
		expect( getContentBounds( pixels ) ).toEqual( {
			x: 1,
			y: 2,
			width: 7,
			height: 6,
		} );
	} );

	it( 'keeps white content on a transparent background', () => {
		const pixels = makePixels( 20, 10, TRANSPARENT, [
			{ x: 4, y: 1, w: 2, h: 2, c: WHITE },
			{ x: 10, y: 6, w: 2, h: 2, c: RED },
		] );
		expect( getContentBounds( pixels ) ).toEqual( {
			x: 4,
			y: 1,
			width: 8,
			height: 7,
		} );
	} );

	it( 'finds content on a near-white background', () => {
		const pixels = makePixels(
			20,
			10,
			[ 252, 251, 254, 255 ],
			[ { x: 0, y: 4, w: 6, h: 3, c: RED } ]
		);
		expect( getContentBounds( pixels ) ).toEqual( {
			x: 0,
			y: 4,
			width: 6,
			height: 3,
		} );
	} );

	it( 'reads JPEG ringing next to the content as white background', () => {
		const pixels = makePixels( 20, 10, WHITE, [
			{ x: 4, y: 3, w: 1, h: 4, c: [ 253, 247, 241, 255 ] },
			{ x: 5, y: 3, w: 6, h: 4, c: RED },
		] );
		expect( getContentBounds( pixels ) ).toEqual( {
			x: 5,
			y: 3,
			width: 6,
			height: 4,
		} );
	} );

	it( 'keeps light grey content on a white background', () => {
		const pixels = makePixels( 20, 10, WHITE, [
			{ x: 2, y: 2, w: 3, h: 3, c: [ 230, 230, 230, 255 ] },
			{ x: 8, y: 4, w: 4, h: 4, c: RED },
		] );
		expect( getContentBounds( pixels ) ).toEqual( {
			x: 2,
			y: 2,
			width: 10,
			height: 6,
		} );
	} );

	it( 'finds content on a solid colour background', () => {
		const pixels = makePixels(
			20,
			10,
			[ 30, 90, 200, 255 ],
			[ { x: 6, y: 2, w: 8, h: 5, c: WHITE } ]
		);
		expect( getContentBounds( pixels ) ).toEqual( {
			x: 6,
			y: 2,
			width: 8,
			height: 5,
		} );
	} );

	it( 'finds content on light grey', () => {
		const pixels = makePixels(
			20,
			10,
			[ 245, 245, 245, 255 ],
			[ { x: 3, y: 3, w: 4, h: 4, c: RED } ]
		);
		expect( getContentBounds( pixels ) ).toEqual( {
			x: 3,
			y: 3,
			width: 4,
			height: 4,
		} );
	} );

	it( 'looks only inside the given region, reading its own corners', () => {
		// A white card on a transparent canvas, with a logo on the card.
		// `makePixels` paints the first box that covers a pixel.
		const pixels = makePixels( 20, 12, TRANSPARENT, [
			{ x: 6, y: 4, w: 5, h: 3, c: RED },
			{ x: 2, y: 2, w: 16, h: 8, c: WHITE },
		] );
		expect( getContentBounds( pixels ) ).toEqual( {
			x: 2,
			y: 2,
			width: 16,
			height: 8,
		} );
		expect(
			getContentBoundsInRegion(
				pixels,
				{
					x: 2,
					y: 2,
					width: 16,
					height: 8,
				},
				getContentBounds( pixels )
			)
		).toEqual( { x: 6, y: 4, width: 5, height: 3 } );
	} );

	it( 'finds the logo on a card whose corners are transparent', () => {
		// Rounded corners, or the faint rim a resized export leaves around
		// the card: either way the crop fitted to the card has transparent
		// corners, with the card a pixel or two in from them.
		const FAINT_WHITE: Rgba = [ 255, 255, 255, 17 ];
		const pixels = makePixels( 24, 16, TRANSPARENT, [
			{ x: 2, y: 2, w: 1, h: 1, c: TRANSPARENT },
			{ x: 21, y: 2, w: 1, h: 1, c: TRANSPARENT },
			{ x: 2, y: 13, w: 1, h: 1, c: TRANSPARENT },
			{ x: 21, y: 13, w: 1, h: 1, c: TRANSPARENT },
			{ x: 9, y: 6, w: 5, h: 3, c: RED },
			{ x: 3, y: 3, w: 18, h: 10, c: WHITE },
			{ x: 2, y: 2, w: 20, h: 12, c: FAINT_WHITE },
		] );
		const imageContent = getContentBounds( pixels );
		expect( imageContent ).toEqual( {
			x: 2,
			y: 2,
			width: 20,
			height: 12,
		} );
		expect(
			getContentBoundsInRegion( pixels, imageContent!, imageContent )
		).toEqual( { x: 9, y: 6, width: 5, height: 3 } );
	} );

	it( 'takes a transparent corner beside coloured ones for content', () => {
		const pixels = makePixels( 20, 12, RED, [
			{ x: 0, y: 0, w: 4, h: 4, c: TRANSPARENT },
		] );
		expect(
			getContentBoundsInRegion(
				pixels,
				{ x: 0, y: 0, width: 20, height: 12 },
				null
			)
		).toBeNull();
	} );

	it( 'returns the whole content when the region cuts through it', () => {
		const pixels = makePixels( 20, 10, TRANSPARENT, [
			{ x: 4, y: 2, w: 8, h: 5, c: RED },
		] );
		expect(
			getContentBoundsInRegion(
				pixels,
				{
					x: 8,
					y: 0,
					width: 10,
					height: 10,
				},
				getContentBounds( pixels )
			)
		).toEqual( { x: 4, y: 2, width: 8, height: 5 } );
	} );

	it( 'returns the whole content when the region holds none', () => {
		const pixels = makePixels( 20, 10, TRANSPARENT, [
			{ x: 1, y: 2, w: 4, h: 5, c: RED },
		] );
		expect(
			getContentBoundsInRegion(
				pixels,
				{
					x: 10,
					y: 0,
					width: 10,
					height: 10,
				},
				getContentBounds( pixels )
			)
		).toEqual( { x: 1, y: 2, width: 4, height: 5 } );
	} );

	it( 'returns null when the region fits its content', () => {
		const pixels = makePixels( 20, 10, TRANSPARENT, [
			{ x: 4, y: 2, w: 8, h: 5, c: RED },
		] );
		expect(
			getContentBoundsInRegion(
				pixels,
				{
					x: 4,
					y: 2,
					width: 8,
					height: 5,
				},
				getContentBounds( pixels )
			)
		).toBeNull();
	} );

	it( 'leaves an image alone when one corner is not background', () => {
		const pixels = makePixels( 20, 10, WHITE, [
			{ x: 5, y: 3, w: 4, h: 4, c: RED },
			{ x: 19, y: 9, w: 1, h: 1, c: RED },
		] );
		expect( getContentBounds( pixels ) ).toBeNull();
	} );

	it( 'leaves an image on a gradient background alone', () => {
		const width = 20;
		const height = 10;
		const data = new Uint8ClampedArray( width * height * 4 );
		for ( let y = 0; y < height; y++ ) {
			for ( let x = 0; x < width; x++ ) {
				// White at the top left, fading to a light blue.
				const fade = Math.round(
					( ( x + y ) / ( width + height - 2 ) ) * 80
				);
				data.set(
					[ 255 - fade, 255 - fade / 2, 255, 255 ],
					( y * width + x ) * 4
				);
			}
		}
		// Content in the middle.
		for ( let y = 3; y < 7; y++ ) {
			for ( let x = 6; x < 14; x++ ) {
				data.set( RED, ( y * width + x ) * 4 );
			}
		}
		expect( getContentBounds( { data, width, height } ) ).toBeNull();
	} );

	it( 'returns null when content touches every edge', () => {
		const pixels = makePixels( 20, 10, TRANSPARENT, [
			{ x: 1, y: 0, w: 18, h: 10, c: RED },
			{ x: 0, y: 1, w: 20, h: 8, c: RED },
		] );
		expect( getContentBounds( pixels ) ).toBeNull();
	} );

	it( 'returns null for an image that is all background', () => {
		expect(
			getContentBounds( makePixels( 4, 4, TRANSPARENT, [] ) )
		).toBeNull();
	} );
} );
