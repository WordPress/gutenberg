import { describe, expect, it } from 'vitest';
import dataImageRemover from '../data-image-remover';
import { deepFilterHTML } from '../utils';

describe( 'dataImageRemover', () => {
	it( 'should remove images with a data: source', () => {
		const input =
			'<p>Copied text <img src="data:image/png;base64,iVBORw0KGgo=" width="20" height="20"> more text</p>';
		const output = '<p>Copied text  more text</p>';
		expect( deepFilterHTML( input, [ dataImageRemover ] ) ).toEqual(
			output
		);
	} );

	it( 'should keep images with a remote source', () => {
		const input = '<img src="https://example.com/img.png" alt="x">';
		expect( deepFilterHTML( input, [ dataImageRemover ] ) ).toEqual(
			input
		);
	} );

	it( 'should keep images with a blob: source', () => {
		const input = '<img src="blob:https://example.com/abc" alt="x">';
		expect( deepFilterHTML( input, [ dataImageRemover ] ) ).toEqual(
			input
		);
	} );
} );
