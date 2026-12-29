import { execFileSync, spawnSync } from 'node:child_process';
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	utimesSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const cli = fileURLToPath(
	new URL( '../prepare-versions.mts', import.meta.url )
);
const time = '2026-12-09T13:00:00Z';
const initialChangelog =
	'# Changelog\n\n## Unreleased\n\n### Bug Fixes\n\n- Fix a fixture.\n';

describe( 'local npm release preparation', () => {
	let directory: string;
	let checkout: string;
	let remote: string;
	let baseline: string;

	function gitAt( cwd: string, ...args: string[] ) {
		return execFileSync( 'git', args, {
			cwd,
			encoding: 'utf8',
			stdio: [ 'ignore', 'pipe', 'pipe' ],
		} ).trimEnd();
	}

	function git( ...args: string[] ) {
		return gitAt( checkout, ...args );
	}

	function write( path: string, contents: string, mode?: number ) {
		const file = join( checkout, path );
		mkdirSync( dirname( file ), { recursive: true } );
		writeFileSync( file, contents, { mode } );
	}

	function commit() {
		git( 'add', '.' );
		git( 'commit', '--quiet', '-m', 'Fixture' );
		return git( 'rev-parse', 'HEAD' );
	}

	function run( args: string[], env: NodeJS.ProcessEnv = {} ) {
		return spawnSync(
			process.execPath,
			[ cli, checkout, ...args, '--time', time ],
			{
				encoding: 'utf8',
				env: { ...process.env, npm_config_offline: 'true', ...env },
			}
		);
	}

	function prepare( args: string[], env?: NodeJS.ProcessEnv ) {
		const result = run( args, env );
		expect( result.stderr ).toBe( '' );
		expect( result.status ).toBe( 0 );
		return JSON.parse( result.stdout );
	}

	function getRecordPath() {
		return git(
			'rev-parse',
			'--path-format=absolute',
			'--git-path',
			'prepare-versions'
		);
	}

	beforeEach( () => {
		directory = mkdtempSync( join( tmpdir(), 'prepare-versions-test-' ) );
		checkout = join( directory, 'checkout' );
		remote = join( directory, 'remote.git' );
		gitAt(
			directory,
			'init',
			'--quiet',
			'--initial-branch=wp/latest',
			checkout
		);
		git( 'config', 'user.name', 'Fixture' );
		git( 'config', 'user.email', 'fixture@example.test' );
		git( 'config', 'commit.gpgSign', 'false' );
		git( 'config', 'tag.gpgSign', 'false' );
		write(
			'lerna.json',
			JSON.stringify( {
				version: 'independent',
				packages: [ 'packages/*' ],
				ignoreChanges: [ '**/CHANGELOG.md' ],
			} )
		);
		write(
			'package.json',
			JSON.stringify( {
				name: 'fixture',
				version: '24.6.0-rc.1',
				private: true,
				workspaces: [ 'packages/*' ],
			} )
		);
		write(
			'packages/a-first/package.json',
			JSON.stringify( { name: '@fixture/z', version: '1.0.0' } )
		);
		write(
			'packages/z-last/package.json',
			JSON.stringify( { name: '@fixture/a', version: '1.0.0' } )
		);
		baseline = commit();
		git( 'tag', '--annotate', '--message', 'Baseline', '@fixture/z@1.0.0' );
		gitAt( directory, 'clone', '--quiet', '--bare', checkout, remote );
		git( 'remote', 'add', 'origin', remote );
	} );

	afterEach( () => rmSync( directory, { recursive: true, force: true } ) );

	it( 'commits stable changelogs and package versions, annotates tags, and writes a local record', () => {
		write( 'packages/a-first/CHANGELOG.md', initialChangelog );
		write(
			'packages/z-last/CHANGELOG.md',
			'# Changelog\n\n## Unreleased\n'
		);
		const inputCommit = commit();
		const remoteRefs = gitAt( remote, 'show-ref' );
		const result = prepare( [ 'latest', '--semver', 'minor' ] );

		expect( result ).toMatchObject( {
			releaseType: 'latest',
			npmReleaseBranch: 'wp/latest',
			distTag: 'latest',
			pluginReleaseBranch: 'release/24.6',
			inputRef: 'refs/heads/wp/latest',
			inputCommit,
			baselineCommit: baseline,
			changelogCommit: git( 'rev-parse', 'HEAD^' ),
			changelogTree: git( 'rev-parse', 'HEAD^^{tree}' ),
			publishCommit: git( 'rev-parse', 'HEAD' ),
			publishTree: git( 'rev-parse', 'HEAD^{tree}' ),
		} );
		expect(
			git( 'show', '-s', '--format=%B', result.changelogCommit )
		).toBe( 'Update changelog files' );
		expect(
			git(
				'show',
				`${ result.changelogCommit }:packages/a-first/CHANGELOG.md`
			)
		).toContain( '## 1.1.0 (2026-12-09)' );
		expect(
			git(
				'show',
				`${ result.changelogCommit }:packages/z-last/CHANGELOG.md`
			)
		).toContain( '## 1.1.0 (2026-12-09)' );
		expect(
			result.packages.map( ( pkg: { tag: string } ) => pkg.tag )
		).toEqual( [ '@fixture/z@1.1.0', '@fixture/a@1.1.0' ] );
		expect( git( 'show', '-s', '--format=%B', 'HEAD' ) ).toBe(
			'chore(release): publish\n\n - @fixture/z@1.1.0\n - @fixture/a@1.1.0'
		);
		for ( const { tag } of result.packages ) {
			const ref = `refs/tags/${ tag }`;
			expect( git( 'cat-file', '-t', ref ) ).toBe( 'tag' );
			expect( git( 'rev-parse', `${ ref }^{commit}` ) ).toBe(
				result.publishCommit
			);
			expect( git( 'cat-file', '-p', ref ).split( '\n\n' )[ 1 ] ).toBe(
				tag
			);
		}
		const recordPath = getRecordPath();
		const records = readdirSync( recordPath );
		expect( records ).toHaveLength( 1 );
		expect(
			JSON.parse(
				readFileSync( join( recordPath, records[ 0 ] ), 'utf8' )
			)
		).toEqual( result );
		expect( git( 'status', '--porcelain' ) ).toBe( '' );
		expect( gitAt( remote, 'show-ref' ) ).toBe( remoteRefs );
	} );

	it( 'uses shallow history and local tags in a dry run, with the same result as local preparation', () => {
		write( 'packages/a-first/CHANGELOG.md', initialChangelog );
		const inputCommit = commit();
		const clone = join( directory, 'shallow' );
		gitAt(
			directory,
			'clone',
			'--quiet',
			'--depth=1',
			pathToFileURL( checkout ).href,
			clone
		);
		checkout = clone;
		git( 'switch', '--quiet', '--create', 'wp/next' );
		git( 'config', 'user.name', 'Fixture' );
		git( 'config', 'user.email', 'fixture@example.test' );
		git(
			'tag',
			'--annotate',
			'--message',
			'Local baseline',
			'local-baseline'
		);
		write( 'packages/a-first/index.js', 'export const fixture = true;\n' );
		commit();
		const refs = git( 'show-ref' );
		const index = readFileSync(
			git( 'rev-parse', '--path-format=absolute', '--git-path', 'index' )
		);
		const dryRun = prepare( [ 'next', '--dry-run' ], {
			GIT_DIR: remote,
			GIT_WORK_TREE: remote,
			GIT_INDEX_FILE: join( directory, 'foreign-index' ),
			GIT_CONFIG_COUNT: '1',
			GIT_CONFIG_KEY_0: 'core.bare',
			GIT_CONFIG_VALUE_0: 'true',
		} );
		expect( dryRun ).toMatchObject( {
			npmReleaseBranch: 'wp/next',
			distTag: 'next',
			pluginReleaseBranch: 'trunk',
			baselineTag: 'local-baseline',
			baselineCommit: inputCommit,
			packages: [
				{ name: '@fixture/z', version: '1.0.2-next.v.202612091300.0' },
			],
		} );
		expect( git( 'show-ref' ) ).toBe( refs );
		expect(
			readFileSync(
				git(
					'rev-parse',
					'--path-format=absolute',
					'--git-path',
					'index'
				)
			)
		).toEqual( index );
		expect(
			readFileSync(
				join( checkout, 'packages/a-first/CHANGELOG.md' ),
				'utf8'
			)
		).toBe( initialChangelog );
		expect( existsSync( getRecordPath() ) ).toBe( false );
		expect( git( 'rev-parse', '--is-shallow-repository' ) ).toBe( 'true' );
		expect( prepare( [ 'next' ] ) ).toEqual( dryRun );
		expect( git( 'show', 'HEAD:packages/a-first/CHANGELOG.md' ) ).toContain(
			'## 1.0.1-next.0 (2026-12-09)'
		);
	} );

	it( 'keeps the checkout intact when existing lightweight tags collide', () => {
		write( 'packages/a-first/CHANGELOG.md', initialChangelog );
		write( 'packages/z-last/CHANGELOG.md', initialChangelog );
		commit();
		git( 'tag', '@fixture/a@1.0.1' );
		const refs = git( 'show-ref' );
		const result = run( [ 'bugfix' ] );
		expect( result.status ).toBe( 1 );
		expect( result.stderr ).toContain( 'refs/tags/@fixture/a@1.0.1' );
		expect( result.stdout ).toBe( '' );
		expect( git( 'show-ref' ) ).toBe( refs );
		expect( git( 'status', '--porcelain' ) ).toBe( '' );
		expect( existsSync( getRecordPath() ) ).toBe( false );
	} );

	it( 'skips changelogs for WordPress and reuses the record on a repeated no-op', () => {
		git( 'switch', '--quiet', '--create', 'wp/7.2' );
		const result = prepare( [ 'wp', '--wp-version', '7.2' ] );
		expect( result ).toMatchObject( {
			npmReleaseBranch: 'wp/7.2',
			distTag: 'wp-7.2',
			pluginReleaseBranch: null,
			changelogCommit: null,
			publishCommit: null,
			packages: [],
		} );
		expect( git( 'rev-parse', 'HEAD' ) ).toBe( baseline );
		expect( prepare( [ 'wp', '--wp-version', '7.2' ] ) ).toEqual( result );
		expect( readdirSync( getRecordPath() ) ).toHaveLength( 1 );
	} );

	it( 'refuses a detached HEAD in both modes', () => {
		git( 'checkout', '--quiet', '--detach' );
		for ( const args of [ [ 'bugfix', '--dry-run' ], [ 'bugfix' ] ] ) {
			const result = run( args );
			expect( result.status ).toBe( 1 );
			expect( result.stderr ).toContain( 'Check out a local branch' );
			expect( result.stdout ).toBe( '' );
		}
		expect( git( 'rev-parse', 'HEAD' ) ).toBe( baseline );
		expect( existsSync( getRecordPath() ) ).toBe( false );
	} );

	it( 'refuses an input that does not descend from the release branch', () => {
		write( 'packages/a-first/CHANGELOG.md', initialChangelog );
		git( 'switch', '--quiet', '--create', 'wp/7.2' );
		const input = commit();
		const refs = git( 'show-ref' );
		const route = [ 'wp', '--wp-version', '6.9' ];
		const missing = run( [ ...route, '--dry-run' ] );
		expect( missing.status ).toBe( 1 );
		expect( missing.stderr ).toContain(
			'The wp/6.9 release branch has no local or remote-tracking ref.'
		);
		const unrelated = git(
			'commit-tree',
			'-p',
			baseline,
			'-m',
			'wp/6.9',
			`${ baseline }^{tree}`
		);
		git( 'update-ref', 'refs/remotes/origin/wp/6.9', unrelated );
		for ( const args of [ [ ...route, '--dry-run' ], route ] ) {
			const result = run( args );
			expect( result.status ).toBe( 1 );
			expect( result.stderr ).toContain(
				'refs/heads/wp/7.2 does not descend from refs/remotes/origin/wp/6.9.'
			);
		}
		git( 'update-ref', '-d', 'refs/remotes/origin/wp/6.9' );
		expect( git( 'show-ref' ) ).toBe( refs );
		expect( git( 'rev-parse', 'HEAD' ) ).toBe( input );
		expect( existsSync( getRecordPath() ) ).toBe( false );
	} );

	it( 'prepares a working branch that descends from the remote-tracking release branch', () => {
		git( 'update-ref', 'refs/remotes/origin/wp/6.9', baseline );
		git( 'switch', '--quiet', '--create', 'fix/wp-6.9' );
		write( 'packages/a-first/index.js', 'export const fixture = true;\n' );
		const input = commit();
		const result = prepare( [ 'wp', '--wp-version', '6.9' ] );
		expect( result ).toMatchObject( {
			npmReleaseBranch: 'wp/6.9',
			distTag: 'wp-6.9',
			inputRef: 'refs/heads/fix/wp-6.9',
			inputCommit: input,
			publishCommit: git( 'rev-parse', 'refs/heads/fix/wp-6.9' ),
			packages: [ { name: '@fixture/z', version: '1.0.1' } ],
		} );
		expect( git( 'rev-parse', 'refs/remotes/origin/wp/6.9' ) ).toBe(
			baseline
		);
	} );

	it.each( [
		[ 'next', 'wp/next', [ '--legacy-peer-deps' ] ],
		[ 'latest', 'wp/latest', [] ],
		[ 'bugfix', 'wp/latest', [] ],
		[ 'wp', 'wp/7.2', [] ],
	] )(
		'records the npm install flags for %s',
		( route, branch, installArgs ) => {
			write( 'packages/a-first/CHANGELOG.md', initialChangelog );
			commit();
			git( 'switch', '--quiet', '--force-create', branch );
			const args =
				route === 'wp' ? [ 'wp', '--wp-version', '7.2' ] : [ route ];
			expect( prepare( [ ...args, '--dry-run' ] ).installArgs ).toEqual(
				installArgs
			);
		}
	);

	function withNpm( script: string ) {
		write( 'packages/a-first/CHANGELOG.md', initialChangelog );
		write( 'package-lock.json', '{"lockfileVersion":3,"packages":{}}' );
		commit();
		writeFileSync(
			join( directory, 'npm' ),
			'#!/bin/sh\n' + script + '\n',
			{
				mode: 0o755,
			}
		);
		return {
			PATH: directory + delimiter + process.env.PATH,
			TMPDIR: directory,
			PUBLISH_CHECKOUT: checkout,
		};
	}

	it.skipIf( process.platform === 'win32' )(
		'refuses to install versions when a fetch restores the release baseline',
		() => {
			const env = withNpm(
				'git -C "$PUBLISH_CHECKOUT" fetch --quiet origin --tags'
			);
			git( 'tag', '-d', '@fixture/z@1.0.0' );
			const input = git( 'rev-parse', 'HEAD' );
			const result = run( [ 'bugfix' ], env );
			expect( result.status ).toBe( 1 );
			expect( result.stderr ).toContain( 'stale' );
			expect( git( 'rev-parse', 'HEAD' ) ).toBe( input );
			expect( git( 'status', '--porcelain' ) ).toBe( '' );
			expect( git( 'tag' ) ).toBe( '@fixture/z@1.0.0' );
			expect( readdirSync( getRecordPath() ) ).toEqual( [] );
		}
	);

	it.skipIf( process.platform === 'win32' )(
		'refuses to advance a different branch at the same commit',
		() => {
			const env = withNpm(
				'git -C "$PUBLISH_CHECKOUT" switch --quiet -c unrelated'
			);
			const input = git( 'rev-parse', 'HEAD' );
			const result = run( [ 'bugfix' ], env );
			expect( result.status ).toBe( 1 );
			expect( result.stderr ).toContain( 'checkout changed' );
			expect( git( 'branch', '--show-current' ) ).toBe( 'unrelated' );
			expect( git( 'rev-parse', 'HEAD' ) ).toBe( input );
			expect( git( 'status', '--porcelain' ) ).toBe( '' );
			expect( git( 'tag' ) ).toBe( '@fixture/z@1.0.0' );
		}
	);

	it.skipIf( process.platform === 'win32' )(
		'restores the checkout and removes the pending record when a release tag appears during npm',
		() => {
			const env = withNpm(
				'git -C "$PUBLISH_CHECKOUT" tag @fixture/z@1.0.1'
			);
			const input = git( 'rev-parse', 'HEAD' );
			const result = run( [ 'bugfix' ], env );
			expect( result.status ).toBe( 1 );
			expect( result.stderr ).toContain( 'refs/tags/@fixture/z@1.0.1' );
			expect( git( 'rev-parse', 'HEAD' ) ).toBe( input );
			expect( git( 'status', '--porcelain' ) ).toBe( '' );
			expect(
				git( 'cat-file', '-t', 'refs/tags/@fixture/z@1.0.1' )
			).toBe( 'commit' );
			expect( existsSync( getRecordPath() + '.lock' ) ).toBe( false );
			expect( readdirSync( getRecordPath() ) ).toEqual( [] );
		}
	);

	// Runs each Git command, then exits 1 after any command that includes `subcommand`.
	function withGitFailure( subcommand: string ) {
		write( 'packages/a-first/CHANGELOG.md', initialChangelog );
		commit();
		const bin = join( directory, 'bin' );
		mkdirSync( bin );
		writeFileSync(
			join( bin, 'git' ),
			[
				'#!/bin/sh',
				'PATH="${PATH#*:}"',
				'git "$@" || exit',
				`case " $* " in *" ${ subcommand } "*) exit 1 ;; esac`,
				'',
			].join( '\n' ),
			{ mode: 0o755 }
		);
		return { PATH: bin + delimiter + process.env.PATH };
	}

	it.skipIf( process.platform === 'win32' )(
		'keeps the version commit and the pending record when the ref update fails after it commits',
		() => {
			const env = withGitFailure( 'update-ref' );
			const input = git( 'rev-parse', 'HEAD' );
			const result = run( [ 'bugfix' ], env );
			const pending = getRecordPath() + '.lock';
			expect( result.status ).toBe( 1 );
			expect( result.stderr ).toContain(
				'refs/heads/wp/latest is at the version commit'
			);
			expect( result.stderr ).toContain( pending );
			expect(
				JSON.parse( readFileSync( pending, 'utf8' ) )
			).toMatchObject( {
				inputCommit: input,
				publishCommit: git( 'rev-parse', 'HEAD' ),
			} );
			expect( git( 'status', '--porcelain' ) ).toBe( '' );
			expect( git( 'tag', '--points-at', 'HEAD' ) ).toBe(
				'@fixture/z@1.0.1'
			);
			expect( readdirSync( getRecordPath() ) ).toEqual( [] );
		}
	);

	it.skipIf( process.platform === 'win32' )(
		'rolls back a failed tree update and keeps the pending record when the rollback fails',
		() => {
			const env = withGitFailure( 'read-tree' );
			const input = git( 'rev-parse', 'HEAD' );
			const refs = git( 'show-ref' );
			const result = run( [ 'bugfix' ], env );
			const pending = getRecordPath() + '.lock';
			expect( result.status ).toBe( 1 );
			expect( result.stderr ).toContain(
				`could not be restored to ${ input }`
			);
			expect( result.stderr ).toContain( pending );
			expect(
				JSON.parse( readFileSync( pending, 'utf8' ) )
			).toMatchObject( { inputCommit: input } );
			expect( git( 'show-ref' ) ).toBe( refs );
			expect( git( 'status', '--porcelain' ) ).toBe( '' );
		}
	);

	it( 'refuses to start while a pending record exists', () => {
		write( 'packages/a-first/CHANGELOG.md', initialChangelog );
		const input = commit();
		const pending = getRecordPath() + '.lock';
		writeFileSync( pending, '{}\n' );
		const result = run( [ 'bugfix' ] );
		expect( result.status ).toBe( 1 );
		expect( result.stderr ).toContain(
			`The pending release record is at ${ pending }.`
		);
		expect( readFileSync( pending, 'utf8' ) ).toBe( '{}\n' );
		expect( existsSync( getRecordPath() ) ).toBe( false );
		expect( git( 'rev-parse', 'HEAD' ) ).toBe( input );
	} );

	it.skipIf( process.platform === 'win32' )(
		'allows a retry after npm preparation is interrupted',
		() => {
			const env = withNpm( 'kill -TERM "$PPID"' );
			const refs = git( 'show-ref' );
			const result = run( [ 'bugfix' ], env );
			expect( result.signal ).toBe( 'SIGTERM' );
			expect( git( 'show-ref' ) ).toBe( refs );
			expect( existsSync( getRecordPath() ) ).toBe( false );
			expect(
				readdirSync( directory ).filter( ( name ) =>
					name.startsWith( 'prepare-versions-' )
				)
			).toEqual( [] );
			expect( prepare( [ 'bugfix' ] ).publishCommit ).toBe(
				git( 'rev-parse', 'HEAD' )
			);
		}
	);

	it( 'installs versions when the index has stale stat data for an unchanged file', () => {
		write( 'packages/a-first/CHANGELOG.md', initialChangelog );
		commit();
		const future = new Date( Date.now() + 60_000 );
		utimesSync(
			join( checkout, 'packages/a-first/package.json' ),
			future,
			future
		);
		expect( git( 'diff-files', '--name-only' ) ).toBe(
			'packages/a-first/package.json'
		);
		const result = prepare( [ 'bugfix' ] );
		expect( result.publishCommit ).toBe( git( 'rev-parse', 'HEAD' ) );
		expect( git( 'status', '--porcelain' ) ).toBe( '' );
	} );

	it( 'rejects a dirty checkout in normal mode', () => {
		write( 'untracked', 'fixture\n' );
		const result = run( [ 'bugfix' ] );
		expect( result.status ).toBe( 1 );
		expect( result.stderr ).toContain( 'requires a clean checkout' );
		expect( existsSync( getRecordPath() ) ).toBe( false );
	} );

	it( 'uses the explicit plugin branch and prepares without running configured Git hooks', () => {
		write( 'packages/a-first/CHANGELOG.md', initialChangelog );
		commit();
		write( '.git/release-hooks/pre-commit', '#!/bin/sh\nexit 1\n', 0o755 );
		write(
			'.git/release-hooks/reference-transaction',
			'#!/bin/sh\nexit 1\n',
			0o755
		);
		git(
			'config',
			'core.hooksPath',
			join( checkout, '.git/release-hooks' )
		);
		const result = prepare( [
			'latest',
			'--plugin-release-branch',
			'release/23.9',
		] );
		expect( result.pluginReleaseBranch ).toBe( 'release/23.9' );
		expect( result.packages ).toMatchObject( [
			{ name: '@fixture/z', version: '1.0.1' },
		] );
	} );
} );
