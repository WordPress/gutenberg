import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
const require = createRequire( import.meta.url );
const { formatAsMarkdownTable } = require( '../commands/performance.js' );

describe( 'formatAsMarkdownTable', () => {
	it( 'leaves an empty cell when a metric is missing on one branch', () => {
		const table = formatAsMarkdownTable(
			[ 'Metric', 'base', 'head', '% Change' ],
			[
				{ Metric: 'typeSuggest', head: '12 ms' },
				{
					Metric: 'type',
					base: '10 ms',
					head: '11 ms',
					'% Change': '-9%',
				},
			]
		);

		expect( table.trim().split( '\n' ) ).toEqual( [
			'| Metric | base | head | % Change |',
			'| ------ | ------ | ------ | ------ |',
			'| typeSuggest |  | 12 ms |  |',
			'| type | 10 ms | 11 ms | -9% |',
		] );
	} );
} );
