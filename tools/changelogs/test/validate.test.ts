import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { dump } from 'js-yaml';
import { validateAllFragments, validateFragment } from '../lib/validate.ts';
import {
	loadUnreleasedFragments,
	previewUnreleasedFragments,
} from '../lib/preview.ts';
import { run as addFragment } from '../bin/add.mts';

const validFragment = {
	project: 'components',
	kind: 'Bug Fixes',
	body: 'Fixed a button alignment issue',
	custom: { PR: '12345' },
};
const directories: string[] = [];

afterEach( () => {
	for ( const directory of directories.splice( 0 ) ) {
		fs.rmSync( directory, { recursive: true, force: true } );
	}
} );

describe( 'validateFragment', () => {
	const repoRoot = path.resolve( import.meta.dirname, '../../..' );

	it( 'accepts valid fragment', () => {
		const yamlContent = `project: components
kind: Bug Fixes
body: Fixed a button alignment issue
time: 2026-10-14T00:00:00Z
custom:
  PR: "12345"
`;
		const errors = validateFragment(
			'sample.yaml',
			yamlContent,
			{ pr: '12345' },
			repoRoot
		);
		expect( errors ).toEqual( [] );
	} );

	it.each( [
		'## Details',
		'### Breaking Changes',
		'### Stable Release',
		'  ## Details',
		'\t### New Features',
		'```md\n## Details\n```',
		'# Details',
		'###### Details',
	] )(
		'rejects fragment bodies containing version or subsection headings: %s',
		( heading ) => {
			expect(
				validateFragment(
					'sample.yaml',
					dump( {
						...validFragment,
						body: `Fix alignment.\n${ heading }`,
					} ),
					{},
					repoRoot
				)
			).toContain(
				'sample.yaml: body must not contain Markdown headings. Use paragraphs or nested lists; changelog sections are generated from the fragment kind.'
			);
		}
	);

	it( 'accepts multiline descriptions and nested lists', () => {
		expect(
			validateFragment(
				'sample.yaml',
				dump( {
					...validFragment,
					body: 'Fix alignment.\n\nDetails for consumers:\n    - Preserve spacing.\n    - Support the #123 selector.',
				} ),
				{},
				repoRoot
			)
		).toEqual( [] );
	} );

	it( 'rejects fragment missing required fields', () => {
		const yamlContent = `kind: Bug Fixes
body: Fixed a button alignment issue
`;
		const errors = validateFragment(
			'sample.yaml',
			yamlContent,
			{},
			repoRoot
		);
		expect( errors ).toContain(
			"sample.yaml: missing required 'project' property."
		);
	} );

	it( 'enforces requirePr match', () => {
		const yamlContent = `project: components
kind: Bug Fixes
body: Fixed a button alignment issue
custom:
  PR: "99999"
`;
		const errors = validateFragment(
			'sample.yaml',
			yamlContent,
			{ requirePr: '12345' },
			repoRoot
		);
		expect( errors.length ).toBeGreaterThan( 0 );
		expect( errors[ 0 ] ).toContain( 'does not match required PR #12345' );
	} );

	it.each( [ '12345', 12345 ] )(
		'accepts PR number %j without requirePr',
		( pr ) => {
			expect(
				validateFragment(
					'sample.yaml',
					dump( { ...validFragment, custom: { PR: pr } } ),
					{},
					repoRoot
				)
			).toEqual( [] );
		}
	);

	it.each(
		[ null, 'abc', '123abc', 0, -1, 1.5, '1.5', true, [], {} ].map(
			( pr ) => ( { pr } )
		)
	)( 'rejects invalid PR number $pr without requirePr', ( { pr } ) => {
		expect(
			validateFragment(
				'sample.yaml',
				dump( { ...validFragment, custom: { PR: pr } } ),
				{},
				repoRoot
			)
		).toContain(
			'sample.yaml: custom.PR must be a positive integer. Use the Gutenberg pull request number or omit the field.'
		);
	} );
} );

describe( 'shared fragment validation entry points', () => {
	it.each( [ 'authored', 'manual' ] )(
		'rejects Markdown headings in %s fragments through authoring and CI validation',
		( source ) => {
			const root = fs.mkdtempSync(
				path.join( os.tmpdir(), 'fragment-headings-' )
			);
			directories.push( root );
			fs.copyFileSync(
				path.resolve( import.meta.dirname, '../../../.changie.yaml' ),
				path.join( root, '.changie.yaml' )
			);
			const body = 'Fix alignment.\n## Details\nMore information.';
			const unreleased = path.join( root, '.changes', 'unreleased' );
			let authoringStatus = 1;
			if ( source === 'manual' ) {
				fs.mkdirSync( unreleased, { recursive: true } );
				fs.writeFileSync(
					path.join( unreleased, 'manual.yaml' ),
					dump( { ...validFragment, body } )
				);
			} else {
				authoringStatus = addFragment(
					[
						'-j',
						'components',
						'-k',
						'Bug Fixes',
						'-b',
						body,
						'--interactive=false',
					],
					root
				);
			}
			expect( authoringStatus ).toBe( 1 );
			const files = fs.readdirSync( unreleased );
			expect( files ).toHaveLength( 1 );
			const errors = validateAllFragments( {}, root );
			expect( errors ).toEqual( [
				expect.stringContaining(
					'body must not contain Markdown headings'
				),
			] );
			expect( () => loadUnreleasedFragments( root ) ).toThrow(
				errors[ 0 ]
			);
			for ( const file of source === 'authored' ? files : [] ) {
				expect( console ).toHaveErroredWith(
					expect.stringContaining(
						file + ': body must not contain Markdown headings'
					)
				);
			}
		}
	);
	it( 'preserves multiple fragments created for the same package and kind', () => {
		const root = fs.mkdtempSync(
			path.join( os.tmpdir(), 'fragment-random-suffix-' )
		);
		directories.push( root );
		fs.copyFileSync(
			path.resolve( import.meta.dirname, '../../../.changie.yaml' ),
			path.join( root, '.changie.yaml' )
		);
		const bodies = [ 'First fix', 'Second fix', 'Third fix' ];
		for ( const body of bodies ) {
			expect(
				addFragment(
					[
						'-j',
						'ui',
						'-k',
						'Bug Fixes',
						'-b',
						body,
						'--interactive=false',
					],
					root
				)
			).toBe( 0 );
		}
		const unreleased = path.join( root, '.changes', 'unreleased' );
		const files = fs.readdirSync( unreleased );
		expect( files ).toHaveLength( bodies.length );
		for ( const file of files ) {
			expect( file ).toMatch( /^ui__bug-fixes__[a-f0-9]{12}\.yaml$/ );
		}
		expect(
			loadUnreleasedFragments( root )
				.map( ( fragment ) => fragment.body )
				.sort()
		).toEqual( bodies.sort() );
	} );

	it.each( [ '1.0.0', '2.1.0', '1.0.0-next.0' ] )(
		'rejects Stable Release fragments for already-stable packages at %s',
		( version ) => {
			const root = fs.mkdtempSync(
				path.join( os.tmpdir(), 'fragment-promotion-' )
			);
			directories.push( root );
			fs.copyFileSync(
				path.resolve( import.meta.dirname, '../../../.changie.yaml' ),
				path.join( root, '.changie.yaml' )
			);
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
		const root = fs.mkdtempSync(
			path.join( os.tmpdir(), 'fragment-validation-' )
		);
		directories.push( root );
		fs.copyFileSync(
			path.resolve( import.meta.dirname, '../../../.changie.yaml' ),
			path.join( root, '.changie.yaml' )
		);
		const unreleased = path.join( root, '.changes', 'unreleased' );
		fs.mkdirSync( unreleased, { recursive: true } );
		fs.writeFileSync(
			path.join( unreleased, 'older.yaml' ),
			dump( validFragment )
		);
		fs.writeFileSync(
			path.join( unreleased, 'current.yaml' ),
			dump( { ...validFragment, custom: { PR: '67890' } } )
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
	} );

	it.each( [ 'body: [', dump( { ...validFragment, custom: { PR: 0 } } ) ] )(
		'reports invalid fragments in both CI validation and preview: %s',
		( content ) => {
			const root = fs.mkdtempSync(
				path.join( os.tmpdir(), 'fragment-validation-' )
			);
			directories.push( root );
			fs.copyFileSync(
				path.resolve( import.meta.dirname, '../../../.changie.yaml' ),
				path.join( root, '.changie.yaml' )
			);
			const unreleased = path.join( root, '.changes', 'unreleased' );
			fs.mkdirSync( unreleased, { recursive: true } );
			fs.writeFileSync(
				path.join( unreleased, 'invalid.yaml' ),
				content
			);
			const errors = validateAllFragments(
				{ requirePr: '12345', project: 'components' },
				root
			);
			expect( errors[ 0 ] ).toContain( 'invalid.yaml:' );
			expect( errors[ 1 ] ).toContain( 'No unreleased fragment found' );
			expect( () => loadUnreleasedFragments( root ) ).toThrow(
				errors[ 0 ]
			);
		}
	);

	it( 'authors a fragment without PR metadata and renders a link after attribution', () => {
		const root = fs.mkdtempSync(
			path.join( os.tmpdir(), 'fragment-authoring-' )
		);
		directories.push( root );
		fs.copyFileSync(
			path.resolve( import.meta.dirname, '../../../.changie.yaml' ),
			path.join( root, '.changie.yaml' )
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
		).toBe( 0 );
		const unreleased = path.join( root, '.changes', 'unreleased' );
		const files = fs.readdirSync( unreleased );
		expect( files ).toHaveLength( 1 );
		const fragmentPath = path.join( unreleased, files[ 0 ] );
		expect( fs.readFileSync( fragmentPath, 'utf8' ) ).not.toContain(
			'custom:'
		);
		expect( validateAllFragments( {}, root ) ).toEqual( [] );
		expect( previewUnreleasedFragments( 'components', root ) ).toContain(
			'-   Fix alignment\n'
		);
		fs.appendFileSync( fragmentPath, 'custom:\n  PR: "12345"\n' );
		expect( previewUnreleasedFragments( 'components', root ) ).toContain(
			'-   Fix alignment ([#12345](https://github.com/WordPress/gutenberg/pull/12345)).'
		);
	} );
} );
