import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import markdown from '../lib/markdown';

it( 'preserves distinct reference labels with escapes and character references', () => {
	const dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
	try {
		const doc = join( dir, 'README.md' );
		const definitions = String.raw`[a\-b]: /escaped
[a-b]: /unescaped
[a&#45;b]: /entity`;
		writeFileSync(
			doc,
			`<!-- START TOKEN(api) -->\n<!-- END TOKEN(api) -->\n\n${ definitions }\n`
		);
		const description = String.raw`[Escaped][a\-b], [Unescaped][a-b], and ![Entity][a&#45;b].`;
		const generate = () =>
			markdown(
				{ toToken: true, useToken: 'api', output: doc },
				dir,
				doc,
				[ { name: 'a', description, tags: [] } ],
				null
			);

		generate();
		const first = readFileSync( doc, 'utf8' );
		expect( first ).toContain( description );
		for ( const definition of definitions.split( '\n' ) ) {
			expect( first ).toContain( definition );
		}
		generate();
		expect( readFileSync( doc, 'utf8' ) ).toBe( first );
	} finally {
		rmSync( dir, { recursive: true, force: true } );
	}
} );
