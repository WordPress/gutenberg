import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import markdown from '../lib/markdown';

describe( 'Markdown output', () => {
	let dir;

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

	it( 'replaces the section of a level-six heading on every run', () => {
		dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
		const doc = join( dir, 'README.md' );
		writeFileSync( doc, '###### API\n\n## Next\n' );

		for ( let run = 0; run < 2; run++ ) {
			markdown(
				{ toSection: 'API', output: doc },
				dir,
				doc,
				[ { name: 'a', description: 'Does a.', tags: [] } ],
				null
			);
		}

		expect( readFileSync( doc, 'utf8' ).split( 'Does a.' ) ).toHaveLength(
			2
		);
	} );
} );
