import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { dump } from 'js-yaml';
import { run as addFragment } from '../bin/add.mts';
import { validateFragment } from '../lib/validate.ts';
import { execChangie } from '../lib/release.ts';
import { previewUnreleasedFragments } from '../lib/preview.ts';
import { loadChangieConfig } from '../lib/config.ts';

describe( 'Stable Release fragments', () => {
	it.each( [
		{ pre1: 'true', bugFix: false, version: '1.0.0' },
		{ pre1: undefined, bugFix: false, version: null },
		{ pre1: 'false', bugFix: false, version: null },
		{ pre1: 'true', bugFix: true, version: '1.0.0' },
		{ pre1: undefined, bugFix: true, version: '0.25.1' },
	] )(
		'guards native auto-promotion with PRE_1=$pre1 and bug-fix entry=$bugFix',
		( { pre1, bugFix, version } ) => {
			const root = fs.mkdtempSync(
				path.join( os.tmpdir(), 'stable-auto-' )
			);
			try {
				vi.stubEnv( 'GUTENBERG_PRE_1', pre1 );
				const config = loadChangieConfig(
					path.resolve( import.meta.dirname, '../../..' )
				);
				fs.writeFileSync(
					path.join( root, '.changie.yaml' ),
					dump( {
						...config,
						projects: config.projects.filter(
							( project ) => project.key === 'ui'
						),
					} )
				);
				const released = path.join( root, '.changes', 'ui' );
				const unreleased = path.join( root, '.changes', 'unreleased' );
				fs.mkdirSync( released, { recursive: true } );
				fs.mkdirSync( unreleased );
				fs.writeFileSync(
					path.join( released, '0.25.0.md' ),
					'## 0.25.0\n'
				);
				for ( const kind of bugFix
					? [ 'Bug Fixes', 'Stable Release' ]
					: [ 'Stable Release' ] ) {
					fs.writeFileSync(
						path.join( unreleased, `${ kind }.yaml` ),
						dump( {
							project: 'ui',
							kind,
							body: 'Prepare release.',
							time: new Date().toISOString(),
							custom: { PR: '85369' },
						} )
					);
				}
				const result = execChangie(
					[ 'batch', 'auto', '--dry-run', '--project', 'ui' ],
					root
				);
				expect( result.status ).toBe( version ? 0 : 1 );
				const expectedOutput = version
					? `## ${ version } (`
					: 'no unreleased changes found for automatic bumping';
				expect( result.stdout + result.stderr ).toContain(
					expectedOutput
				);
			} finally {
				vi.unstubAllEnvs();
				fs.rmSync( root, { recursive: true, force: true } );
			}
		}
	);

	it( 'renders the promotion note and lists Stable Release last', () => {
		const tmpDir = fs.mkdtempSync(
			path.join( os.tmpdir(), 'promote-test-' )
		);
		const pkgDir = path.join( tmpDir, 'packages', 'pre-pkg' );
		fs.mkdirSync( pkgDir, { recursive: true } );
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
					'-b',
					'Mark package as stable and production-ready.',
					'--interactive=false',
				],
				tmpDir
			)
		).toBe( 0 );
		const unreleasedDir = path.join( tmpDir, '.changes', 'unreleased' );
		const fragments = fs.readdirSync( unreleasedDir );
		expect( fragments ).toHaveLength( 1 );
		const fragmentPath = path.join( unreleasedDir, fragments[ 0 ] );
		fs.appendFileSync( fragmentPath, 'custom:\n  PR: "54321"\n' );
		const content = fs.readFileSync( fragmentPath, 'utf8' );
		expect( content ).toContain( 'kind: Stable Release' );

		// Verify the generated fragment passes the same validation used by authoring and CI.
		const errors = validateFragment(
			fragmentPath,
			content,
			{ requirePr: '54321' },
			tmpDir
		);
		expect( errors ).toEqual( [] );
		fs.writeFileSync(
			path.join( tmpDir, '.changes', 'unreleased', 'breaking.yaml' ),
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
		for ( const version of [ '1.0.0-next.0', '1.0.0' ] ) {
			const compiled = execChangie(
				[ 'batch', version, '--project', 'pre-pkg', '--dry-run' ],
				tmpDir
			);
			expect( compiled.stderr ).toBe( '' );
			expect( compiled.status ).toBe( 0 );
			expect( compiled.stdout ).toContain( `## ${ version } (` );
			expect( compiled.stdout.split( note ) ).toHaveLength( 2 );
			expect( compiled.stdout ).toContain(
				`\n\n${ note }\n\n### Breaking Changes`
			);
			expect( compiled.stdout ).toMatch(
				/### Stable Release\n\n-   Mark package as stable and production-ready\. \(\[#54321\].*\)\.\s*$/
			);
		}
		const batch = execChangie(
			[ 'batch', '1.0.0', '--project', 'pre-pkg' ],
			tmpDir
		);
		expect( batch.stderr ).toBe( '' );
		expect( batch.status ).toBe( 0 );
		const released = fs.readFileSync(
			path.join( tmpDir, '.changes', 'pre-pkg', '1.0.0.md' ),
			'utf8'
		);
		expect( released ).toContain( note );
		expect( released ).toContain( '### Stable Release' );
		expect( fs.existsSync( fragmentPath ) ).toBe( false );

		fs.rmSync( tmpDir, { recursive: true, force: true } );
	} );
} );
