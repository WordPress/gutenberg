import { describe, expect, it } from 'vitest';
import { RichTextData } from '@wordpress/rich-text';
import type { Block } from '@wordpress/blocks';
import { findSelection } from '../input-rules';
import { START_OF_SELECTED_AREA } from '../../../../utils/selection';

const block = ( content: unknown, innerBlocks: Block[] = [] ) =>
	( {
		clientId: 'block',
		name: 'core/test',
		isValid: true,
		attributes: { content },
		innerBlocks,
	} ) as Block;

describe( 'findSelection', () => {
	it( 'removes the marker and keeps a RichTextData value', () => {
		const blocks = [
			block(
				RichTextData.fromHTMLString( `ab${ START_OF_SELECTED_AREA }c` )
			),
		];

		expect( findSelection( blocks ) ).toEqual( [
			'block',
			'content',
			0,
			0,
		] );
		expect( blocks[ 0 ].attributes.content ).toBeInstanceOf( RichTextData );
		expect( String( blocks[ 0 ].attributes.content ) ).toBe( 'abc' );
	} );

	it( 'removes the marker and keeps a string value', () => {
		const blocks = [ block( `ab${ START_OF_SELECTED_AREA }c` ) ];

		findSelection( blocks );

		expect( blocks[ 0 ].attributes.content ).toBe( 'abc' );
	} );

	it( 'finds the marker in inner blocks', () => {
		const inner = block(
			RichTextData.fromHTMLString( `${ START_OF_SELECTED_AREA }abc` )
		);
		const blocks = [ block( undefined, [ inner ] ) ];

		expect( findSelection( blocks ) ).toEqual( [
			'block',
			'content',
			0,
			0,
		] );
		expect( inner.attributes.content ).toBeInstanceOf( RichTextData );
		expect( String( inner.attributes.content ) ).toBe( 'abc' );
	} );
} );
