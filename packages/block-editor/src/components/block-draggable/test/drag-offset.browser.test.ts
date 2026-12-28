import { afterEach, describe, expect, it } from 'vitest';
import { getBlockDragGeometry } from '../drag-offset';

afterEach( () => {
	document.body.replaceChildren();
} );

function addMarker( block: HTMLElement, x: number, y: number ) {
	const marker = document.createElement( 'span' );
	marker.style.cssText = `position: absolute; left: ${ x }px; top: ${ y }px;`;
	block.appendChild( marker );
	return marker;
}

describe( 'getBlockDragGeometry', () => {
	it.each( [
		{ name: 'an untransformed block', parent: '', block: '' },
		{
			name: 'a rotated block inside a rotated and scaled parent',
			parent: 'rotate: 28deg; scale: 0.8 1.1;',
			block: 'transform: rotate(-12deg); transform-origin: 25% 35%;',
		},
	] )( 'keeps the grab point in place when shrinking $name', ( styles ) => {
		const parent = document.createElement( 'div' );
		parent.style.cssText = `position: absolute; left: 100px; top: 80px; ${ styles.parent }`;
		const block = document.createElement( 'div' );
		block.style.cssText = `position: relative; width: 160px; height: 320px; ${ styles.block }`;
		parent.appendChild( block );
		document.body.appendChild( parent );

		const grab = addMarker( block, 60, 85 );
		const topLeft = addMarker( block, 0, 0 );
		const topRight = addMarker( block, 160, 0 );
		const { x: clientX, y: clientY } = grab.getBoundingClientRect();
		const geometry = getBlockDragGeometry(
			block,
			block.getBoundingClientRect(),
			{ clientX, clientY }
		);
		block.style.transform = geometry.transform;

		expect( block.getBoundingClientRect().height ).toBeCloseTo( 200, 1 );
		expect( grab.getBoundingClientRect() ).toMatchObject( {
			x: expect.closeTo( clientX, 1 ),
			y: expect.closeTo( clientY, 1 ),
		} );
		expect( geometry.offsets.topLeft ).toEqual( {
			x: expect.closeTo( clientX - topLeft.getBoundingClientRect().x, 1 ),
			y: expect.closeTo( clientY - topLeft.getBoundingClientRect().y, 1 ),
		} );
		expect( geometry.offsets.topRight ).toEqual( {
			x: expect.closeTo(
				clientX - topRight.getBoundingClientRect().x,
				1
			),
			y: expect.closeTo(
				clientY - topRight.getBoundingClientRect().y,
				1
			),
		} );
	} );
} );
