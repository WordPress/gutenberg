import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import {
	copyFileSync,
	mkdtempSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { describe, expect, test, vi } from 'vitest';
import {
	parseArgs,
	resolveChangelogPath,
	validateChangelog,
	run,
} from './validate-changelogs.ts';

describe( 'native fragment compilation in changelog lint', () => {
	test.each( [
		{
			fields: 'time: garbage',
			problem: 'Changie fragment compilation failed for ui:',
		},
		{
			fields: 'time: "2026-10-29T10:30:00Z"\ncustom:\n  PR: "85369"\n  Metadata: [one, two]',
			problem: 'Changie fragment compilation failed for ui:',
		},
		{ fields: 'time: "2026-10-29T10:30:00Z"', problem: '' },
		{ fields: 'time: "2026-10-29T10:30:00Z"', problem: 'changelog:add' },
	] )(
		'checks native compilation and generated output without writing: $fields $problem',
		( { fields, problem } ) => {
			const root = mkdtempSync(
				join( tmpdir(), 'changelog-native-validation-' )
			);
			try {
				const pkgDir = join( root, 'packages', 'ui' );
				const unreleased = join( root, '.changes', 'unreleased' );
				const released = join( root, '.changes', 'ui' );
				mkdirSync( pkgDir, { recursive: true } );
				mkdirSync( unreleased, { recursive: true } );
				mkdirSync( released );
				writeFileSync(
					join( root, '.changie.yaml' ),
					[
						'changesDir: .changes',
						'unreleasedDir: unreleased',
						'versionExt: md',
						'versionFormat: "## {{.Version}}"',
						'kindFormat: "### {{.Kind}}"',
						'changeFormat: "- {{.Body}}"',
						'kinds:',
						'  - label: Bug Fixes',
						'projects:',
						'  - key: ui',
						'    label: UI',
						'    changelog: packages/ui/CHANGELOG.md',
					].join( '\n' )
				);
				const changelogPath = join( pkgDir, 'CHANGELOG.md' );
				const fragmentPath = join( unreleased, 'example.yaml' );
				const baselinePath = join( released, '0.25.0.md' );
				writeFileSync(
					changelogPath,
					problem === 'changelog:add'
						? '## Unreleased\n\n### Bug Fixes\n\n-   Manual fix.\n\n## 0.25.0\n'
						: '## 0.25.0\n'
				);
				writeFileSync( baselinePath, '## 0.25.0\n' );
				writeFileSync(
					fragmentPath,
					`project: ui\nkind: Bug Fixes\nbody: Fix alignment\n${ fields }\n` +
						( fields.includes( 'custom:' )
							? ''
							: 'custom:\n  PR: "85369"\n' )
				);
				// The required fragment check must leave manual packages to their own check.
				const manual = join( root, 'packages', 'manual' );
				mkdirSync( manual );
				writeFileSync(
					join( manual, 'CHANGELOG.md' ),
					'## Unreleased\n\n### Bug Fixes\n\n- Missing PR link.\n'
				);
				const files = [ changelogPath, fragmentPath, baselinePath ];
				const before = files.map( ( file ) =>
					readFileSync( file, 'utf8' )
				);
				expect( run( [ '--fragments-only' ], root ) ).toBe(
					problem ? 1 : 0
				);
				expect(
					files.map( ( file ) => readFileSync( file, 'utf8' ) )
				).toEqual( before );
				expect( readdirSync( unreleased ) ).toEqual( [
					'example.yaml',
				] );
				expect( readdirSync( released ) ).toEqual( [ '0.25.0.md' ] );
				for ( const message of problem ? [ problem ] : [] ) {
					expect( console ).toHaveErroredWith(
						expect.stringContaining( message )
					);
				}
			} finally {
				rmSync( root, { recursive: true, force: true } );
			}
		}
	);
} );

describe( 'GitHub annotations', () => {
	const clean = '# Changelog\n## 1.0.0\n';
	const generated = ( key: string ) =>
		new RegExp(
			`^::error file=packages/${ key }/CHANGELOG\\.md::packages/${ key }/CHANGELOG\\.md: This file is generated from \\.changes/${ key }/`
		);

	test.each( [
		{
			name: 'only the edited generated changelog',
			components: clean,
			ui: '# Changelog\n## Unreleased\n## 1.0.0\n',
			expected: [ generated( 'ui' ) ],
			unexpected: [ 'packages/components/CHANGELOG.md' ],
		},
		{
			name: 'both changelogs when an edit crosses the file boundary',
			components: '# Changelog\n## 1.0.0',
			ui: '\n' + clean,
			expected: [ generated( 'components' ), generated( 'ui' ) ],
			unexpected: [],
		},
		{
			name: 'a fragment error with a line break as one annotation',
			components: clean,
			ui: clean,
			fragment: 'project: ui\nkind: "Bug\\nFixes"\nbody: Fix alignment\n',
			expected: [
				/^::error file=\.changes\/unreleased\/note\.yaml::.*unknown kind 'Bug%0AFixes'\. Allowed kinds: Bug Fixes$/,
			],
			unexpected: [],
		},
	] )(
		'annotates $name',
		( { components, ui, fragment, expected, unexpected } ) => {
			const root = mkdtempSync(
				join( tmpdir(), 'changelog-annotation-' )
			);
			vi.stubEnv( 'GITHUB_ACTIONS', 'true' );
			try {
				const unreleased = join( root, '.changes', 'unreleased' );
				mkdirSync( unreleased, { recursive: true } );
				writeFileSync(
					join( root, '.changes', 'header.tpl.md' ),
					'# Changelog\n'
				);
				writeFileSync(
					join( root, '.changie.yaml' ),
					[
						'changesDir: .changes',
						'unreleasedDir: unreleased',
						'headerPath: header.tpl.md',
						'versionExt: md',
						'kinds:',
						'  - label: Bug Fixes',
						'projects:',
						...[ 'components', 'ui' ].flatMap( ( key ) => [
							`  - key: ${ key }`,
							`    label: ${ key }`,
							`    changelog: packages/${ key }/CHANGELOG.md`,
						] ),
					].join( '\n' )
				);
				for ( const [ key, content ] of [
					[ 'components', components ],
					[ 'ui', ui ],
				] ) {
					mkdirSync( join( root, 'packages', key ), {
						recursive: true,
					} );
					mkdirSync( join( root, '.changes', key ) );
					writeFileSync(
						join( root, '.changes', key, '1.0.0.md' ),
						'## 1.0.0\n'
					);
					writeFileSync(
						join( root, 'packages', key, 'CHANGELOG.md' ),
						content
					);
				}
				if ( fragment ) {
					writeFileSync( join( unreleased, 'note.yaml' ), fragment );
				}

				expect( run( [ '--fragments-only' ], root ) ).toBe( 1 );
				for ( const pattern of expected ) {
					expect( console ).toHaveErroredWith(
						expect.stringMatching( pattern )
					);
				}
				for ( const text of unexpected ) {
					expect( console ).not.toHaveErroredWith(
						expect.stringContaining( text )
					);
				}
			} finally {
				vi.unstubAllEnvs();
				rmSync( root, { recursive: true, force: true } );
			}
		}
	);
} );

const REPO_ROOT = resolve(
	dirname( fileURLToPath( import.meta.url ) ),
	'../..'
);

const HEADER =
	'<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->\n\n';

test( 'checks new fragment citations per package and preserves older ones on edits', () => {
	const root = mkdtempSync( join( tmpdir(), 'changelog-presence-' ) );
	try {
		const git = ( ...args: string[] ) =>
			execFileSync( 'git', args, { cwd: root, encoding: 'utf8' } ).trim();
		git( 'init', '-q' );
		git( 'config', 'commit.gpgsign', 'false' );
		git( 'config', 'user.name', 'Test' );
		git( 'config', 'user.email', 'test@example.com' );
		copyFileSync(
			join( REPO_ROOT, '.changie.yaml' ),
			join( root, '.changie.yaml' )
		);
		mkdirSync( join( root, '.changes' ) );
		copyFileSync(
			join( REPO_ROOT, '.changes', 'header.tpl.md' ),
			join( root, '.changes', 'header.tpl.md' )
		);
		for ( const project of [ 'components', 'ui' ] ) {
			const dir = join( root, 'packages', project );
			mkdirSync( dir, { recursive: true } );
			const history = join( root, '.changes', project );
			mkdirSync( history );
			writeFileSync( join( history, '1.0.0.md' ), '## 1.0.0\n' );
			writeFileSync( join( dir, 'CHANGELOG.md' ), HEADER + '## 1.0.0\n' );
		}
		const unreleased = join( root, '.changes', 'unreleased' );
		mkdirSync( unreleased, { recursive: true } );
		const fragment = ( project: string ) =>
			`project: ${ project }\nkind: Bug Fixes\nbody: Fix alignment\ntime: 2026-12-10T00:00:00Z\n`;
		writeFileSync(
			join( unreleased, 'older.yaml' ),
			fragment( 'components' ) + 'custom:\n  PR: 11111\n'
		);
		git( 'add', '.' );
		git( 'commit', '-qm', 'Base' );
		const base = git( 'rev-parse', 'HEAD' );
		writeFileSync(
			join( unreleased, 'legacy-name.yaml' ),
			fragment( 'ui' )
		);
		git( 'add', '.' );
		git( 'commit', '-qm', 'Change UI' );
		const args = ( project: string ) => [
			`--changed-since=${ base }`,
			'--require-pr=12345',
			join( root, 'packages', project, 'CHANGELOG.md' ),
		];
		expect( run( args( 'ui' ), root ) ).toBe( 0 );
		expect( run( args( 'components' ), root ) ).toBe( 1 );
		expect( console ).toHaveErroredWith(
			expect.stringContaining(
				"No valid unreleased fragment was added or edited for 'components'"
			)
		);

		// Editing existing notes keeps their original attribution. Each new
		// explicit link must cite this PR, even alongside an automatic note.
		writeFileSync(
			join( unreleased, 'older.yaml' ),
			fragment( 'components' ).replace( 'alignment', 'focus' ) +
				'custom:\n  PR: 11111\n'
		);
		const explicit = join( unreleased, 'explicit.yaml' );
		const note = fragment( 'ui' ) + 'custom:\n  PR: 12354\n';
		writeFileSync( explicit, note );
		git( 'add', '.' );
		git( 'commit', '-qm', 'Edit Components and add a second UI note' );
		expect( run( args( 'components' ), root ) ).toBe( 0 );
		expect( run( args( 'ui' ), root ) ).toBe( 1 );
		expect( console ).toHaveErroredWith(
			expect.stringContaining(
				'explicit.yaml: This new note must cite PR #12345'
			)
		);
		writeFileSync( explicit, note + '  RelatedPRs: "12345"\n' );
		git( 'commit', '-qam', 'Credit both PRs' );
		expect( run( args( 'ui' ), root ) ).toBe( 0 );
	} finally {
		rmSync( root, { recursive: true, force: true } );
	}
} );

function changelog( unreleasedBody: string ): string {
	return (
		HEADER +
		'## Unreleased\n\n' +
		unreleasedBody +
		'\n## 1.0.0 (2026-01-01)\n'
	);
}

describe( 'validateChangelog', () => {
	test.each( [
		'### Stable Release\n\n-   Mark stable ([#85369](https://github.com/WordPress/gutenberg/pull/85369)).\n\n### Bug Fixes\n\n-   Fix API ([#85369](https://github.com/WordPress/gutenberg/pull/85369)).\n',
		'### Bug Fixes\n\n-   Fix API ([#85369](https://github.com/WordPress/gutenberg/pull/85369)).\n\n### Stable Release\n\n-   Mark stable ([#85369](https://github.com/WordPress/gutenberg/pull/85369)).\n',
		'Note: This package is now a stable release.\n\n### Bug Fixes\n\n-   Fix API ([#85369](https://github.com/WordPress/gutenberg/pull/85369)).\n',
	] )(
		'accepts promotion markers independently of subsection order: %s',
		( body ) => {
			expect( validateChangelog( changelog( body ) ) ).toEqual( [] );
		}
	);

	test( 'rejects out-of-order ordinary sections around Stable Release', () => {
		const errors = validateChangelog(
			changelog(
				'### Bug Fixes\n\n### Stable Release\n\n### Enhancements\n'
			)
		);
		expect( errors ).toEqual( [
			expect.stringContaining( '"Enhancements" is out of order' ),
		] );
	} );
	test( 'accepts a well-formed Unreleased section', () => {
		const errors = validateChangelog(
			changelog( `### Enhancements

-   Improved something ([#12345](https://github.com/WordPress/gutenberg/pull/12345)).

### Bug Fixes

-   Fixed something ([#12346](https://github.com/WordPress/gutenberg/pull/12346)).
` ),
			{ filePath: 'packages/example/CHANGELOG.md' }
		);
		expect( errors ).toEqual( [] );
	} );

	test( 'accepts nested list items when a child carries the PR link', () => {
		const errors = validateChangelog(
			changelog( `### Breaking Changes

-   Parent description:
    -   \`Child\` ([#82570](https://github.com/WordPress/gutenberg/pull/82570))
` )
		);
		expect( errors ).toEqual( [] );
	} );

	test( 'finds a nested PR link after a blank line under the parent bullet', () => {
		const errors = validateChangelog(
			changelog( `### Breaking Changes

-   Parent description:

    -   \`Child\` ([#82570](https://github.com/WordPress/gutenberg/pull/82570))
` ),
			{ filePath: 'packages/ui/CHANGELOG.md' }
		);
		expect( errors ).toEqual( [
			'packages/ui/CHANGELOG.md:9: blank line inside an Unreleased list. Entries and their nested lines must not be separated by blank lines.',
		] );
	} );

	test( 'accepts a PR link on a soft-wrapped continuation line', () => {
		const errors = validateChangelog(
			changelog( `### Bug Fixes

-   Fixed something that wraps onto the next line
    ([#82570](https://github.com/WordPress/gutenberg/pull/82570)).
` )
		);
		expect( errors ).toEqual( [] );
	} );

	test( 'rejects headings other than ### inside Unreleased', () => {
		const errors = validateChangelog(
			changelog( `## Enhancements

-   Optimized listeners ([#82842](https://github.com/WordPress/gutenberg/pull/82842)).

#### Notes

-   Extra detail ([#82842](https://github.com/WordPress/gutenberg/pull/82842)).
` ),
			{ filePath: 'packages/data/CHANGELOG.md' }
		);
		expect( errors ).toEqual( [
			'packages/data/CHANGELOG.md:5: unexpected heading inside Unreleased (## Enhancements). Subsections must be `###`.',
			'packages/data/CHANGELOG.md:9: unexpected heading inside Unreleased (#### Notes). Subsections must be `###`.',
		] );
	} );

	test( 'rejects unknown section titles', () => {
		const errors = validateChangelog(
			changelog( `### Docs

-   Clarified README ([#82956](https://github.com/WordPress/gutenberg/pull/82956)).
` ),
			{ filePath: 'packages/dataviews/CHANGELOG.md' }
		);
		expect( errors[ 0 ] ).toMatch( /unknown Unreleased section "Docs"/ );
	} );

	test( 'rejects duplicate section titles', () => {
		const errors = validateChangelog(
			changelog( `### Bug Fixes

-   First ([#1](https://github.com/WordPress/gutenberg/pull/1)).

### Bug Fixes

-   Second ([#2](https://github.com/WordPress/gutenberg/pull/2)).
` ),
			{ filePath: 'packages/ui/CHANGELOG.md' }
		);
		expect( errors ).toEqual( [
			'packages/ui/CHANGELOG.md:9: duplicate Unreleased section "Bug Fixes".',
		] );
	} );

	test( 'rejects Unreleased sections that are out of order', () => {
		const errors = validateChangelog(
			changelog( `### Bug Fixes

-   Fixed something ([#1](https://github.com/WordPress/gutenberg/pull/1)).

### Enhancements

-   Improved something ([#2](https://github.com/WordPress/gutenberg/pull/2)).
` ),
			{ filePath: 'packages/ui/CHANGELOG.md' }
		);
		expect( errors ).toEqual( [
			'packages/ui/CHANGELOG.md:9: Unreleased section "Enhancements" is out of order. Expected order: Stable Release, Breaking Changes, New Features, Enhancements, Deprecations, Bug Fixes, Internal, Documentation.',
		] );
	} );

	test( 'rejects top-level entries without a Gutenberg pull request link', () => {
		const errors = validateChangelog(
			changelog( `### Bug Fixes

-   Fixed something without a link.
` ),
			{ filePath: 'packages/rich-text/CHANGELOG.md' }
		);
		expect( errors ).toEqual( [
			'packages/rich-text/CHANGELOG.md:7: Unreleased entry is missing a Gutenberg pull request link.',
		] );
	} );

	test( 'rejects issue links in place of pull request links', () => {
		const errors = validateChangelog(
			changelog( `### Bug Fixes

-   Fixed something ([#12346](https://github.com/WordPress/gutenberg/issues/12346)).
` ),
			{ filePath: 'packages/sync/CHANGELOG.md' }
		);
		expect( errors ).toEqual( [
			'packages/sync/CHANGELOG.md:7: Unreleased entry is missing a Gutenberg pull request link.',
		] );
	} );

	test( 'rejects blank lines between top-level entries', () => {
		const errors = validateChangelog(
			changelog( `### Bug Fixes

-   Fixed one thing ([#1](https://github.com/WordPress/gutenberg/pull/1)).

-   Fixed another thing ([#2](https://github.com/WordPress/gutenberg/pull/2)).
` ),
			{ filePath: 'packages/ui/CHANGELOG.md' }
		);
		expect( errors ).toEqual( [
			'packages/ui/CHANGELOG.md:9: blank line inside an Unreleased list. Entries and their nested lines must not be separated by blank lines.',
		] );
	} );

	test( 'requirePr checks for this pull request link under Unreleased', () => {
		const content = changelog( `### Internal

-   Touched the package ([#99](https://github.com/WordPress/gutenberg/pull/99)).
` );
		expect(
			validateChangelog( content, {
				filePath: 'packages/components/CHANGELOG.md',
				requirePr: '100',
			} )
		).toEqual( [
			'packages/components/CHANGELOG.md: Unreleased section must include a link to this PR: [#100](https://github.com/WordPress/gutenberg/pull/100)',
		] );
		expect(
			validateChangelog( content, {
				filePath: 'packages/components/CHANGELOG.md',
				requirePr: '99',
			} )
		).toEqual( [] );
	} );

	test( 'requirePr fails when Unreleased is missing', () => {
		const errors = validateChangelog( '## 1.0.0 (2026-01-01)\n', {
			filePath: 'packages/example/CHANGELOG.md',
			requirePr: '42',
		} );
		expect( errors[ 0 ] ).toMatch( /missing `## Unreleased`/ );
	} );

	test( 'pr flags a link that sits under a published version', () => {
		const content = `${ HEADER }## Unreleased

## 1.0.0 (2026-01-01)

### Bug Fixes

-   Fixed something ([#99](https://github.com/WordPress/gutenberg/pull/99)).
`;
		expect(
			validateChangelog( content, {
				filePath: 'packages/data/CHANGELOG.md',
				pr: '99',
			} )
		).toEqual( [
			'packages/data/CHANGELOG.md: changelog entry for this PR must be under `## Unreleased`, not a published version: [#99](https://github.com/WordPress/gutenberg/pull/99)',
		] );
		expect(
			validateChangelog( content, {
				filePath: 'packages/data/CHANGELOG.md',
				pr: '100',
			} )
		).toEqual( [] );
	} );
} );

describe( 'resolveChangelogPath', () => {
	test( 'treats inputs as relative to the invocation directory', () => {
		expect(
			resolveChangelogPath( 'packages/ui/CHANGELOG.md', '/repo' )
		).toBe( resolve( '/repo', 'packages/ui/CHANGELOG.md' ) );
		expect(
			resolveChangelogPath( 'packages/ui/CHANGELOG.md', REPO_ROOT )
		).toBe( resolve( REPO_ROOT, 'packages/ui/CHANGELOG.md' ) );
	} );
} );

describe( 'parseArgs', () => {
	test( 'reads --pr, --require-pr, and paths', () => {
		expect(
			parseArgs( [ '--require-pr=82842', 'packages/data/CHANGELOG.md' ] )
		).toEqual( {
			pr: undefined,
			requirePr: '82842',
			paths: [ 'packages/data/CHANGELOG.md' ],
		} );
		expect(
			parseArgs( [ '--pr', '82842', 'packages/data/CHANGELOG.md' ] )
		).toEqual( {
			pr: '82842',
			requirePr: undefined,
			paths: [ 'packages/data/CHANGELOG.md' ],
		} );
	} );
} );
