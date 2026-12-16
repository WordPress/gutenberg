import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { previewUnreleasedFragments } from '../lib/preview.ts';

const REPO_ROOT = path.resolve( import.meta.dirname, '../../..' );

describe( 'previewUnreleasedFragments', () => {
	it( 'compiles only the selected project and reports its own invalid fragments', () => {
		const root = fs.mkdtempSync(
			path.join( os.tmpdir(), 'preview-test-' )
		);
		try {
			fs.copyFileSync(
				path.join( REPO_ROOT, '.changie.yaml' ),
				path.join( root, '.changie.yaml' )
			);
			const unreleased = path.join( root, '.changes', 'unreleased' );
			fs.mkdirSync( unreleased, { recursive: true } );
			fs.writeFileSync(
				path.join( unreleased, 'breaking-change.yaml' ),
				JSON.stringify( {
					project: 'ui',
					kind: 'Breaking Changes',
					body: 'Remove a deprecated prop.',
					time: '2026-12-10T00:00:00Z',
					custom: { PR: '85369' },
				} )
			);
			fs.writeFileSync(
				path.join( unreleased, 'bad-time.yaml' ),
				'project: components\nkind: Bug Fixes\nbody: Fix alignment\ntime: garbage\ncustom:\n  PR: "85369"\n'
			);
			expect( () =>
				previewUnreleasedFragments( 'components', root )
			).toThrow( /bad-time.yaml/ );
			const preview = previewUnreleasedFragments( 'ui', root );
			expect( preview ).toContain( '## Unreleased' );
			expect( preview ).toContain(
				'### Breaking Changes\n\n-   Remove a deprecated prop ([#85369]'
			);
			expect( preview ).not.toContain( '0-unreleased' );
			expect( preview ).not.toContain( '## Unreleased (@wordpress/ui)' );
		} finally {
			fs.rmSync( root, { recursive: true, force: true } );
		}
	} );
} );
