import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
	backport,
	clearRemoteRelease,
	gitIn,
	publishGit,
	readLocalRelease,
	saveRemoteRelease,
} from '../lib/release-publication-git.mts';
import type { Archive } from '../lib/release-publication-registry.mts';
import {
	matchArchives,
	orderUploads,
	verifyArchive,
} from '../lib/release-publication-registry.mts';
import { planPackageVersions } from '../version-plan.mts';

const cli = fileURLToPath(
	new URL( '../publish-packages.mts', import.meta.url )
);
const exec = promisify( execFile );
const names = [ '@fixture/a', '@fixture/b', '@fixture/c' ];
const tags = [ '@fixture/a@1.0.1', '@fixture/b@1.0.1' ];
const prefix = 'refs/npm-release/wp-next';
const previousHead = '1'.repeat( 40 );
// Records each publisher wait in RELEASE_TEST_WAITS and returns at once.
const skipWaitsPreload = `
const timers = require( 'node:timers/promises' );
timers.setTimeout = async ( delay, value ) => {
	require( 'node:fs' ).appendFileSync( process.env.RELEASE_TEST_WAITS, delay + '\\n' );
	return value;
};
require( 'node:module' ).syncBuiltinESMExports();
`;

// Returns a Node module URL that sets the clock to `time` and keeps it running.
function clockAt( time: string ) {
	const module = `
		const RealDate = Date;
		const now = RealDate.now;
		const offset = RealDate.parse( ${ JSON.stringify( time ) } ) - now();
		RealDate.now = () => now() + offset;
		globalThis.Date = new Proxy( RealDate, {
			construct: ( target, args, newTarget ) =>
				Reflect.construct(
					target,
					args.length ? args : [ RealDate.now() ],
					newTarget
				),
		} );
	`;
	return `data:text/javascript,${ encodeURIComponent( module ) }`;
}

type Manifest = { name: string; version: string; gitHead: string };
type Packument = {
	name: string;
	access?: string | null;
	versions: Record< string, Manifest >;
	'dist-tags': Record< string, string >;
};

describe( 'npm upload order', () => {
	function order(
		manifests: Record< string, Partial< Archive[ 'manifest' ] > >
	) {
		const pending = Object.keys( manifests ).map( ( name ) => ( {
			name,
			version: '1.0.0',
			directory: `packages/${ name }`,
		} ) );
		const archives = pending.map( ( { name, version } ) => ( {
			name,
			version,
			path: `/${ name }.tgz`,
			integrity: 'sha512-' + 'A'.repeat( 86 ) + '==',
			manifest: { name, version, ...manifests[ name ] },
		} ) );
		return orderUploads( pending, matchArchives( pending, archives ) ).map(
			( pkg ) => pkg.name
		);
	}

	it( 'publishes transitive dependencies first and keeps ready packages in order', () => {
		expect(
			order( {
				a: { dependencies: { b: '^1.0.0' } },
				b: { peerDependencies: { c: '^1.0.0' } },
				d: {},
				c: {},
			} )
		).toEqual( [ 'd', 'c', 'b', 'a' ] );
	} );

	it( 'ignores optional dependencies and versions outside the required range', () => {
		expect(
			order( {
				a: {
					dependencies: { b: '^1.0.0', c: '^2.0.0' },
					optionalDependencies: { b: '^1.0.0' },
					peerDependencies: { d: '^1.0.0' },
					peerDependenciesMeta: { d: { optional: true } },
				},
				b: {},
				c: {},
				d: {},
			} )
		).toEqual( [ 'a', 'b', 'c', 'd' ] );
	} );

	it( 'rejects a cycle before publishing any package', () => {
		expect( () =>
			order( {
				a: {},
				b: { dependencies: { c: '^1.0.0' } },
				c: { dependencies: { b: '^1.0.0' } },
			} )
		).toThrow( 'dependency cycle' );
	} );
} );

describe( 'publish-packages command', () => {
	it( 'runs when its path includes a symbolic link', async () => {
		const directory = mkdtempSync(
			join( tmpdir(), 'publish-packages-link-' )
		);
		try {
			const link = join( directory, 'release' );
			symlinkSync( dirname( cli ), link, 'dir' );
			const { stdout } = await exec( process.execPath, [
				join( link, basename( cli ) ),
				'--help',
			] );
			expect( stdout ).toContain(
				'Usage: node tools/release/publish-packages.mts'
			);
		} finally {
			rmSync( directory, { recursive: true, force: true } );
		}
	} );
} );

describe( 'npm publication and recovery', () => {
	let directory: string;
	let checkout: string;
	let remote: string;
	let baseline: string;
	let prepared: string;
	let recordFile: string;
	let hooks: string;
	let registry: string;
	let published: Record< string, Packument >;
	let uploads: string[];
	let reads: string[];
	let lostResponse: boolean;
	let hideOnce: { name: string; onRead?: () => void } | undefined;
	let hidden: string | undefined;
	let skipWaits: boolean;
	let failedLookup: string | undefined;
	let unavailableOnce: string | undefined;
	let server: ReturnType< typeof createServer >;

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
	function file( path: string, contents: string | object ) {
		const destination = join( checkout, path );
		mkdirSync( dirname( destination ), { recursive: true } );
		writeFileSync(
			destination,
			typeof contents === 'string'
				? contents
				: JSON.stringify( contents ) + '\n'
		);
	}
	function writePackage( name: string, version: string ) {
		file( `packages/${ name.at( -1 ) }/package.json`, {
			name,
			version,
			publishConfig: { access: 'public' },
			scripts: {
				publish: `node -e "require('node:fs').appendFileSync(process.env.RELEASE_TEST_HOOKS, '${ name }\\n')"`,
			},
		} );
	}
	function seed(
		name: string,
		version: string,
		gitHead: string,
		tagged = version
	) {
		published[ name ] = {
			name,
			versions: { [ version ]: { name, version, gitHead } },
			'dist-tags': { next: tagged },
		};
	}
	function pushLerna( packageTags = tags ) {
		git(
			'push',
			'--no-follow-tags',
			'origin',
			`${ prepared }:${ prefix }/commit`,
			`${ prepared }:${ prefix }/release-type/next`,
			`${ prepared }:${ prefix }/plugin-release-branch/trunk`,
			...packageTags.map(
				( tag ) => `refs/tags/${ tag }:${ prefix }/tags/${ tag }`
			)
		);
	}
	function fresh() {
		const target = join( directory, 'fresh' );
		gitAt(
			directory,
			'clone',
			'--quiet',
			'--branch',
			'wp/next',
			'--depth=1',
			`file://${ remote }`,
			target
		);
		return target;
	}
	async function invoke( args: string[] ) {
		const env = Object.fromEntries(
			Object.entries( process.env ).filter(
				( [ key ] ) => ! /^npm_config_|^GIT_/i.test( key )
			)
		);
		const node = skipWaits
			? [ '--require', join( directory, 'skip-waits.cjs' ) ]
			: [];
		return exec( process.execPath, [ ...node, ...args ], {
			env: {
				...env,
				TMPDIR: directory,
				RELEASE_TEST_HOOKS: hooks,
				RELEASE_TEST_WAITS: join( directory, 'waits.log' ),
				npm_config_userconfig: join( directory, 'npmrc' ),
				npm_config_globalconfig: join( directory, 'global-npmrc' ),
				npm_config_cache: join( directory, 'cache' ),
				npm_config_registry: registry,
				npm_config_update_notifier: 'false',
				npm_config_fetch_retry_mintimeout: '10',
				npm_config_fetch_retry_maxtimeout: '100',
			},
		} );
	}
	function run( cwd: string, ...args: string[] ) {
		return runRoute( 'next', cwd, ...args );
	}
	function runRoute( route: string, cwd: string, ...args: string[] ) {
		return invoke( [ cli, cwd, route, ...args ] );
	}
	function runNext( cwd: string, ...args: string[] ) {
		return invoke( [
			join( dirname( cli ), 'cli.js' ),
			'npm-next',
			'--ci',
			'--repository-path',
			cwd,
			...args,
		] );
	}
	function runNextAt( time: string, cwd: string ) {
		return invoke( [
			'--import',
			clockAt( time ),
			join( dirname( cli ), 'cli.js' ),
			'npm-next',
			'--ci',
			'--repository-path',
			cwd,
		] );
	}
	function pushTrunk( path: string ) {
		file( path, 'export default 1;\n' );
		git( 'add', '.' );
		git( 'commit', '--quiet', '-m', `Change ${ path } on trunk` );
		git( 'push', '--no-follow-tags', 'origin', 'HEAD:refs/heads/trunk' );
	}
	function publishingCheckout() {
		const target = join( directory, 'workflow' );
		gitAt(
			directory,
			'clone',
			'--quiet',
			'--no-single-branch',
			'--branch',
			'trunk',
			'--depth=1',
			`file://${ remote }`,
			target
		);
		gitAt( target, 'config', 'user.name', 'Fixture' );
		gitAt( target, 'config', 'user.email', 'fixture@example.test' );
		gitAt( target, 'config', 'push.followTags', 'false' );
		return target;
	}
	function scratch() {
		return git( 'ls-remote', '--refs', 'origin', `${ prefix }/*` );
	}
	function waits() {
		const log = join( directory, 'waits.log' );
		return existsSync( log )
			? readFileSync( log, 'utf8' ).trimEnd().split( '\n' ).map( Number )
			: [];
	}
	function checkPublic() {
		expect( gitAt( remote, 'rev-parse', 'refs/heads/wp/next' ) ).toBe(
			prepared
		);
		for ( const tag of tags ) {
			expect(
				gitAt( remote, 'rev-parse', `refs/tags/${ tag }^{}` )
			).toBe( prepared );
		}
		expect( scratch() ).toBe( '' );
	}

	beforeEach( async () => {
		directory = mkdtempSync( join( tmpdir(), 'publish-packages-test-' ) );
		checkout = join( directory, 'checkout' );
		remote = join( directory, 'remote.git' );
		recordFile = join( directory, 'prepare.json' );
		hooks = join( directory, 'hooks.log' );
		published = {};
		uploads = [];
		reads = [];
		lostResponse = false;
		hideOnce = undefined;
		hidden = undefined;
		skipWaits = false;
		failedLookup = undefined;
		unavailableOnce = undefined;
		server = createServer( async ( request, response ) => {
			const path = decodeURIComponent(
				new URL( request.url!, 'http://127.0.0.1' ).pathname
			);
			const name = path.slice( 1 );
			const send = ( status: number, value: object ) => {
				response.writeHead( status, {
					'Content-Type': 'application/json',
				} );
				response.end( JSON.stringify( value ) );
			};
			if (
				( path === '/-/whoami' || request.method === 'PUT' ) &&
				request.headers.authorization !== 'Bearer fixture'
			) {
				send( 401, { error: 'Expected the fixture token' } );
			} else if ( path === '/-/whoami' ) {
				send( 200, { username: 'test' } );
			} else if ( request.method === 'GET' ) {
				reads.push( name );
				if ( name === failedLookup ) {
					send( 500, { error: 'Lookup failed' } );
				} else if ( published[ name ] && unavailableOnce === name ) {
					unavailableOnce = undefined;
					send( 503, { error: 'Service unavailable' } );
				} else if ( published[ name ] && hidden === name ) {
					send( 404, { error: 'Not visible yet' } );
				} else if ( published[ name ] && hideOnce?.name === name ) {
					hideOnce.onRead?.();
					hideOnce = undefined;
					send( 404, { error: 'Not visible yet' } );
				} else if ( published[ name ] ) {
					send( 200, published[ name ] );
				} else {
					send( 404, { error: 'Not found' } );
				}
			} else if ( request.method === 'PUT' ) {
				const packument: Packument = JSON.parse(
					await text( request )
				);
				const [ version ] = Object.keys( packument.versions );
				uploads.push( `${ name }@${ version }` );
				if ( published[ name ]?.versions[ version ] ) {
					send( 409, { error: 'Version already exists' } );
					return;
				}
				published[ name ] = packument;
				if ( lostResponse ) {
					lostResponse = false;
					request.socket.destroy();
				} else {
					send( 201, { ok: true } );
				}
			} else {
				send( 405, { error: 'Method not allowed' } );
			}
		} );
		await new Promise< void >( ( resolve, reject ) => {
			server.once( 'error', reject );
			server.listen( 0, '127.0.0.1', resolve );
		} );
		const { port } = server.address() as AddressInfo;
		registry = `http://127.0.0.1:${ port }/`;
		writeFileSync(
			join( directory, 'npmrc' ),
			`//127.0.0.1:${ port }/:_authToken=fixture\n`
		);
		writeFileSync( join( directory, 'global-npmrc' ), '' );
		writeFileSync( join( directory, 'skip-waits.cjs' ), skipWaitsPreload );
		gitAt(
			directory,
			'init',
			'--quiet',
			'--initial-branch=wp/next',
			checkout
		);
		git( 'config', 'user.name', 'Fixture' );
		git( 'config', 'user.email', 'fixture@example.test' );
		git( 'config', 'commit.gpgSign', 'false' );
		git( 'config', 'tag.gpgSign', 'false' );
		file( 'package.json', {
			name: 'fixture',
			version: '1.0.0',
			private: true,
			scripts: {
				preinstall: `node -e "require('node:fs').appendFileSync(process.env.RELEASE_TEST_HOOKS, 'ci legacy-peer-deps=' + process.env.npm_config_legacy_peer_deps + '\\n')"`,
				postpublish: `node -e "require('node:fs').appendFileSync(process.env.RELEASE_TEST_HOOKS, 'root\\n')"`,
			},
		} );
		file( 'package-lock.json', {
			name: 'fixture',
			version: '1.0.0',
			lockfileVersion: 3,
			requires: true,
			packages: { '': { name: 'fixture', version: '1.0.0' } },
		} );
		file( 'lerna.json', {
			version: 'independent',
			packages: [ 'packages/*' ],
		} );
		file( '.npmrc', 'allow-file = none\n' );
		file( 'LICENSE', 'Test license\n' );
		for ( const name of names ) {
			writePackage( name, '1.0.0' );
		}
		git( 'add', '.' );
		git( 'commit', '--quiet', '-m', 'Input' );
		baseline = git( 'rev-parse', 'HEAD' );
		gitAt( directory, 'clone', '--quiet', '--bare', checkout, remote );
		git( 'remote', 'add', 'origin', remote );
		for ( const name of names.slice( 0, 2 ) ) {
			writePackage( name, '1.0.1' );
		}
		git( 'add', '.' );
		git(
			'commit',
			'--quiet',
			'-m',
			'chore(release): publish',
			'-m',
			tags.map( ( tag ) => ` - ${ tag }` ).join( '\n' )
		);
		prepared = git( 'rev-parse', 'HEAD' );
		for ( const tag of tags ) {
			git( 'tag', '--annotate', '--message', tag, tag );
		}
		writeFileSync(
			recordFile,
			JSON.stringify( {
				releaseType: 'next',
				npmReleaseBranch: 'wp/next',
				distTag: 'next',
				pluginReleaseBranch: 'trunk',
				installArgs: [ '--legacy-peer-deps' ],
				inputCommit: baseline,
				changelogCommit: null,
				changelogTree: null,
				publishCommit: prepared,
				publishTree: git( 'rev-parse', 'HEAD^{tree}' ),
				packages: names.slice( 0, 2 ).map( ( name, index ) => ( {
					name,
					version: '1.0.1',
					tag: tags[ index ],
				} ) ),
			} )
		);
	} );

	afterEach( async () => {
		if ( server?.listening ) {
			await new Promise< void >( ( resolve ) =>
				server.close( () => resolve() )
			);
		}
		rmSync( directory, { recursive: true, force: true } );
	} );

	it( 'publishes npm-next from trunk without Lerna and verifies the release tags', async () => {
		file( 'packages/a/index.js', 'export default 1;\n' );
		git( 'add', '.' );
		git( 'commit', '--quiet', '-m', 'Change on trunk' );
		git( 'push', 'origin', 'HEAD:refs/heads/trunk' );
		const target = join( directory, 'workflow' );
		gitAt(
			directory,
			'clone',
			'--quiet',
			'--no-single-branch',
			'--branch',
			'trunk',
			'--depth=1',
			`file://${ remote }`,
			target
		);
		gitAt( target, 'config', 'user.name', 'Fixture' );
		gitAt( target, 'config', 'user.email', 'fixture@example.test' );
		await runNext( target, '--semver', 'minor' );
		const commit = gitAt( remote, 'rev-parse', 'refs/heads/wp/next' );
		expect(
			gitAt( remote, 'show', `${ commit }:packages/a/index.js` )
		).toBe( 'export default 1;' );
		expect( uploads ).toHaveLength( names.length );
		for ( const name of names ) {
			const version = published[ name ][ 'dist-tags' ].next;
			expect( version ).toMatch( /^1\.1\.0-next\.v\.\d{12}\.0$/ );
			expect( published[ name ].versions[ version ].gitHead ).toBe(
				commit
			);
			expect(
				gitAt(
					remote,
					'rev-parse',
					`refs/tags/${ name }@${ version }^{}`
				)
			).toBe( commit );
		}
		expect( scratch() ).toBe( '' );
	}, 60_000 );

	it( 'resumes npm-next from Lerna refs without syncing trunk again', async () => {
		pushLerna();
		seed( names[ 0 ], '1.0.1', prepared );
		await runNext( fresh() );
		expect( uploads ).toEqual( [ tags[ 1 ] ] );
		checkPublic();
	}, 45_000 );

	it( 'preserves incomplete npm-next refs for manual recovery', async () => {
		git( 'push', 'origin', `${ prepared }:${ prefix }/release-type/next` );
		const before = scratch();
		await expect( runNext( fresh() ) ).rejects.toThrow(
			'Incomplete or different release route'
		);
		expect( scratch() ).toBe( before );
		expect( reads ).toEqual( [] );
		expect( uploads ).toEqual( [] );
	} );

	it( 'reruns npm-next in the same checkout without pushing the version commit of a failed run', async () => {
		pushTrunk( 'packages/a/index.js' );
		const target = publishingCheckout();
		failedLookup = names[ 0 ];
		await expect(
			runNextAt( '2026-01-01T00:00:00Z', target )
		).rejects.toThrow( 'E500' );
		failedLookup = undefined;
		const unpublished = gitAt(
			target,
			'for-each-ref',
			'--format=%(*objectname)',
			`refs/tags/${ names[ 0 ] }@*`
		);
		expect( gitAt( target, 'log', '-1', '--format=%s', unpublished ) ).toBe(
			'chore(release): publish'
		);
		const synced = gitAt( remote, 'rev-parse', 'refs/heads/wp/next' );

		await expect(
			runNextAt( '2026-01-01T00:00:00Z', target )
		).rejects.toThrow( 'Release tags already exist' );
		expect( gitAt( remote, 'rev-parse', 'refs/heads/wp/next' ) ).toBe(
			synced
		);
		expect( gitAt( remote, 'tag' ) ).toBe( '' );

		await runNextAt( '2026-01-01T00:01:00Z', target );
		const commit = gitAt( remote, 'rev-parse', 'refs/heads/wp/next' );
		expect(
			gitAt( remote, 'rev-list', commit ).split( '\n' )
		).not.toContain( unpublished );
		expect( uploads ).toHaveLength( names.length );
		for ( const name of names ) {
			const version = published[ name ][ 'dist-tags' ].next;
			expect( version ).toMatch( /-next\.v\.202601010001\.0$/ );
			expect( published[ name ].versions[ version ].gitHead ).toBe(
				commit
			);
		}
		expect( scratch() ).toBe( '' );
	}, 90_000 );

	it( 'publishes npm-next twice from the same checkout', async () => {
		pushTrunk( 'packages/a/index.js' );
		const target = publishingCheckout();
		await runNextAt( '2026-01-01T00:00:00Z', target );
		const first = gitAt( remote, 'rev-parse', 'refs/heads/wp/next' );
		pushTrunk( 'packages/b/index.js' );
		await runNextAt( '2026-01-01T00:01:00Z', target );
		const second = gitAt( remote, 'rev-parse', 'refs/heads/wp/next' );
		expect( gitAt( remote, 'rev-list', second ).split( '\n' ) ).toContain(
			first
		);
		expect(
			gitAt( remote, 'show', `${ second }:packages/b/index.js` )
		).toBe( 'export default 1;' );
		const version = published[ names[ 1 ] ][ 'dist-tags' ].next;
		expect( version ).toMatch( /-next\.v\.202601010001\.0$/ );
		expect( published[ names[ 1 ] ].versions[ version ].gitHead ).toBe(
			second
		);
		expect( scratch() ).toBe( '' );
	}, 90_000 );

	it( 'resumes a partial Lerna release from a shallow checkout and verifies a lost upload response', async () => {
		pushLerna();
		seed( names[ 0 ], '1.0.1', prepared );
		seed( names[ 1 ], '1.0.0', previousHead );
		lostResponse = true;
		const { stdout } = await run( fresh() );
		expect( JSON.parse( stdout ) ).toEqual( {
			status: 'published',
			commit: prepared,
		} );
		expect( uploads ).toEqual( [ tags[ 1 ] ] );
		expect( published[ names[ 1 ] ].versions[ '1.0.1' ].gitHead ).toBe(
			prepared
		);
		expect( published[ names[ 1 ] ][ 'dist-tags' ].next ).toBe( '1.0.1' );
		expect( published[ names[ 1 ] ].access ).toBe( 'public' );
		expect( readFileSync( hooks, 'utf8' ) ).toBe(
			`ci legacy-peer-deps=true\n${ names[ 1 ] }\nroot\n`
		);
		expect(
			readdirSync( directory ).filter( ( name ) =>
				name.startsWith( 'publish-packages-' )
			)
		).toEqual( [] );
		checkPublic();
	}, 45_000 );

	it( 'persists a replacement record before uploads and resumes after the Git branch push is rejected', async () => {
		const hook = join( remote, 'hooks', 'pre-receive' );
		writeFileSync(
			hook,
			'#!/bin/sh\nwhile read -r old new ref; do\n  test "$ref" != refs/heads/wp/next || exit 1\ndone\n',
			{ mode: 0o755 }
		);
		await expect( run( checkout, '--record', recordFile ) ).rejects.toThrow(
			'git push failed'
		);
		expect( scratch() ).toContain(
			`${ prefix }/replacement/legacy-peer-deps`
		);
		expect( uploads ).toEqual( tags );
		rmSync( hook );
		await run( fresh() );
		expect( uploads ).toEqual( tags );
		checkPublic();
	}, 60_000 );

	it.each( [
		[ [ '--legacy-peer-deps' ], 'true' ],
		[ [], 'undefined' ],
	] )(
		'installs with the recorded npm flags %j',
		async ( installArgs, legacyPeerDeps ) => {
			const record = JSON.parse( readFileSync( recordFile, 'utf8' ) );
			writeFileSync(
				recordFile,
				JSON.stringify( { ...record, installArgs } )
			);
			await run( checkout, '--record', recordFile );
			expect( readFileSync( hooks, 'utf8' ) ).toBe(
				`ci legacy-peer-deps=${ legacyPeerDeps }\n${ names[ 0 ] }\n${ names[ 1 ] }\nroot\n`
			);
			checkPublic();
		},
		45_000
	);

	it( 'publishes missing dependencies before consumers on resume', async () => {
		const version = '1.0.2';
		const releaseTags = names.map( ( name ) => `${ name }@${ version }` );
		file( 'packages/a/package.json', {
			name: names[ 0 ],
			version,
			dependencies: { [ names[ 1 ] ]: 'file:../b' },
		} );
		file( 'packages/b/package.json', {
			name: names[ 1 ],
			version,
			dependencies: { [ names[ 2 ] ]: 'file:../c' },
		} );
		writePackage( names[ 2 ], version );
		git(
			'commit',
			'--quiet',
			'-am',
			'chore(release): publish',
			'-m',
			releaseTags.map( ( tag ) => ` - ${ tag }` ).join( '\n' )
		);
		prepared = git( 'rev-parse', 'HEAD' );
		for ( const tag of releaseTags ) {
			git( 'tag', '--annotate', '--message', tag, tag );
		}
		pushLerna( releaseTags );
		seed( names[ 2 ], version, prepared );

		await run( fresh() );
		expect( uploads ).toEqual( [ releaseTags[ 1 ], releaseTags[ 0 ] ] );
	}, 45_000 );

	it( 'does not upload the first archive when the second lacks its declared executable', async () => {
		const releaseTags = names
			.slice( 0, 2 )
			.map( ( name ) => `${ name }@1.0.2` );
		writePackage( names[ 0 ], '1.0.2' );
		file( 'packages/b/package.json', {
			name: names[ 1 ],
			version: '1.0.2',
			bin: { example: 'missing.js' },
		} );
		git(
			'commit',
			'--quiet',
			'-am',
			'chore(release): publish',
			'-m',
			releaseTags.map( ( tag ) => ` - ${ tag }` ).join( '\n' )
		);
		prepared = git( 'rev-parse', 'HEAD' );
		for ( const tag of releaseTags ) {
			git( 'tag', '--annotate', '--message', tag, tag );
		}
		pushLerna( releaseTags );
		await expect( run( fresh() ) ).rejects.toThrow(
			'@fixture/b@1.0.2 needs an executable missing.js'
		);
		expect( uploads ).toEqual( [] );
		expect( scratch() ).toContain( `${ prefix }/commit` );
	}, 45_000 );

	it( 'refuses an incomplete prepared package tag set before any registry lookup', async () => {
		pushLerna( tags.slice( 0, 1 ) );
		await expect( run( fresh() ) ).rejects.toThrow(
			'Prepared tags differ from the package list'
		);
		expect( reads ).toEqual( [] );
		expect( uploads ).toEqual( [] );
	} );

	it.each( [ 'gitHead', 'dist-tag', 'lookup' ] )(
		'stops on a %s conflict before sending any archive',
		async ( conflict ) => {
			pushLerna();
			if ( conflict === 'lookup' ) {
				failedLookup = names[ 1 ];
			} else {
				seed(
					names[ 1 ],
					'1.0.1',
					conflict === 'gitHead' ? previousHead : prepared,
					'1.0.0'
				);
			}
			await expect( run( fresh() ) ).rejects.toThrow(
				conflict === 'lookup' ? 'E500' : conflict
			);
			expect( uploads ).toEqual( [] );
			expect( scratch() ).toContain( `${ prefix }/commit` );
		}
	);

	it( 'rechecks every dist-tag after retrying a missing version', async () => {
		hideOnce = {
			name: names[ 1 ],
			onRead() {
				published[ names[ 0 ] ][ 'dist-tags' ].next = '1.0.2';
			},
		};
		await expect( run( checkout, '--record', recordFile ) ).rejects.toThrow(
			`npm dist-tag next for ${ names[ 0 ] } points to 1.0.2`
		);
		expect( uploads ).toEqual( tags );
		expect( scratch() ).toContain( `${ prefix }/commit` );
		expect( gitAt( remote, 'rev-parse', 'refs/heads/wp/next' ) ).toBe(
			baseline
		);
		expect( gitAt( remote, 'tag' ) ).toBe( '' );
	}, 45_000 );

	it( 'checks the complete release once a missing version appears', async () => {
		hideOnce = { name: names[ 1 ] };
		await run( checkout, '--record', recordFile );
		const [ a, b ] = names;
		expect( reads.slice( -5 ) ).toEqual( [ a, b, b, a, b ] );
		expect( uploads ).toEqual( tags );
		checkPublic();
	}, 45_000 );

	it( 'retries a registry lookup that fails once after the upload', async () => {
		unavailableOnce = names[ 0 ];
		const { stdout } = await run( checkout, '--record', recordFile );
		expect( JSON.parse( stdout ).status ).toBe( 'published' );
		expect( unavailableOnce ).toBeUndefined();
		expect( uploads ).toEqual( tags );
		checkPublic();
	}, 45_000 );

	it( 'waits for a version after a lost reply and finishes in the same run', async () => {
		lostResponse = true;
		hideOnce = { name: names[ 0 ] };
		const { stdout, stderr } = await run(
			checkout,
			'--record',
			recordFile
		);
		expect( stderr ).toContain( `npm may have accepted ${ tags[ 0 ] }` );
		expect( JSON.parse( stdout ).status ).toBe( 'published' );
		expect( uploads ).toEqual( tags );
		checkPublic();
	}, 45_000 );

	it( 'warns about a lost reply and resumes without repeating the upload', async () => {
		lostResponse = true;
		hidden = names[ 0 ];
		skipWaits = true;
		await expect(
			run( checkout, '--record', recordFile )
		).rejects.toMatchObject( {
			stderr: expect.stringContaining(
				`npm may have accepted ${ tags[ 0 ] }`
			),
		} );
		expect( uploads ).toEqual( [ tags[ 0 ] ] );
		expect( scratch() ).toContain( `${ prefix }/commit` );
		expect( waits() ).toEqual( [
			1_000, 2_000, 4_000, 8_000, 16_000, 32_000, 64_000,
		] );

		hidden = undefined;
		await run( fresh() );
		expect( uploads ).toEqual( tags );
		checkPublic();
	}, 60_000 );

	it( 'warns before explicit cancellation when npm still reports a missing version', async () => {
		lostResponse = true;
		hidden = names[ 0 ];
		skipWaits = true;
		await expect(
			run( checkout, '--record', recordFile )
		).rejects.toThrow();
		expect( uploads ).toEqual( [ tags[ 0 ] ] );
		expect( scratch() ).toContain( `${ prefix }/commit` );
		hidden = undefined;
		hideOnce = { name: names[ 0 ] };
		const { stdout, stderr } = await run( fresh(), '--cancel' );
		expect( stderr ).toContain( 'automatic recovery' );
		expect( JSON.parse( stdout ).status ).toBe( 'cancelled' );
		expect( scratch() ).toBe( '' );
		expect( published[ names[ 0 ] ].versions[ '1.0.1' ].gitHead ).toBe(
			prepared
		);
	}, 45_000 );

	it.each( [ 'visible version', 'failed lookup' ] )(
		'refuses cancellation on a %s',
		async ( reason ) => {
			pushLerna();
			const saved = scratch();
			if ( reason === 'failed lookup' ) {
				failedLookup = names[ 1 ];
			} else {
				seed( names[ 1 ], '1.0.1', prepared );
			}
			await expect( run( fresh(), '--cancel' ) ).rejects.toThrow(
				reason === 'failed lookup' ? 'E500' : 'Cannot cancel'
			);
			expect( scratch() ).toBe( saved );
			expect( uploads ).toEqual( [] );
		}
	);

	it( 'blocks Lerna cancellation after a publication outside the saved package set', async () => {
		pushLerna();
		seed( names[ 2 ], '1.0.0', prepared );
		await expect( run( fresh(), '--cancel' ) ).rejects.toThrow(
			`Cannot cancel. npm has ${ names[ 2 ] }@1.0.0`
		);
		expect( scratch() ).toContain( `${ prefix }/commit` );
		expect( uploads ).toEqual( [] );
	} );

	it( 'cancels a prepared release when every possible Lerna upload is missing or unrelated', async () => {
		pushLerna();
		seed( names[ 2 ], '1.0.0', previousHead );
		const { stdout } = await run( fresh(), '--cancel' );
		expect( JSON.parse( stdout ) ).toEqual( {
			status: 'cancelled',
			commit: prepared,
		} );
		expect( scratch() ).toBe( '' );
		expect( gitAt( remote, 'rev-parse', 'refs/heads/wp/next' ) ).toBe(
			baseline
		);
		expect( uploads ).toEqual( [] );
	} );

	it( 'finishes cleanup after Git metadata completes without reading npm', async () => {
		pushLerna();
		git(
			'push',
			'--no-follow-tags',
			'origin',
			`${ prepared }:refs/heads/wp/next`,
			...tags.map( ( tag ) => `refs/tags/${ tag }` )
		);
		failedLookup = names[ 0 ];
		await run( fresh() );
		expect( reads ).toEqual( [] );
		checkPublic();
	} );

	it( 'rejects a public tag pointing at the input commit before registry reads', async () => {
		pushLerna();
		git(
			'push',
			'--no-follow-tags',
			'origin',
			`${ baseline }:refs/tags/${ tags[ 0 ] }`
		);
		await expect( run( fresh() ) ).rejects.toThrow(
			`Public tag refs/tags/${ tags[ 0 ] }`
		);
		expect( reads ).toEqual( [] );
	} );

	it( 'rejects a diverged publishing branch before registry reads', async () => {
		pushLerna();
		git( 'checkout', '--detach', baseline );
		file( 'a-new-file', 'A separate change\n' );
		git( 'add', 'a-new-file' );
		git( 'commit', '--quiet', '-m', 'Advance publishing branch' );
		git( 'push', '--no-follow-tags', 'origin', 'HEAD:refs/heads/wp/next' );
		await expect( run( fresh() ) ).rejects.toThrow( 'diverged from' );
		expect( reads ).toEqual( [] );
	} );

	it( 'checks version selection for an empty local record', async () => {
		git( 'checkout', '--detach', baseline );
		const baselineTag = `${ names[ 0 ] }@1.0.0`;
		git( 'tag', '--annotate', '--message', baselineTag, baselineTag );
		const record = JSON.parse( readFileSync( recordFile, 'utf8' ) );
		const empty = {
			...record,
			packages: [],
			inputCommit: baseline,
			publishCommit: null,
			publishTree: null,
			baselineCommit: baseline,
			baselineTag,
		};
		writeFileSync( recordFile, JSON.stringify( empty ) );
		const { stdout } = await run( checkout, '--record', recordFile );
		expect( JSON.parse( stdout ) ).toEqual( { status: 'empty' } );
		writePackage( names[ 0 ], '1.0.2' );
		git( 'commit', '--quiet', '-am', 'Package change' );
		writeFileSync(
			recordFile,
			JSON.stringify( {
				...empty,
				inputCommit: git( 'rev-parse', 'HEAD' ),
			} )
		);
		await expect( run( checkout, '--record', recordFile ) ).rejects.toThrow(
			'disagrees with version selection'
		);
		expect( reads ).toEqual( [] );
	} );

	function prepareAgain() {
		git( 'checkout', '--detach', baseline );
		const tag = `${ names[ 2 ] }@1.0.1`;
		writePackage( names[ 2 ], '1.0.1' );
		git( 'commit', '-am', 'chore(release): publish', '-m', ` - ${ tag }` );
		git( 'tag', '--annotate', '--message', tag, tag );
		const record = JSON.parse( readFileSync( recordFile, 'utf8' ) );
		writeFileSync(
			recordFile,
			JSON.stringify( {
				...record,
				publishCommit: git( 'rev-parse', 'HEAD' ),
				publishTree: git( 'rev-parse', 'HEAD^{tree}' ),
				packages: [ { name: names[ 2 ], version: '1.0.1', tag } ],
			} )
		);
	}

	describe( 'leased pushes', () => {
		const config = {
			route: 'next',
			branch: 'wp/next',
			distTag: 'next',
		} as const;

		function release() {
			return readLocalRelease(
				gitIn( checkout ),
				checkout,
				config,
				recordFile
			)!;
		}

		it( 'keeps a saved release when another preparation saves', () => {
			const client = gitIn( checkout );
			saveRemoteRelease( client, config, release() );
			const saved = scratch();
			prepareAgain();
			expect( () =>
				saveRemoteRelease( client, config, release() )
			).toThrow( 'git push failed' );
			expect( scratch() ).toBe( saved );
		} );

		it( 'saves no prepared ref when one already has another value', () => {
			git(
				'push',
				'--no-follow-tags',
				'origin',
				`${ baseline }:${ prefix }/tags/${ tags[ 1 ] }`
			);
			const stale = scratch();
			expect( () =>
				saveRemoteRelease( gitIn( checkout ), config, release() )
			).toThrow( 'git push failed' );
			expect( scratch() ).toBe( stale );
		} );

		it( 'pushes no tag when the publishing branch moves during publication', () => {
			const client = gitIn( checkout );
			const other = git(
				'commit-tree',
				`${ baseline }^{tree}`,
				'-p',
				baseline,
				'-m',
				'Concurrent work'
			);
			let raced = false;
			const racing: typeof client = ( args, acceptable ) => {
				if ( args[ 0 ] === 'push' && ! raced ) {
					raced = true;
					git(
						'push',
						'--no-follow-tags',
						'origin',
						`${ other }:refs/heads/wp/next`
					);
				}
				return client( args, acceptable );
			};
			expect( () => publishGit( racing, config, release() ) ).toThrow(
				'git push failed'
			);
			expect( gitAt( remote, 'rev-parse', 'refs/heads/wp/next' ) ).toBe(
				other
			);
			expect( gitAt( remote, 'tag' ) ).toBe( '' );
		} );
	} );

	describe( 'WordPress staging branch', () => {
		const config = {
			route: 'wp',
			branch: 'wp/7.2',
			distTag: 'wp-7.2',
		} as const;
		const staging = 'refs/heads/publish-npm-packages/wp/7.2';
		const saved = 'refs/npm-release/wp-7.2/commit';

		function save( client = gitIn( checkout ) ) {
			const release = readLocalRelease(
				client,
				checkout,
				config,
				recordFile
			)!;
			return saveRemoteRelease( client, config, release );
		}

		beforeEach( () => {
			git(
				'push',
				'--no-follow-tags',
				'origin',
				`${ baseline }:refs/heads/wp/7.2`
			);
			const record = JSON.parse( readFileSync( recordFile, 'utf8' ) );
			writeFileSync(
				recordFile,
				JSON.stringify( {
					...record,
					releaseType: 'wp',
					npmReleaseBranch: config.branch,
					distTag: config.distTag,
					pluginReleaseBranch: null,
					installArgs: [],
				} )
			);
		} );

		it( 'replaces a cancelled preparation and retains the staging branch', () => {
			clearRemoteRelease( gitIn( checkout ), save() );
			expect( gitAt( remote, 'rev-parse', staging ) ).toBe( prepared );
			prepareAgain();
			save();
			for ( const ref of [ staging, saved ] ) {
				expect( gitAt( remote, 'rev-parse', ref ) ).toBe(
					git( 'rev-parse', 'HEAD' )
				);
			}
		} );

		it( 'replaces the staging commit after a failed prepared ref push', () => {
			const client = gitIn( checkout );
			const reject: typeof client = ( args, acceptable ) => {
				if (
					args[ 0 ] === 'push' &&
					args.includes( `${ prepared }:${ saved }` )
				) {
					throw new Error( 'Prepared ref push rejected' );
				}
				return client( args, acceptable );
			};
			expect( () => save( reject ) ).toThrow(
				'Prepared ref push rejected'
			);
			expect( gitAt( remote, 'rev-parse', staging ) ).toBe( prepared );
			prepareAgain();
			save();
			expect( gitAt( remote, 'rev-parse', staging ) ).toBe(
				git( 'rev-parse', 'HEAD' )
			);
		} );

		it( 'checks the lease when replacing a cancelled preparation', () => {
			clearRemoteRelease( gitIn( checkout ), save() );
			prepareAgain();
			const client = gitIn( checkout );
			const other = git(
				'commit-tree',
				'HEAD^{tree}',
				'-p',
				prepared,
				'-m',
				'Other work'
			);
			expect( () =>
				save( ( args, acceptable ) => {
					if ( args[ 0 ] === 'push' ) {
						git(
							'push',
							'--no-follow-tags',
							'origin',
							`${ other }:${ staging }`
						);
					}
					return client( args, acceptable );
				} )
			).toThrow( 'git push failed' );
			expect( gitAt( remote, 'rev-parse', staging ) ).toBe( other );
		} );

		it( 'preserves a staging commit with a public package tag', () => {
			clearRemoteRelease( gitIn( checkout ), save() );
			git(
				'push',
				'--no-follow-tags',
				'origin',
				`refs/tags/${ tags[ 0 ] }`
			);
			prepareAgain();
			expect( () => save() ).toThrow( 'cannot advance' );
			expect( gitAt( remote, 'rev-parse', staging ) ).toBe( prepared );
		} );

		it( 'preserves an active preparation', () => {
			save();
			prepareAgain();
			expect( () => save() ).toThrow( 'Prepared refs already exist' );
			for ( const ref of [ staging, saved ] ) {
				expect( gitAt( remote, 'rev-parse', ref ) ).toBe( prepared );
			}
		} );

		it( 'preserves unrelated work on the staging branch', () => {
			file( 'unrelated', 'Work in progress' );
			git( 'add', 'unrelated' );
			git(
				'commit',
				'-m',
				'chore(release): publish',
				'-m',
				` - ${ tags[ 0 ] }`
			);
			const other = git( 'rev-parse', 'HEAD' );
			git(
				'push',
				'--no-follow-tags',
				'origin',
				`${ other }:${ staging }`
			);
			prepareAgain();
			expect( () => save() ).toThrow( 'cannot advance' );
			expect( gitAt( remote, 'rev-parse', staging ) ).toBe( other );
		} );
	} );

	it( 'resumes a bugfix release from a shallow clone through backports and cleanup', async () => {
		git( 'checkout', '--quiet', '--detach', baseline );
		file( 'trunk-only', 'Trunk work\n' );
		git( 'add', 'trunk-only' );
		git( 'commit', '--quiet', '-m', 'Trunk change' );
		const trunk = git( 'rev-parse', 'HEAD' );
		git(
			'push',
			'--no-follow-tags',
			'origin',
			`${ baseline }:refs/heads/wp/latest`,
			`${ trunk }:refs/heads/trunk`
		);
		git( 'checkout', '--quiet', '--detach', baseline );
		file( 'packages/a/CHANGELOG.md', '## 1.0.3\n\nFix\n' );
		git( 'add', 'packages/a/CHANGELOG.md' );
		git( 'commit', '--quiet', '-m', 'Update changelog files' );
		const changelog = git( 'rev-parse', 'HEAD' );
		const releaseTags = names
			.slice( 0, 2 )
			.map( ( name ) => `${ name }@1.0.3` );
		for ( const name of names.slice( 0, 2 ) ) {
			writePackage( name, '1.0.3' );
		}
		git(
			'commit',
			'--quiet',
			'-am',
			'chore(release): publish',
			'-m',
			releaseTags.map( ( tag ) => ` - ${ tag }` ).join( '\n' )
		);
		const version = git( 'rev-parse', 'HEAD' );
		for ( const tag of releaseTags ) {
			git( 'tag', '--annotate', '--message', tag, tag );
		}
		writeFileSync(
			recordFile,
			JSON.stringify( {
				releaseType: 'bugfix',
				npmReleaseBranch: 'wp/latest',
				distTag: 'latest',
				pluginReleaseBranch: null,
				installArgs: [],
				inputCommit: baseline,
				changelogCommit: changelog,
				changelogTree: git( 'rev-parse', `${ changelog }^{tree}` ),
				publishCommit: version,
				publishTree: git( 'rev-parse', `${ version }^{tree}` ),
				packages: names.slice( 0, 2 ).map( ( name, index ) => ( {
					name,
					version: '1.0.3',
					tag: releaseTags[ index ],
				} ) ),
			} )
		);
		const hook = join( remote, 'hooks', 'pre-receive' );
		writeFileSync(
			hook,
			'#!/bin/sh\nwhile read -r old new ref; do\n  test "$ref" != refs/heads/wp/latest || exit 1\ndone\n',
			{ mode: 0o755 }
		);
		await expect(
			runRoute( 'bugfix', checkout, '--record', recordFile )
		).rejects.toThrow( 'git push failed' );
		rmSync( hook );

		const target = join( directory, 'fresh-latest' );
		gitAt(
			directory,
			'clone',
			'--quiet',
			'--branch',
			'wp/latest',
			'--depth=1',
			`file://${ remote }`,
			target
		);
		gitAt( target, 'config', 'user.name', 'Fixture' );
		gitAt( target, 'config', 'user.email', 'fixture@example.test' );
		const { stdout } = await runRoute( 'bugfix', target );
		expect( JSON.parse( stdout ).status ).toBe( 'published' );
		expect( uploads ).toEqual( releaseTags );
		expect( gitAt( remote, 'rev-parse', 'refs/heads/wp/latest' ) ).toBe(
			version
		);
		for ( const tag of releaseTags ) {
			expect(
				gitAt( remote, 'cat-file', '-t', `refs/tags/${ tag }` )
			).toBe( 'tag' );
			expect(
				gitAt( remote, 'rev-parse', `refs/tags/${ tag }^{}` )
			).toBe( version );
		}
		expect(
			git( 'ls-remote', '--refs', 'origin', 'refs/npm-release/*' )
		).toBe( '' );
		const trunkLog = gitAt(
			remote,
			'log',
			'--format=%B',
			`${ trunk }..refs/heads/trunk`
		);
		expect( trunkLog ).toContain(
			`(cherry picked from commit ${ changelog })`
		);
		expect( trunkLog ).toContain(
			`(cherry picked from commit ${ version })`
		);
		expect(
			JSON.parse(
				gitAt(
					remote,
					'show',
					'refs/heads/trunk:packages/a/package.json'
				)
			).version
		).toBe( '1.0.3' );

		const consumer = join( directory, 'consumer' );
		gitAt(
			directory,
			'clone',
			'--quiet',
			'--branch',
			'wp/latest',
			`file://${ remote }`,
			consumer
		);
		const plan = planPackageVersions( consumer, 'patch' );
		expect( releaseTags ).toContain( plan.baselineTag );
		expect( plan.baselineCommit ).toBe( version );
		expect( plan.packages ).toEqual( [] );
	}, 60_000 );

	it( 'skips older unmarked backports after the version commit changed a changelog line', () => {
		git( 'checkout', '--detach', baseline );
		file( 'packages/a/CHANGELOG.md', 'Changelog update\n' );
		git( 'add', 'packages/a/CHANGELOG.md' );
		git( 'commit', '--quiet', '-m', 'Update changelog files' );
		const changelog = git( 'rev-parse', 'HEAD' );
		file( 'packages/a/CHANGELOG.md', 'Version update\n' );
		git( 'commit', '--quiet', '-am', 'Version update' );
		const version = git( 'rev-parse', 'HEAD' );
		git( 'checkout', '--detach', baseline );
		for ( const commit of [ changelog, version ] ) {
			git( 'cherry-pick', '--no-commit', commit );
			git( 'commit', '--quiet', '-m', `Manual import ${ commit }` );
		}
		const trunk = git( 'rev-parse', 'HEAD' );
		git(
			'push',
			'--no-follow-tags',
			'origin',
			`${ trunk }:refs/heads/trunk`
		);
		backport(
			gitIn( checkout ),
			{ route: 'bugfix', branch: 'wp/latest', distTag: 'latest' },
			{
				commit: version,
				changelog,
				pluginBranch: null,
				packages: [],
				allPackages: [],
				tags: new Map(),
				install: 'default',
				legacy: true,
			}
		);
		expect( gitAt( remote, 'rev-parse', 'refs/heads/trunk' ) ).toBe(
			trunk
		);
	} );

	it.each( [ 'marked', 'unmarked', 'deleted' ] )(
		'stops when a %s backport no longer has the prepared version',
		( change ) => {
			git( 'checkout', '--detach', baseline );
			git( 'commit', '--allow-empty', '-m', 'Trunk change' );
			git(
				'cherry-pick',
				...( change === 'marked' ? [ '-x' ] : [] ),
				prepared
			);
			if ( change === 'deleted' ) {
				git( 'rm', 'packages/a/package.json' );
				git( 'commit', '-m', 'Remove the package' );
			} else {
				git( 'revert', '--no-edit', 'HEAD' );
			}
			const trunk = git( 'rev-parse', 'HEAD' );
			git(
				'push',
				'--no-follow-tags',
				'origin',
				`${ trunk }:refs/heads/trunk`
			);
			const packages = names.slice( 0, 2 ).map( ( name ) => ( {
				name,
				version: '1.0.1',
				directory: `packages/${ name.at( -1 ) }`,
			} ) );
			expect( () =>
				backport(
					gitIn( checkout ),
					{ route: 'bugfix', branch: 'wp/latest', distTag: 'latest' },
					{
						commit: prepared,
						changelog: null,
						pluginBranch: null,
						packages,
						allPackages: packages,
						tags: new Map(),
						install: 'default',
						legacy: true,
					}
				)
			).toThrow( 'Backport to trunk expected @fixture/a@1.0.1' );
			expect( gitAt( remote, 'rev-parse', 'refs/heads/trunk' ) ).toBe(
				trunk
			);
		}
	);

	it( 'rechecks the digest of each selected archive and rejects unexpected archives', async () => {
		const path = join( directory, 'package.tgz' );
		const pkg = { name: names[ 0 ], version: '1.0.1' };
		const integrity =
			'sha512-' +
			createHash( 'sha512' ).update( 'archive' ).digest( 'base64' );
		const archive = { ...pkg, path, integrity, manifest: pkg };
		expect(
			matchArchives( [ pkg ], [ archive ] ).get( tags[ 0 ] )
		).toEqual( archive );
		expect( () => matchArchives( [], [ archive ] ) ).toThrow(
			'Unexpected validated archive'
		);
		writeFileSync( path, 'different' );
		await expect( verifyArchive( archive ) ).rejects.toThrow(
			'Archive digest changed'
		);
	} );
} );
