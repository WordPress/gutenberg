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

function addFragment( name: string, custom = '', body = name ) {
	mkdirSync( join( root, directory ), { recursive: true } );
	const file = `${ directory }/${ name }.yaml`;
	writeFileSync(
		join( root, file ),
		`project: ui\nkind: Bug Fixes\nbody: ${ body }\ntime: 2026-12-10T00:00:00Z\n${ custom }`
	);
	return file;
}

function mergedPr( number: number, sha: string ) {
	return { number, merge_commit_sha: sha, merged_at: '2026-12-10T00:00:00Z' };
}

beforeEach( () => {
	root = mkdtempSync( join( tmpdir(), 'changie-pr-attribution-' ) );
	git( 'init', '-q', '-b', 'trunk' );
	git( 'config', 'commit.gpgsign', 'false' );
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
	commit( 'Direct backport' );
	const tip = git( 'rev-parse', 'HEAD' );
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
	const lookup = ( sha: string ) =>
		sha === original ? [ [ mergedPr( 123, original ) ] ] : [ [] ];

	expect(
		attributeUnreleasedFragments( projects, tip, publish, lookup )
	).toEqual( [] );
	expect( readFileSync( join( publish, file ), 'utf8' ) ).toContain(
		'Metadata: Keep me'
	);
	expect( batchNotes( publish ) ).toContain(
		'backported ([#123](https://github.com/WordPress/gutenberg/pull/123))'
	);
} );

function batchNotes( checkout: string ) {
	batchChangiePackage( 'ui', '0.30.0', checkout );
	return readFileSync( join( checkout, '.changes/ui/0.30.0.md' ), 'utf8' );
}

it( 'prefers exact merge matches across pages and leaves ambiguous notes unlinked', () => {
	const unresolved = addFragment( 'unresolved', 'custom:\n  PR:\n' );
	const ambiguous = commit( 'Change associated with several merged PRs' );
	addFragment( 'release-pr' );
	addFragment( 'second note', 'custom:\n', '|-\n  Parent\n      - Child' );
	const releasePr = commit( 'Merge PR into the release branch' );
	addFragment( 'explicit', 'custom:\n  PR: "789"\n' );
	const tip = commit( 'Explicit attribution' );
	git( 'update-ref', 'refs/remotes/origin/trunk', tip );
	const lookup = ( sha: string ) => {
		switch ( sha ) {
			case releasePr:
				return [
					[ mergedPr( 234, ambiguous ) ],
					[ mergedPr( 456, releasePr ) ],
				];
			case ambiguous:
				return [ [ mergedPr( 345, tip ), mergedPr( 567, releasePr ) ] ];
			default:
				throw new Error( 'An explicit PR needs no lookup' );
		}
	};

	expect(
		attributeUnreleasedFragments( projects, tip, root, lookup )
	).toEqual( [ unresolved ] );
	const notes = batchNotes( root );
	expect( notes ).toContain(
		'release-pr ([#456](https://github.com/WordPress/gutenberg/pull/456))'
	);
	expect( notes ).toContain(
		'Parent ([#456](https://github.com/WordPress/gutenberg/pull/456)).\n    - Child'
	);
	expect( notes ).toContain(
		'explicit ([#789](https://github.com/WordPress/gutenberg/pull/789))'
	);
	expect( notes ).toContain( '-   unresolved.\n' );
} );

it( 'credits the PR that restores a reverted note on the release source', () => {
	addFragment( 'restored' );
	const original = commit( 'Original change' );
	git( 'revert', '--no-edit', original );
	git( 'revert', '--no-edit', 'HEAD' );
	const restored = git( 'rev-parse', 'HEAD' );
	git( 'update-ref', 'refs/remotes/origin/trunk', restored );
	attributeUnreleasedFragments( projects, restored, root, ( sha ) => [
		[ mergedPr( sha === restored ? 456 : 123, sha ) ],
	] );
	expect( batchNotes( root ) ).toContain(
		'restored ([#456](https://github.com/WordPress/gutenberg/pull/456))'
	);
} );

it( 'leaves all fragments unchanged when a PR lookup fails', () => {
	addFragment( 'first' );
	commit( 'First fragment' );
	addFragment( 'second' );
	commit( 'Second fragment' );
	git( 'update-ref', 'refs/remotes/origin/trunk', 'HEAD' );
	const lookup = vi
		.fn()
		.mockReturnValueOnce( [ [ mergedPr( 123, 'merge' ) ] ] )
		.mockImplementationOnce( () => {
			throw new Error( 'GitHub is unreachable' );
		} );

	expect( () =>
		attributeUnreleasedFragments(
			projects,
			git( 'rev-parse', 'HEAD' ),
			root,
			lookup
		)
	).toThrow( 'GitHub is unreachable' );
	expect( git( 'status', '--porcelain' ) ).toBe( '' );
} );
