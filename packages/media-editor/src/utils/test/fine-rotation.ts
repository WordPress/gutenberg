import { describe, expect, it } from 'vitest';
import {
	clampFineRotationOffset,
	getFineRotationOffset,
	getRotationForOffset,
} from '../fine-rotation';

const MAX = 45;
const NO_FLIP = { horizontal: false, vertical: false };
const HORIZONTAL_FLIP = { horizontal: true, vertical: false };

describe( 'fine rotation', () => {
	it( 'stores a value just inside the limit and reads it back as the limit', () => {
		const rotation = getRotationForOffset( 0, NO_FLIP, MAX, MAX );

		expect( rotation ).toBe( 44.99 );
		expect( getFineRotationOffset( rotation, NO_FLIP, MAX ) ).toBe( MAX );
	} );

	it( 'does the same at the negative limit', () => {
		const rotation = getRotationForOffset( 0, NO_FLIP, -MAX, MAX );

		expect( rotation ).toBe( -44.99 );
		expect( getFineRotationOffset( rotation, NO_FLIP, MAX ) ).toBe( -MAX );
	} );

	it( 'turns the other way in the state when one axis is flipped', () => {
		const rotation = getRotationForOffset( 0, HORIZONTAL_FLIP, MAX, MAX );

		expect( rotation ).toBe( -44.99 );
		expect( getFineRotationOffset( rotation, HORIZONTAL_FLIP, MAX ) ).toBe(
			MAX
		);
	} );

	it( 'keeps the quarter turn the image is on', () => {
		expect( getRotationForOffset( 92, NO_FLIP, 10, MAX ) ).toBe( 100 );
		expect( getFineRotationOffset( 100, NO_FLIP, MAX ) ).toBe( 10 );
	} );

	it( 'moves a typed value to the nearest step and holds it to the range', () => {
		expect( clampFineRotationOffset( 12.3, MAX ) ).toBe( 12.5 );
		expect( clampFineRotationOffset( 60, MAX ) ).toBe( MAX );
		expect( clampFineRotationOffset( -60, MAX ) ).toBe( -MAX );
	} );
} );
