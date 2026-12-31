import { describe, expect, it, vi } from 'vitest';
import { render, renderHook } from '@testing-library/react';
import { select } from '@wordpress/data';
import { store as richTextStore } from '@wordpress/rich-text';
import { useDiffFormatTypes, useRevisionDiffBlocks } from '../block-diff-view';

vi.mock( import( '../block-diff' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	// Each diff gives its blocks fresh client IDs, like the real one.
	diffRevisionContent: vi.fn( ( content: string ) =>
		content.split( ',' ).map( ( name ) => ( {
			name,
			clientId: `${ name }-${ Math.random() }`,
			attributes: {},
			innerBlocks: [],
			isValid: true,
		} ) )
	) as never,
} ) );

function UsesDiffFormats() {
	useDiffFormatTypes();
	return null;
}

const isRegistered = () =>
	!! select( richTextStore ).getFormatType( 'revision/diff-added' );

describe( 'useDiffFormatTypes', () => {
	it( 'keeps the diff formats registered until the last user unmounts', () => {
		const { unmount: unmountFirst } = render( <UsesDiffFormats /> );
		const { unmount: unmountSecond } = render( <UsesDiffFormats /> );
		expect( isRegistered() ).toBe( true );

		unmountFirst();
		expect( isRegistered() ).toBe( true );

		unmountSecond();
		expect( isRegistered() ).toBe( false );
	} );
} );

describe( 'useRevisionDiffBlocks', () => {
	it( 'keeps block client IDs stable when the content changes', () => {
		const { result, rerender } = renderHook(
			( { content } ) => useRevisionDiffBlocks( content, '' ),
			{ initialProps: { content: 'core/paragraph' } }
		);
		const [ first ] = result.current;

		rerender( { content: 'core/paragraph,core/heading' } );

		expect( result.current[ 0 ].clientId ).toBe( first.clientId );
	} );
} );
