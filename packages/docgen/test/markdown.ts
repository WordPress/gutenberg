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
} );
