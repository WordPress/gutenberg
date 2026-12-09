import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import markdown from '../lib/markdown';

describe( 'Markdown output', () => {
	let dir: string;

	afterEach( () => rmSync( dir, { recursive: true, force: true } ) );

	it( 'keeps references to definitions in the output document', () => {
		dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
		const doc = join( dir, 'README.md' );
		writeFileSync(
			doc,
			'<!-- START TOKEN(api) -->\n<!-- END TOKEN(api) -->\n\n[guide]: /guide\n'
		);

		markdown(
			{ toToken: true, useToken: 'api', output: doc },
			dir,
			doc,
			[ { name: 'a', description: 'See [guide].', tags: [] } ],
			null
		);

		expect( readFileSync( doc, 'utf8' ) ).toContain( 'See [guide].' );
	} );

	it( 'preserves seven hashes when replacing a level-six section', () => {
		dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
		const doc = join( dir, 'README.md' );
		writeFileSync( doc, '###### API\n\nOld content.\n\n## Next\n' );

		const generate = () =>
			markdown(
				{ toSection: 'API', output: doc },
				dir,
				doc,
				[ { name: 'a', description: 'Does a.', tags: [] } ],
				null
			);

		generate();
		const first = readFileSync( doc, 'utf8' );
		expect( first ).toContain( '####### a\n\nDoes a.' );
		expect( first ).toContain( '## Next' );
		expect( first ).not.toContain( 'Old content.' );

		generate();
		expect( readFileSync( doc, 'utf8' ) ).toBe( first );
	} );

	it.each( [
		[ '--to-section', { toSection: 'API' } ],
		[ '--to-token', { toToken: true, useToken: 'api' } ],
	] )( 'preserves GitHub alerts with %s', ( _, options ) => {
		dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
		const doc = join( dir, 'README.md' );
		const alert = '> [!NOTE]\n> Keep **this** alert.';
		const escaped = '> \\[!NOTE]\n> Keep this literal marker.';
		writeFileSync(
			doc,
			[
				alert,
				'## API',
				'<!-- START TOKEN(api) -->',
				'<!-- END TOKEN(api) -->',
				'## Examples',
				escaped,
			].join( '\n\n' ) + '\n'
		);

		markdown(
			{ ...options, output: doc },
			dir,
			doc,
			[ { name: 'a', description: 'Does a.', tags: [] } ],
			null
		);

		const result = readFileSync( doc, 'utf8' );
		expect( result ).toContain( alert );
		expect( result ).toContain( escaped );
		expect( result ).toContain( '### a' );
	} );
} );
