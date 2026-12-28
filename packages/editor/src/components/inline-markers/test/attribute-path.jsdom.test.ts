/**
 * Naming, reading and writing rich text nested in a block's attributes.
 */
import { describe, expect, it } from 'vitest';
import { RichTextData } from '@wordpress/rich-text';
import {
	getAttributeAtPath,
	setAttributeAtPath,
	someTextField,
} from '../attribute-path';

const rtd = ( html: string ) => RichTextData.fromHTMLString( html );

const table = () => ( {
	metadata: { noteId: [ 1 ], name: 'Fees' },
	caption: rtd( 'c' ),
	body: [
		{ cells: [ { tag: 'td', content: rtd( 'a' ) } ] },
		{ cells: [ { tag: 'td', content: rtd( 'b' ) } ] },
	],
} );

describe( 'attribute paths', () => {
	it( 'reads a top-level attribute and a nested one', () => {
		const attributes = table();
		expect( getAttributeAtPath( attributes, 'caption' ) ).toBe(
			attributes.caption
		);
		expect(
			getAttributeAtPath( attributes, 'body.1.cells.0.content' )
		).toBe( attributes.body[ 1 ].cells[ 0 ].content );
	} );

	it.each( [
		'body.2.cells.0.content',
		'body.0.cells.0.content.text',
		'body.0.constructor',
		'__proto__.toString',
		'',
		undefined,
	] )( 'reads nothing at %j', ( path ) => {
		expect( getAttributeAtPath( table(), path ) ).toBeUndefined();
	} );

	it( 'writes one field and keeps the rest by reference', () => {
		const attributes = table();
		const update = setAttributeAtPath(
			attributes,
			'body.1.cells.0.content',
			rtd( 'x' )
		);
		expect( Object.keys( update ) ).toEqual( [ 'body' ] );
		expect( update.body[ 0 ] ).toBe( attributes.body[ 0 ] );
		expect( update.body[ 1 ].cells[ 0 ].tag ).toBe( 'td' );
		expect( update.body[ 1 ].cells[ 0 ].content.text ).toBe( 'x' );
		expect( attributes.body[ 1 ].cells[ 0 ].content.text ).toBe( 'b' );
	} );

	it( 'writes nothing at a path that is gone', () => {
		expect(
			setAttributeAtPath( table(), 'body.9.cells.0.content', 'x' )
		).toEqual( {} );
	} );

	it( 'visits every field in document order, without the metadata', () => {
		const paths: string[] = [];
		someTextField( table(), ( path, value ) => {
			if ( value instanceof RichTextData ) {
				paths.push( path );
			}
			expect( path.startsWith( 'metadata' ) ).toBe( false );
		} );
		expect( paths ).toEqual( [
			'caption',
			'body.0.cells.0.content',
			'body.1.cells.0.content',
		] );
	} );
} );
