import { describe, expect, it } from 'vitest';
import { findHardcodedColors } from '../colors.ts';

const findPositions = ( code: string ) =>
	findHardcodedColors( code, 'style.scss' ).map(
		( { line, column, endColumn } ) => ( { line, column, endColumn } )
	);

describe( 'findHardcodedColors', () => {
	it( 'finds the part of a value that holds a hardcoded color', () => {
		expect(
			findPositions(
				[
					'a {',
					'	color: #fff;',
					'	background-color: rgba($gray-900, 0.04);',
					'	outline: 2px solid var(--wp-admin-theme-color, #3858e9);',
					'	border: 1px solid $gray-300;',
					'}',
				].join( '\n' )
			)
		).toEqual( [
			{ line: 2, column: 9, endColumn: 13 },
			{ line: 3, column: 20, endColumn: 41 },
			{ line: 4, column: 21, endColumn: 57 },
			{ line: 5, column: 20, endColumn: 29 },
		] );
	} );

	it( 'ignores tokens, keywords, gradients, and properties without color tokens', () => {
		expect(
			findPositions(
				[
					'a {',
					'	color: var(--wpds-color-foreground-content-neutral);',
					'	background: color-mix(in srgb, var(--wpds-color-background-surface-neutral) 50%, transparent);',
					'	border-color: currentColor;',
					'	border: $border-width solid transparent;',
					'	background: repeating-linear-gradient(45deg, #000, #000 6px, #fff 6px);',
					'	box-shadow: 0 0 0 1px #000;',
					'	--custom: #fff;',
					'}',
				].join( '\n' )
			)
		).toEqual( [] );
	} );
} );
