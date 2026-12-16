import { execFileSync } from 'node:child_process';
import {
	copyFileSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
	attributeUnreleasedFragments,
	batchChangiePackage,
} from '../lib/release.ts';

const directory = '.changes/unreleased';
const projects = new Set( [ 'ui' ] );
let root: string;

function git( ...args: string[] ) {
	return execFileSync( 'git', args, { cwd: root, encoding: 'utf8' } ).trim();
}

function commit( subject: string ) {
	git( 'add', '.' );
	git( 'commit', '-qm', subject );
	return git( 'rev-parse', 'HEAD' );
}

function addFragment( name: string, custom = '' ) {
	mkdirSync( join( root, directory ), { recursive: true } );
	const file = `${ directory }/${ name }.yaml`;
	writeFileSync(
		join( root, file ),
		`project: ui\nkind: Bug Fixes\nbody: ${ name }\ntime: 2026-12-10T00:00:00Z\n${ custom }`
	);
	return file;
}

beforeEach( () => {
	root = mkdtempSync( join( tmpdir(), 'changie-pr-attribution-' ) );
	git( 'init', '-q', '-b', 'trunk' );
	git( 'config', 'user.name', 'Test' );
	git( 'config', 'user.email', 'test@example.com' );
	copyFileSync(
		join( import.meta.dirname, '../../../.changie.yaml' ),
		join( root, '.changie.yaml' )
	);
	for ( const project of [ 'components', 'ui' ] ) {
		const packageDir = join( root, 'packages', project );
		mkdirSync( packageDir, { recursive: true } );
		writeFileSync( join( packageDir, 'CHANGELOG.md' ), '## 0.29.0\n' );
	}
	commit( 'Base' );
} );

afterEach( () => rmSync( root, { recursive: true, force: true } ) );

it( 'attributes a direct backport using a fragment already removed from trunk', () => {
	const file = addFragment( 'backported', 'custom:\n  Metadata: Keep me\n' );
	const original = commit( 'Add fragment to trunk' );
	git( 'rm', '-q', file );
	commit( 'Publish fragment on trunk' );
	git( 'switch', '-qc', 'release', `${ original }^` );
	addFragment( 'backported', 'custom:\n  Metadata: Keep me\n' );
	const picked = commit( 'Direct backport' );
	addFragment( 'unresolved', 'custom:\n  PR: ""\n' );
	commit( 'Direct change with no PR' );
	addFragment( 'release-pr' );
	const releasePr = commit( 'Merge PR into the release branch' );
	const explicit = addFragment( 'explicit', 'custom:\n  PR: "789"\n' );
	commit( 'Explicit attribution' );
	const publish = join( root, 'publish' );
	git(
		'clone',
		'-q',
		'--depth=1',
		'--branch',
		'release',
		pathToFileURL( root ).href,
		publish
	);
	const lookup = vi.fn( ( sha: string ) =>
		new Map( [
			[ original, 123 ],
			[ releasePr, 456 ],
		] ).get( sha )
	);

	expect(
		attributeUnreleasedFragments( projects, 'release', publish, lookup )
	).toEqual( [ `${ directory }/unresolved.yaml` ] );
	expect( lookup ).toHaveBeenCalledWith( picked );
	expect( lookup ).toHaveBeenCalledWith( original );
	expect( lookup ).toHaveBeenCalledWith( releasePr );
	expect( lookup ).toHaveBeenCalledTimes( 4 );
	expect( readFileSync( join( publish, file ), 'utf8' ) ).toContain(
		'Metadata: Keep me'
	);
	expect( readFileSync( join( publish, explicit ), 'utf8' ) ).toBe(
		readFileSync( join( root, explicit ), 'utf8' )
	);
	batchChangiePackage( 'ui', '0.30.0', publish );
	const notes = readFileSync(
		join( publish, '.changes/ui/0.30.0.md' ),
		'utf8'
	);
	expect( notes ).toContain(
		'release-pr ([#456](https://github.com/WordPress/gutenberg/pull/456))'
	);
	expect( notes ).toContain(
		'backported ([#123](https://github.com/WordPress/gutenberg/pull/123))'
	);
	expect( notes ).toContain(
		'explicit ([#789](https://github.com/WordPress/gutenberg/pull/789))'
	);
	expect( notes ).toContain( '-   unresolved\n' );
} );

it( 'leaves all fragments unchanged when a PR lookup fails', () => {
	addFragment( 'first' );
	commit( 'First fragment' );
	addFragment( 'second' );
	commit( 'Second fragment' );
	git( 'update-ref', 'refs/remotes/origin/trunk', 'HEAD' );
	const lookup = vi
		.fn()
		.mockReturnValueOnce( 123 )
		.mockImplementationOnce( () => {
			throw new Error( 'GitHub is unreachable' );
		} );

	expect( () =>
		attributeUnreleasedFragments( projects, 'trunk', root, lookup )
	).toThrow( 'GitHub is unreachable' );
	expect( git( 'status', '--porcelain' ) ).toBe( '' );
} );
