import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { dump } from 'js-yaml';
import { run as addFragment } from '../bin/add.mts';
import { batchChangiePackage } from '../lib/release.ts';
import { previewUnreleasedFragments } from '../lib/preview.ts';
import { loadChangieConfig } from '../lib/config.ts';

describe( 'Stable Release fragments', () => {
	it.each( [ '1.0.0-next.0', '1.0.0' ] )(
		'renders a single promotion note and lists Stable Release last in %s',
		( version ) => {
			const tmpDir = fs.mkdtempSync(
				path.join( os.tmpdir(), 'promote-test-' )
			);
			onTestFinished( () =>
				fs.rmSync( tmpDir, { recursive: true, force: true } )
			);
			const pkgDir = path.join( tmpDir, 'packages', 'pre-pkg' );
			fs.mkdirSync( pkgDir, { recursive: true } );
			fs.writeFileSync(
				path.join( pkgDir, 'CHANGELOG.md' ),
				'## 0.24.0\n'
			);
			fs.writeFileSync(
				path.join( pkgDir, 'package.json' ),
				JSON.stringify( {
					name: '@wordpress/pre-pkg',
					version: '0.24.0',
				} )
			);
			fs.writeFileSync(
				path.join( tmpDir, '.changie.yaml' ),
				dump( {
					...loadChangieConfig(
						path.resolve( import.meta.dirname, '../../..' )
					),
					projects: [
						{
							label: 'PrePkg',
							key: 'pre-pkg',
							changelog: 'packages/pre-pkg/CHANGELOG.md',
						},
					],
				} )
			);

			expect(
				addFragment(
					[
						'-j',
						'pre-pkg',
						'-k',
						'Stable Release',
						'-m',
						'PR=54321',
						'-b',
						'Mark package as stable and production-ready.',
						'--interactive=false',
					],
					tmpDir
				)
			).toBe( 0 );
			const unreleasedDir = path.join( tmpDir, '.changes', 'unreleased' );
			fs.writeFileSync(
				path.join( unreleasedDir, 'breaking.yaml' ),
				dump( {
					project: 'pre-pkg',
					kind: 'Breaking Changes',
					body: 'Update the API.',
					time: new Date().toISOString(),
					custom: { PR: '54321' },
				} )
			);
			const note = 'Note: This package is now a stable release.';
			const preview = previewUnreleasedFragments( 'pre-pkg', tmpDir );
			expect( preview ).toContain(
				`## Unreleased\n\n${ note }\n\n### Breaking Changes`
			);
			batchChangiePackage( 'pre-pkg', version, tmpDir );
			const output = fs.readFileSync(
				path.join( tmpDir, '.changes', 'pre-pkg', `${ version }.md` ),
				'utf8'
			);
			expect( output ).toContain( `## ${ version } (` );
			expect( output.split( note ) ).toHaveLength( 2 );
			expect( output ).toContain(
				`\n\n${ note }\n\n### Breaking Changes`
			);
			expect( output ).toMatch(
				/### Stable Release\n\n-   Mark package as stable and production-ready \(\[#54321\].*\)\.\s*$/
			);
			expect( fs.readdirSync( unreleasedDir ) ).toEqual( [] );
		}
	);
} );
