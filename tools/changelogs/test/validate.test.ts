import { spawnSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { dump } from 'js-yaml';
import { parseFragment, validateAllFragments } from '../lib/validate.ts';
import { loadUnreleasedFragments } from '../lib/preview.ts';
import { run as addFragment } from '../bin/add.mts';

const validFragment = {
	project: 'components',
	kind: 'Bug Fixes',
	body: 'Fixed a button alignment issue',
	custom: { PR: '12345' },
};
const directories: string[] = [];

function createFixture() {
	const root = fs.mkdtempSync(
		path.join( os.tmpdir(), 'fragment-validation-' )
	);
	directories.push( root );
	fs.copyFileSync(
		path.resolve( import.meta.dirname, '../../../.changie.yaml' ),
		path.join( root, '.changie.yaml' )
	);
	return root;
}

afterEach( () => {
	for ( const directory of directories.splice( 0 ) ) {
		fs.rmSync( directory, { recursive: true, force: true } );
	}
} );

describe( 'parseFragment', () => {
	const repoRoot = path.resolve( import.meta.dirname, '../../..' );
	const errorsFor = ( fields: object ) =>
		parseFragment(
			'sample.yaml',
			dump( { ...validFragment, ...fields } ),
			repoRoot
		).errors;

	it.each( [ '12345', '0', 'a', '34,34', '34, 35' ] )(
		'rejects invalid related PRs %j',
		( RelatedPRs ) => {
			expect(
				errorsFor( { custom: { PR: '12345', RelatedPRs } } )
			).toEqual( [ expect.stringContaining( 'RelatedPRs' ) ] );
		}
	);

	it.each( [
		'Fix alignment.\n    ### Stable Release',
		'Fix alignment.\n\n    - Details',
		'Fix alignment.\n- Second top-level bullet',
	] )( 'rejects descriptions that break the changelog list: %s', ( body ) => {
		expect( errorsFor( { body } ) ).toEqual( [
			expect.stringContaining( 'body' ),
		] );
	} );

	it( 'reports a missing project', () => {
		expect( errorsFor( { project: '' } ) ).toContain(
			"sample.yaml: missing required 'project' property."
		);
	} );

	it.each( [ '123abc', '0', '12345.0', '" 12345 "', '[12345]' ] )(
		'rejects a PR that would render an invalid link: %s',
		( pr ) => {
			// Dumping a JavaScript number would turn 12345.0 into 12345.
			const yaml = `project: ui\nkind: Bug Fixes\nbody: Fix alignment\ncustom:\n  PR: ${ pr }\n`;
			expect(
				parseFragment( 'sample.yaml', yaml, repoRoot ).errors
			).toContain(
				'sample.yaml: custom.PR must be a positive integer. Add the Gutenberg pull request number.'
			);
		}
	);
} );

describe( 'shared fragment validation entry points', () => {
	it( 'preserves an earlier note for the same PR when a second note fails validation', () => {
		const root = createFixture();
		const addFix = ( body: string ) =>
			addFragment(
				[
					'-j',
					'components',
					'-k',
					'Bug Fixes',
					'-m',
					'PR=12345',
					'-b',
					body,
					'--interactive=false',
				],
				root
			);
		expect( addFix( 'Fix alignment.' ) ).toBe( 0 );
		expect( addFix( 'Fix spacing.\n## Details\nMore information.' ) ).toBe(
			1
		);
		expect(
			fs.readdirSync( path.join( root, '.changes', 'unreleased' ) )
		).toHaveLength( 2 );
		const errors = validateAllFragments( {}, root );
		expect( errors ).toEqual( [
			expect.stringContaining(
				'body must not contain Markdown headings'
			),
		] );
		expect( console ).toHaveErroredWith( errors[ 0 ] );
	} );

	it( 'fails promptly when unattended authoring omits the PR number', () => {
		const root = createFixture();
		const script = new URL( '../bin/add.mts', import.meta.url );
		const result = spawnSync(
			process.execPath,
			[
				'--input-type=module',
				'--eval',
				`import { run } from '${ script.href }'; process.exitCode = run( ['-j', 'ui', '-k', 'Bug Fixes', '-b', 'Fix alignment'], process.cwd() );`,
			],
			{
				cwd: root,
				env: { ...process.env, CI: 'false' },
				encoding: 'utf8',
				timeout: 3000,
			}
		);
		expect( result.error ).toBeUndefined();
		expect( result.status ).toBe( 1 );
		expect( result.stderr + result.stdout ).toContain( 'PR' );
	} );

	it.each( [ '1.0.0', '1.0.0-next.0' ] )(
		'rejects Stable Release fragments for already-stable packages at %s',
		( version ) => {
			const root = createFixture();
			const pkgDir = path.join( root, 'packages', 'ui' );
			fs.mkdirSync( pkgDir, { recursive: true } );
			fs.writeFileSync(
				path.join( pkgDir, 'package.json' ),
				JSON.stringify( { version } )
			);
			expect(
				addFragment(
					[
						'-j',
						'ui',
						'-k',
						'Stable Release',
						'-b',
						'Mark package as stable.',
						'-m',
						'PR=85369',
						'--interactive=false',
					],
					root
				)
			).toBe( 1 );
			expect( validateAllFragments( {}, root ) ).toEqual( [
				expect.stringContaining(
					'Stable Release requires a 0.x package version'
				),
			] );
			expect( console ).toHaveErroredWith(
				expect.stringContaining(
					'Stable Release requires a 0.x package version'
				)
			);
		}
	);

	it( 'allows older PRs and requires a matching fragment for the target package', () => {
		const root = createFixture();
		const unreleased = path.join( root, '.changes', 'unreleased' );
		fs.mkdirSync( unreleased, { recursive: true } );
		fs.writeFileSync(
			path.join( unreleased, 'older.yaml' ),
			dump( validFragment )
		);
		fs.writeFileSync(
			path.join( unreleased, 'current.yaml' ),
			dump( {
				...validFragment,
				custom: { PR: 67890, RelatedPRs: 78901 },
			} )
		);
		expect(
			validateAllFragments(
				{ requirePr: '67890', project: 'components' },
				root
			)
		).toEqual( [] );
		expect(
			validateAllFragments( { requirePr: '67890', project: 'ui' }, root )
		).toEqual( [
			"No unreleased fragment found citing required PR #67890 for project 'ui'",
		] );

		fs.writeFileSync(
			path.join( unreleased, 'ui.yaml' ),
			dump( { ...validFragment, project: 'ui', custom: {} } )
		);
		expect(
			validateAllFragments(
				{ requirePr: '78901', project: 'components' },
				root
			)
		).toEqual( [] );
		expect( validateAllFragments( {}, root ) ).toEqual( [
			expect.stringContaining( 'ui.yaml' ),
		] );
		expect( loadUnreleasedFragments( root, 'components' ) ).toHaveLength(
			2
		);
	} );

	it.each( [
		[ 'syntax.yaml', 'body: [' ],
		[ 'missing-pr.yaml', dump( { ...validFragment, custom: {} } ) ],
		[ 'missed.yml', dump( validFragment ) ],
		[ 'nested/missed.yaml', dump( validFragment ) ],
	] )(
		'reports invalid fragments in both CI validation and preview: %s',
		( file, content ) => {
			const root = createFixture();
			const filePath = path.join( root, '.changes', 'unreleased', file );
			fs.mkdirSync( path.dirname( filePath ), { recursive: true } );
			fs.writeFileSync( filePath, content );
			const errors = validateAllFragments(
				{ requirePr: '12345', project: 'components' },
				root
			);
			expect( errors[ 0 ] ).toContain( filePath );
			expect( errors[ 1 ] ).toContain( 'No unreleased fragment found' );
			expect( () => loadUnreleasedFragments( root ) ).toThrow(
				errors[ 0 ]
			);
		}
	);

	it( 'rejects authored fragments that omit the PR even when Changie config permits it', () => {
		const root = createFixture();
		fs.writeFileSync(
			path.join( root, '.changie.yaml' ),
			dump( {
				changesDir: '.changes',
				unreleasedDir: 'unreleased',
				projects: [ { key: 'components', label: 'Components' } ],
				kinds: [ { label: 'Bug Fixes' } ],
			} )
		);
		expect(
			addFragment(
				[
					'-j',
					'components',
					'-k',
					'Bug Fixes',
					'-b',
					'Fix alignment',
					'--interactive=false',
				],
				root
			)
		).toBe( 1 );
		const files = fs.readdirSync(
			path.join( root, '.changes', 'unreleased' )
		);
		expect( files ).toHaveLength( 1 );
		expect( validateAllFragments( {}, root ) ).toEqual( [
			expect.stringContaining( 'custom.PR must be a positive integer' ),
		] );
		expect( console ).toHaveErroredWith(
			expect.stringContaining( 'custom.PR must be a positive integer' )
		);
	} );
} );
