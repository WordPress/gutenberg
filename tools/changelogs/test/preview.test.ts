import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadChangieConfig } from '../lib/config.ts';
import { previewUnreleasedFragments } from '../lib/preview.ts';

const REPO_ROOT = path.resolve( import.meta.dirname, '../../..' );

describe( 'previewUnreleasedFragments', () => {
	it( 'handles package with no fragments', () => {
		const preview = previewUnreleasedFragments(
			'non-existent-pkg',
			REPO_ROOT
		);
		expect( preview ).toContain( '_No unreleased fragments found' );
	} );

	it( 'renders unreleased fragments for configured package using Changie batch dry-run', () => {
		// Use a known fragment in a temporary repository so publishing the real
		// UI package's pending changes cannot change this test's expectations.
		const root = fs.mkdtempSync(
			path.join( os.tmpdir(), 'preview-test-' )
		);
		try {
			const config = loadChangieConfig( REPO_ROOT );
			fs.writeFileSync(
				path.join( root, '.changie.yaml' ),
				JSON.stringify( {
					...config,
					projects: config.projects.filter(
						( project ) => project.key === 'ui'
					),
				} )
			);
			const packageDir = path.join( root, 'packages', 'ui' );
			fs.mkdirSync( packageDir, { recursive: true } );
			fs.writeFileSync(
				path.join( packageDir, 'package.json' ),
				JSON.stringify( { name: '@wordpress/ui', version: '0.28.0' } )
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
			const preview = previewUnreleasedFragments( 'ui', root );
			expect( preview ).toContain( '## Unreleased' );
			expect( preview ).toContain( '### Breaking Changes' );
			expect( preview ).toContain( 'Remove a deprecated prop.' );
			expect( preview ).not.toContain( '0-unreleased' );
			expect( preview ).not.toContain( '## Unreleased (@wordpress/ui)' );
		} finally {
			fs.rmSync( root, { recursive: true, force: true } );
		}
	} );
} );
