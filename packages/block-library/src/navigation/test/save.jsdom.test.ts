import { describe, expect, it } from 'vitest';
import save from '../save';

// `className` is part of every save component's props, and the block editor
// always passes it, so it is supplied here even though this block ignores it.
const className = 'wp-block-navigation';

describe( 'navigation save', () => {
	it( 'serializes inner blocks when the block references no menu', () => {
		expect( save( { className, attributes: {} } ) ).not.toBeUndefined();
	} );

	it( 'skips inner blocks when the block references a menu by ref', () => {
		expect( save( { className, attributes: { ref: 1 } } ) ).toBeUndefined();
	} );

	it( 'skips inner blocks when the block references a menu by slug', () => {
		expect(
			save( { className, attributes: { slug: 'header' } } )
		).toBeUndefined();
	} );
} );
