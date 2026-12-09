import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import markdown from '../lib/markdown';

describe( 'Markdown footnotes', () => {
	let dir: string;
	const definition = '[^source]: Source';
	const reference = {
		name: 'a',
		description: 'Read this.[^source]',
		tags: [],
	};

	afterEach( () => rmSync( dir, { recursive: true, force: true } ) );

	it.each( [
		{
			location: 'the README',
			initial: `<!-- START TOKEN(api) -->\n<!-- END TOKEN(api) -->\n\n${ definition }\n`,
			options: { toToken: true, useToken: 'api' },
			symbols: [ reference ],
		},
		{
			location: 'another symbol description',
			initial: '',
			options: {},
			symbols: [
				reference,
				{ name: 'b', description: definition, tags: [] },
			],
		},
	] )(
		'preserves a footnote defined in $location',
		( { initial, options, symbols } ) => {
			dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
			const doc = join( dir, 'README.md' );
			writeFileSync( doc, initial );

			markdown( { ...options, output: doc }, dir, doc, symbols, null );

			const output = readFileSync( doc, 'utf8' );
			expect( output ).toContain( 'Read this.[^source]' );
			expect( output.match( /^\[\^source\]: .*$/gm ) ).toEqual( [
				definition,
			] );
		}
	);
} );
