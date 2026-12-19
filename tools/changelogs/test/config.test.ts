import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execChangie } from '../lib/exec-changie.ts';
import {
	batchChangiePackage,
	getChangieUnreleasedLines,
} from '../lib/release.ts';

describe( 'Changie release configuration', () => {
	let root: string;
	let pending: string;
	let config: string;

	beforeEach( () => {
		root = fs.mkdtempSync( path.join( os.tmpdir(), 'changie-config-' ) );
		pending = path.join( root, '.changes', 'unreleased' );
		config = path.join( root, '.changie.yaml' );
		fs.mkdirSync( pending, { recursive: true } );
	} );

	afterEach( () => {
		vi.unstubAllEnvs();
		fs.rmSync( root, { recursive: true, force: true } );
	} );

	it( 'keeps the npm publish token out of Changie templates', () => {
		vi.stubEnv( 'NODE_AUTH_TOKEN', 'fixture-only' );
		fs.writeFileSync(
			config,
			JSON.stringify( {
				changesDir: '.changes',
				unreleasedDir: 'unreleased',
				versionFormat: '## {{.Version}} {{env "NODE_AUTH_TOKEN"}}',
			} )
		);
		const result = execChangie( [ 'batch', '1.0.0', '--dry-run' ], root );
		expect( result.status ).toBe( 0 );
		expect( result.stdout.trim() ).toBe( '## 1.0.0' );
	} );

	it( 'points to the migration guide for a fragment backported to a branch without Changie', () => {
		fs.writeFileSync(
			path.join( pending, 'fix.yaml' ),
			'project: ui\nkind: Bug Fixes\nbody: Fix layout\ncustom:\n  PR: "85369"\n'
		);
		expect( () => getChangieUnreleasedLines( root ) ).toThrow(
			/fragment for 'ui'.*\.changie\.yaml.*Migrating between package releases/
		);
	} );

	it.each( [
		undefined,
		'packages/ui/CHANGELOG.md',
		'packages/other/CHANGELOG.md',
	] )(
		'keeps release inputs intact when a second project has an invalid destination: %s',
		( changelog ) => {
			const ui = 'packages/ui/CHANGELOG.md';
			const destination = path.join( root, ui );
			fs.mkdirSync( path.dirname( destination ), { recursive: true } );
			fs.writeFileSync( destination, '## 0.25.0\n' );
			const file = path.join( pending, 'entry.yaml' );
			const fragment =
				'project: ui\nkind: Bug Fixes\nbody: Fix alignment\ntime: 2026-10-29T00:00:00Z\ncustom:\n  PR: "85369"\n';
			fs.writeFileSync( file, fragment );
			fs.writeFileSync(
				config,
				JSON.stringify( {
					projects: [
						{ key: 'ui', label: 'UI', changelog: ui },
						{ key: 'other', label: 'Other', changelog },
					],
				} )
			);
			expect( () => batchChangiePackage( 'ui', '0.25.1', root ) ).toThrow(
				/.changie.yaml:.*(changelog|destination)/
			);
			expect( fs.readFileSync( file, 'utf8' ) ).toBe( fragment );
			expect( fs.readFileSync( destination, 'utf8' ) ).toBe(
				'## 0.25.0\n'
			);
			expect( fs.readdirSync( path.join( root, '.changes' ) ) ).toEqual( [
				'unreleased',
			] );
		}
	);
} );
