import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { collectState } from '../lib/collect.mts';
import { listRefs } from '../lib/git-remote.mts';

it( 'uses the WordPress branch tip for staging and excludes pre-existing history from other new branches', async () => {
	const dir = fs.mkdtempSync(
		path.join( os.tmpdir(), 'rehearsal-collect-' )
	);
	try {
		const env = {
			...process.env,
			GIT_CONFIG_NOSYSTEM: '1',
			GIT_CONFIG_GLOBAL: '/dev/null',
			GIT_AUTHOR_NAME: 'Release Rehearsal',
			GIT_AUTHOR_EMAIL: 'rehearsal@example.invalid',
			GIT_COMMITTER_NAME: 'Release Rehearsal',
			GIT_COMMITTER_EMAIL: 'rehearsal@example.invalid',
		};
		const git = ( ...args ) =>
			execFileSync( 'git', args, {
				cwd: dir,
				env,
				encoding: 'utf8',
			} ).trim();
		git( 'init', '--quiet', '--bare', '--initial-branch=trunk' );
		const tree = git( 'hash-object', '-t', 'tree', '-w', '/dev/null' );
		const root = git( 'commit-tree', tree, '-m', 'Original contents' );
		const wpTip = git(
			'commit-tree',
			tree,
			'-p',
			root,
			'-m',
			'Release input'
		);
		const version = git(
			'commit-tree',
			tree,
			'-p',
			wpTip,
			'-m',
			'Version commit'
		);
		git( 'update-ref', 'refs/heads/wp/7.2', wpTip );
		git( 'update-ref', 'refs/heads/trunk', version );
		const before = await listRefs( dir, env );
		git( 'update-ref', 'refs/heads/publish-npm-packages/wp/7.2', version );
		const next = git(
			'commit-tree',
			tree,
			'-p',
			version,
			'-m',
			'New branch commit'
		);
		git( 'update-ref', 'refs/heads/other-release-branch', next );
		const state = await collectState( {
			remoteDir: dir,
			before,
			after: await listRefs( dir, env ),
			registry: {
				uploads: [],
				localState: () => ( {} ),
				requests: [],
				snapshotMisses: [],
			},
			registryDir: dir,
			scenarioDir: dir,
			env,
		} );
		expect( state.refChanges.created.map( ( { ref } ) => ref ) ).toEqual( [
			'refs/heads/other-release-branch',
			'refs/heads/publish-npm-packages/wp/7.2',
		] );
		expect(
			state.branchCommits[ 'publish-npm-packages/wp/7.2' ].map(
				( { commit } ) => commit
			)
		).toEqual( [ version ] );
		expect(
			state.branchCommits[ 'other-release-branch' ].map(
				( { commit } ) => commit
			)
		).toEqual( [ next ] );
		expect( state.truncatedBranches ).toEqual( [] );
	} finally {
		fs.rmSync( dir, { force: true, recursive: true } );
	}
} );
