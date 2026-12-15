import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { select } from '@wordpress/data';
import { store as richTextStore } from '@wordpress/rich-text';
import { useDiffFormatTypes } from '../block-diff-view';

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
