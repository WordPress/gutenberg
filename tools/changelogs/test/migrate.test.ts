import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	migratePackageToChangie,
	rollbackPackageFromChangie,
} from '../lib/migrate.ts';
import { loadChangieConfig } from '../lib/config.ts';
import { previewUnreleasedFragments } from '../lib/preview.ts';

const SAMPLE_CHANGELOG = `<!-- Preamble comment -->

## Unreleased

### Bug Fixes

-   Fixed bug A ([#12345](https://github.com/WordPress/gutenberg/pull/12345)).
    -   Keep the focus inside the dialog.
-   Fixed multi-line bug
    with additional details ([#12346](https://github.com/WordPress/gutenberg/pull/12346)).

### Enhancements

-   Enhanced feature B ([#12347](https://github.com/WordPress/gutenberg/pull/12347)).

## 2.1.0 (2026-10-01)

### Enhancements

-   Shipped feature in 2.1.0 ([#11111](https://github.com/WordPress/gutenberg/pull/11111)).

## 2.0.0 (2026-09-01)

### Breaking Changes

-   Breaking change in 2.0.0 ([#10000](https://github.com/WordPress/gutenberg/pull/10000)).
`;

describe( 'package changelog migration', () => {
	let root: string;
	let changelog: string;
	let pending: string;
	let history: string;

	beforeEach( () => {
		root = fs.mkdtempSync( path.join( os.tmpdir(), 'changie-migration-' ) );
		const directory = path.join( root, 'packages', 'ui' );
		fs.mkdirSync( directory, { recursive: true } );
		const config = loadChangieConfig(
			path.resolve( import.meta.dirname, '../../..' )
		);
		fs.writeFileSync(
			path.join( root, '.changie.yaml' ),
			JSON.stringify( {
				...config,
				projects: config.projects.filter(
					( project ) => project.key === 'ui'
				),
			} )
		);
		changelog = path.join( directory, 'CHANGELOG.md' );
		pending = path.join( root, '.changes', 'unreleased' );
		history = path.join( root, '.changes', 'ui' );
		fs.mkdirSync( path.join( root, '.changes' ) );
		fs.copyFileSync(
			path.resolve(
				import.meta.dirname,
				'../../../.changes/header.tpl.md'
			),
			path.join( root, '.changes', 'header.tpl.md' )
		);
		fs.writeFileSync( changelog, SAMPLE_CHANGELOG );
	} );

	afterEach( () => {
		vi.useRealTimers();
		fs.rmSync( root, { recursive: true, force: true } );
	} );

	const released = SAMPLE_CHANGELOG.slice(
		SAMPLE_CHANGELOG.indexOf( '## 2.1.0' )
	);

	it( 'preserves history, bullet order, multiline notes and PR links through migration and rollback', () => {
		// PR 12348 precedes 12346 in the source, even on a single clock tick.
		vi.setSystemTime( new Date( '2026-10-01T10:00:00Z' ) );
		const links =
			'[#12345](https://github.com/WordPress/gutenberg/pull/12345), [#12348](https://github.com/WordPress/gutenberg/pull/12348)';
		fs.writeFileSync(
			changelog,
			SAMPLE_CHANGELOG.replace(
				'[#12345](https://github.com/WordPress/gutenberg/pull/12345)',
				links
			)
		);
		migratePackageToChangie( 'ui', root );
		expect( fs.readdirSync( history ) ).toEqual( [ '2.1.0.md' ] );
		expect(
			fs.readFileSync( path.join( history, '2.1.0.md' ), 'utf8' )
		).toBe( released );
		expect( fs.readFileSync( changelog, 'utf8' ) ).not.toContain(
			'## Unreleased'
		);
		const preview = previewUnreleasedFragments( 'ui', root );
		expect( preview ).toContain(
			`-   Fixed bug A (${ links }).\n    -   Keep the focus inside the dialog.\n-   Fixed multi-line bug\n    with additional details`
		);
		expect( preview.indexOf( '### Enhancements' ) ).toBeLessThan(
			preview.indexOf( '### Bug Fixes' )
		);
		rollbackPackageFromChangie( 'ui', root );
		expect( fs.readFileSync( changelog, 'utf8' ) ).toContain(
			preview + '\n' + released
		);
		expect( fs.existsSync( history ) ).toBe( false );
		expect( fs.readdirSync( pending ) ).toEqual( [] );
	} );

	it( 'protects separate releases during migration and keeps unrelated files on rollback', () => {
		migratePackageToChangie( 'ui', root );
		const next =
			'## 2.2.0 (2026-10-15)\n\n### Bug Fixes\n\n-   Published fix.\n';
		const current = path.join( history, '2.2.0.md' );
		fs.writeFileSync( current, next );
		const published = fs
			.readFileSync( changelog, 'utf8' )
			.replace( released, next + '\n' + released );
		fs.writeFileSync( changelog, published );
		expect( () => migratePackageToChangie( 'ui', root ) ).toThrow(
			/already/
		);
		expect( fs.readFileSync( current, 'utf8' ) ).toBe( next );
		const metadata = path.join( history, '.DS_Store' );
		fs.writeFileSync( metadata, 'unrelated' );
		rollbackPackageFromChangie( 'ui', root );
		expect( fs.readFileSync( changelog, 'utf8' ) ).toContain(
			next + '\n' + released
		);
		expect( fs.readFileSync( metadata, 'utf8' ) ).toBe( 'unrelated' );
		expect( fs.readdirSync( history ) ).toEqual( [ '.DS_Store' ] );
		expect( fs.readdirSync( pending ) ).toEqual( [] );
	} );

	it( 'imports a history-only package on the first run', () => {
		fs.writeFileSync( changelog, released );
		migratePackageToChangie( 'ui', root );
		expect(
			fs.readFileSync( path.join( history, '2.1.0.md' ), 'utf8' )
		).toBe( released );
		expect( fs.readdirSync( pending ) ).toEqual( [] );
	} );

	it( 'rejects --update on a generated changelog without changing any files', () => {
		const initial = migratePackageToChangie( 'ui', root );
		expect( () =>
			migratePackageToChangie( 'ui', root, false, true )
		).toThrow( /Unreleased.*trunk/ );
		for ( const operation of initial.operations ) {
			expect( fs.readFileSync( operation.path, 'utf8' ) ).toBe(
				operation.content
			);
		}
	} );

	it.each( [
		'',
		'### Bug Fixes\n\n-   New fix ([#12399](https://github.com/WordPress/gutenberg/pull/12399)).\n\n',
	] )(
		'refreshes the baseline after a release with pending notes: %s',
		( notes ) => {
			migratePackageToChangie( 'ui', root );
			const published = SAMPLE_CHANGELOG.replace(
				'## Unreleased',
				'## 2.2.0 (2026-10-15)'
			);
			const baseline = published.slice( published.indexOf( '## 2.2.0' ) );
			fs.writeFileSync(
				changelog,
				'## Unreleased\n\n' + notes + baseline
			);
			migratePackageToChangie( 'ui', root, false, true );
			expect( fs.readdirSync( history ) ).toEqual( [ '2.2.0.md' ] );
			expect(
				fs.readFileSync( path.join( history, '2.2.0.md' ), 'utf8' )
			).toBe( baseline );
			expect( fs.readdirSync( pending ) ).toHaveLength( notes ? 1 : 0 );
			expect( previewUnreleasedFragments( 'ui', root ) ).toContain(
				notes ? 'New fix' : 'No unreleased fragments'
			);
		}
	);

	it.each( [
		'### Stable Release\n\nThis package is now considered stable and production-ready.',
		'### Bug Fixes\n\n-   Fix without a PR link.',
		'### Code Quality\n\n-   Change ([#123](https://github.com/WordPress/gutenberg/pull/123)).',
	] )(
		'preserves existing files when an entry cannot be converted: %s',
		( entry ) => {
			const initial = migratePackageToChangie( 'ui', root );
			const source = SAMPLE_CHANGELOG.replace(
				'## Unreleased',
				'## Unreleased\n\n' + entry
			);
			fs.writeFileSync( changelog, source );
			for ( const dryRun of [ true, false ] ) {
				expect( () =>
					migratePackageToChangie( 'ui', root, dryRun, true )
				).toThrow();
				for ( const file of initial.operations ) {
					expect( fs.readFileSync( file.path, 'utf8' ) ).toBe(
						file.path === changelog ? source : file.content
					);
				}
			}
		}
	);

	it.each( [
		{
			pattern: /^time:.+$/m,
			replacement: 'time: garbage',
			message: 'Failed to preview',
		},
		{ pattern: /^custom:[\s\S]*$/m, replacement: '', message: 'custom.PR' },
	] )(
		'preserves pending notes on failed rollback: $message',
		( { pattern, replacement, message } ) => {
			migratePackageToChangie( 'ui', root );
			const fragment = path.join(
				pending,
				fs.readdirSync( pending )[ 0 ]
			);
			const invalid = fs
				.readFileSync( fragment, 'utf8' )
				.replace( pattern, replacement );
			fs.writeFileSync( fragment, invalid );
			const before = fs.readFileSync( changelog, 'utf8' );
			expect( () => rollbackPackageFromChangie( 'ui', root ) ).toThrow(
				message
			);
			expect( fs.readFileSync( changelog, 'utf8' ) ).toBe( before );
			expect( fs.readFileSync( fragment, 'utf8' ) ).toBe( invalid );
			expect( fs.readdirSync( history ) ).toEqual( [ '2.1.0.md' ] );
		}
	);
} );
