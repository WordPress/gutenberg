import { execFileSync, spawnSync } from 'node:child_process';
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyVersionPlan, planPackageVersions } from '../version-plan.mts';

describe( 'version planner', () => {
	let repository: string;

	function git( ...args: string[] ) {
		return execFileSync( 'git', args, {
			cwd: repository,
			encoding: 'utf8',
			stdio: [ 'ignore', 'pipe', 'pipe' ],
		} ).trim();
	}

	function write( file: string, contents = 'fixture\n' ) {
		const path = join( repository, file );
		mkdirSync( dirname( path ), { recursive: true } );
		writeFileSync( path, contents );
	}

	function pkg( name: string, fields: object = {} ) {
		write(
			`packages/${ name }/package.json`,
			JSON.stringify( {
				name: `@fixture/${ name }`,
				version: '1.0.0',
				...fields,
			} )
		);
	}

	function readJson( file: string ) {
		return JSON.parse( readFileSync( join( repository, file ), 'utf8' ) );
	}

	function commit() {
		git( 'add', '.' );
		git( 'commit', '--quiet', '--no-verify', '-m', 'Fixture' );
	}

	beforeEach( () => {
		repository = mkdtempSync( join( tmpdir(), 'version-plan-test-' ) );
		git( 'init', '--quiet', '--initial-branch=main' );
		git( 'config', 'user.name', 'Fixture' );
		git( 'config', 'user.email', 'fixture@example.test' );
		git( 'config', 'commit.gpgSign', 'false' );
		git( 'config', 'tag.gpgSign', 'false' );
		write(
			'lerna.json',
			JSON.stringify( {
				version: 'independent',
				packages: [ 'packages/*' ],
				ignoreChanges: [
					'CHANGELOG.md',
					'**/{__tests__,test}/**',
					'**/benchmark/*.js',
				],
			} )
		);
	} );

	afterEach( () => rmSync( repository, { recursive: true, force: true } ) );

	it( 'selects transitive local dependents before excluding private packages', () => {
		pkg( 'leaf', {
			devDependencies: { '@fixture/consumer': '^1.0.0' },
		} );
		pkg( 'private-bridge', {
			private: true,
			dependencies: { '@fixture/leaf': '^1.0.0' },
		} );
		pkg( 'consumer', {
			devDependencies: {
				'@fixture/private-bridge': 'file:../private-bridge',
			},
		} );
		pkg( 'optional', {
			optionalDependencies: { '@fixture/consumer': '~1.0.0' },
		} );
		pkg( 'peer', {
			peerDependencies: { '@fixture/leaf': '^1.0.0' },
		} );
		pkg( 'external', {
			dependencies: { '@fixture/leaf': '^2.0.0' },
		} );
		pkg( 'wrong-path', {
			dependencies: { '@fixture/leaf': 'file:../consumer' },
		} );
		commit();
		git( 'tag', '-am', 'Release', '@fixture/leaf@1.0.0' );
		write( 'packages/leaf/index.js' );
		commit();

		expect( planPackageVersions( repository, 'patch' ) ).toMatchObject( {
			baselineTag: '@fixture/leaf@1.0.0',
			packages: [
				{
					name: '@fixture/consumer',
					currentVersion: '1.0.0',
					version: '1.0.1',
					tag: '@fixture/consumer@1.0.1',
				},
				{
					name: '@fixture/leaf',
					currentVersion: '1.0.0',
					version: '1.0.1',
					tag: '@fixture/leaf@1.0.1',
				},
				{
					name: '@fixture/optional',
					currentVersion: '1.0.0',
					version: '1.0.1',
					tag: '@fixture/optional@1.0.1',
				},
			],
		} );
	} );

	it( 'selects dependents with relative directory links and preserves their paths', async () => {
		pkg( 'primitives' );
		pkg( 'icons', {
			dependencies: { '@fixture/primitives': '../primitives' },
		} );
		pkg( 'wrong-path', {
			dependencies: { '@fixture/primitives': '../icons' },
		} );
		commit();
		git( 'tag', '-am', 'Release', 'previous-release' );
		write( 'packages/primitives/index.js' );
		commit();

		const plan = planPackageVersions( repository, 'patch' );
		expect( plan.packages.map( ( { name } ) => name ) ).toEqual( [
			'@fixture/icons',
			'@fixture/primitives',
		] );

		await applyVersionPlan( repository, plan );
		expect( readJson( 'packages/icons/package.json' ) ).toMatchObject( {
			version: '1.0.1',
			dependencies: { '@fixture/primitives': '../primitives' },
		} );
	} );

	it( 'applies branch ignore patterns to dotfiles and deleted paths', () => {
		pkg( 'ignored' );
		pkg( 'changed' );
		pkg( 'dotfile' );
		write( 'packages/ignored/test/.cache/old' );
		write( 'packages/changed/src/old file.js' );
		commit();
		git( 'tag', '-am', 'Release', 'release@1.0.0' );
		git(
			'rm',
			'--quiet',
			'packages/ignored/test/.cache/old',
			'packages/changed/src/old file.js'
		);
		write( 'packages/ignored/docs/CHANGELOG.md' );
		write( 'packages/ignored/.hidden/__tests__/.cases' );
		write( 'packages/ignored/benchmark/.generated.js' );
		write( 'packages/dotfile/.configuration' );
		commit();

		expect(
			planPackageVersions( repository, 'patch' ).packages.map(
				( { name } ) => name
			)
		).toEqual( [ '@fixture/changed', '@fixture/dotfile' ] );
	} );

	it( 'filters rename destinations within a package and detects moves between packages', () => {
		for ( const name of [ 'ignored', 'changed', 'source', 'target' ] ) {
			pkg( name );
			write( `packages/${ name }/index.js` );
		}
		write( 'packages/ignored/test/.keep' );
		write( 'packages/changed/src/.keep' );
		commit();
		git( 'tag', '-am', 'Release', 'previous-release' );
		git(
			'mv',
			'packages/ignored/index.js',
			'packages/ignored/test/index.js'
		);
		git(
			'mv',
			'packages/changed/index.js',
			'packages/changed/src/index.js'
		);
		git( 'mv', 'packages/source/index.js', 'packages/target/copied.js' );
		commit();

		expect(
			planPackageVersions( repository, 'patch' ).packages.map(
				( { name } ) => name
			)
		).toEqual( [
			'@fixture/changed',
			'@fixture/source',
			'@fixture/target',
		] );
	} );

	it( 'uses first-parent annotated tags and skips a tagged HEAD', () => {
		pkg( 'changed' );
		pkg( 'pending', { version: '2.0.0-prerelease' } );
		commit();
		git( 'tag', '-am', 'Release', 'first-release' );
		git( 'checkout', '--quiet', '-b', 'side' );
		write( 'unrelated' );
		commit();
		git( 'tag', '-am', 'Side release', 'side-release' );
		git( 'checkout', '--quiet', 'main' );
		write( 'packages/changed/index.js' );
		commit();
		git( 'merge', '--quiet', '--no-ff', 'side' );
		git( 'tag', 'lightweight' );

		expect( planPackageVersions( repository, 'patch' ).baselineTag ).toBe(
			'first-release'
		);
		git( 'tag', '-am', 'Release', 'head-release' );
		expect( planPackageVersions( repository, 'patch' ) ).toMatchObject( {
			baselineTag: 'head-release',
			packages: [],
		} );
	} );

	it( 'selects every public package without a reachable annotated tag', () => {
		pkg( 'public' );
		pkg( 'staged', { version: '2.0.0-prerelease' } );
		pkg( 'private', { private: true } );
		commit();
		git( 'tag', 'lightweight' );

		expect( planPackageVersions( repository, 'patch' ) ).toMatchObject( {
			baselineTag: null,
			packages: [
				{ tag: '@fixture/public@1.0.1' },
				{ tag: '@fixture/staged@2.0.0' },
			],
		} );
	} );

	it( 'graduates staged prereleases on stable bumps and uses the supplied preid on development bumps', () => {
		pkg( 'staged', { version: '2.0.0-prerelease' } );
		pkg( 'changed', { version: '1.1.0' } );
		commit();
		git( 'tag', '-am', 'Release', 'previous-release' );
		write( 'packages/changed/index.js' );
		commit();

		expect(
			planPackageVersions( repository, 'minor' ).packages.map(
				( { tag } ) => tag
			)
		).toEqual( [ '@fixture/changed@1.2.0', '@fixture/staged@2.0.0' ] );
		expect(
			planPackageVersions(
				repository,
				'prepatch',
				'next.v.202612141300'
			).packages.map( ( { tag } ) => tag )
		).toEqual( [ '@fixture/changed@1.1.1-next.v.202612141300.0' ] );
	} );

	it( 'updates compatible local ranges and selected package lockfiles', async () => {
		pkg( 'leaf' );
		pkg( 'consumer', {
			dependencies: {
				'@fixture/workspace': 'workspace:~1.0.0',
				'@fixture/private': '^1.0.0',
				'@fixture/leaf': '~1.0.0',
			},
			devDependencies: {
				'@fixture/leaf': 'file:../leaf',
				'@fixture/workspace': 'workspace:*',
			},
			optionalDependencies: {
				'@fixture/link': 'file:../link',
				'@fixture/external': '^1.0.0',
			},
			peerDependencies: { '@fixture/leaf': '>=1.0.0' },
		} );
		pkg( 'external', { dependencies: { '@fixture/leaf': '^2.0.0' } } );
		pkg( 'private', { private: true } );
		pkg( 'link', { devDependencies: { '@fixture/leaf': '1.0.0' } } );
		pkg( 'workspace' );
		write(
			'packages/consumer/package-lock.json',
			JSON.stringify( {
				version: '1.0.0',
				lockfileVersion: 3,
				packages: {
					'': {
						version: '1.0.0',
						dependencies: { '@fixture/leaf': '~1.0.0' },
						devDependencies: { '@fixture/leaf': 'file:../leaf' },
						optionalDependencies: {
							'@fixture/link': 'file:../link',
							'@fixture/external': '^1.0.0',
						},
					},
					'node_modules/@fixture/private': { version: '1.0.0' },
				},
			} )
		);
		write(
			'packages/leaf/package-lock.json',
			'{"version":"1.0.0","lockfileVersion":1}'
		);
		commit();
		const plan = planPackageVersions( repository, 'patch' );
		const packageDirectory = join( repository, 'packages/consumer' );
		expect( planPackageVersions( packageDirectory, 'patch' ) ).toEqual(
			plan
		);

		await applyVersionPlan( packageDirectory, plan );

		const consumer = readJson( 'packages/consumer/package.json' );
		expect( consumer ).toEqual( {
			name: '@fixture/consumer',
			version: '1.0.1',
			dependencies: {
				'@fixture/leaf': '^1.0.1',
				'@fixture/private': '^1.0.0',
				'@fixture/workspace': 'workspace:~1.0.1',
			},
			devDependencies: {
				'@fixture/leaf': 'file:../leaf',
				'@fixture/workspace': 'workspace:*',
			},
			optionalDependencies: {
				'@fixture/external': '^1.0.1',
				'@fixture/link': 'file:../link',
			},
			peerDependencies: { '@fixture/leaf': '>=1.0.0' },
		} );
		expect( Object.keys( consumer.dependencies ) ).toEqual( [
			'@fixture/leaf',
			'@fixture/private',
			'@fixture/workspace',
		] );
		expect(
			readJson( 'packages/link/package.json' ).devDependencies
		).toEqual( {
			'@fixture/leaf': '^1.0.1',
		} );
		expect(
			readJson( 'packages/external/package.json' ).dependencies
		).toEqual( {
			'@fixture/leaf': '^2.0.0',
		} );
		expect( readJson( 'packages/private/package.json' ).version ).toBe(
			'1.0.0'
		);
		expect( readJson( 'packages/consumer/package-lock.json' ) ).toEqual( {
			version: '1.0.1',
			lockfileVersion: 3,
			packages: {
				'': {
					version: '1.0.1',
					dependencies: { '@fixture/leaf': '^1.0.1' },
					devDependencies: { '@fixture/leaf': 'file:../leaf' },
					optionalDependencies: {
						'@fixture/link': 'file:../link',
						'@fixture/external': '^1.0.0',
					},
				},
				'node_modules/@fixture/private': { version: '1.0.0' },
			},
		} );
		expect( readJson( 'packages/leaf/package-lock.json' ) ).toEqual( {
			version: '1.0.1',
			lockfileVersion: 1,
		} );
		expect( git( 'rev-parse', 'HEAD' ) ).toBe( plan.commit );
		expect( git( 'tag' ) ).toBe( '' );
		expect( git( 'diff', '--cached', '--name-only' ) ).toBe( '' );
	} );

	it( 'refreshes the root lockfile with the development route option and rolls back a failed strict refresh', async () => {
		write(
			'.npmrc',
			'strict-peer-deps=true\noffline=true\naudit=false\nfund=false\n'
		);
		write(
			'package.json',
			JSON.stringify( {
				name: 'fixture',
				private: true,
				workspaces: [ 'packages/*' ],
				scripts: { prepare: 'node -e "process.exit(1)"' },
			} )
		);
		write(
			'package-lock.json',
			'{"name":"fixture","lockfileVersion":3,"packages":{}}\n'
		);
		pkg( 'leaf' );
		pkg( 'consumer', {
			peerDependencies: { '@fixture/leaf': '>=1.0.0' },
			peerDependenciesMeta: { '@fixture/leaf': { optional: true } },
		} );
		write(
			'packages/consumer/package-lock.json',
			'{"version":"1.0.0","lockfileVersion":1}'
		);
		commit();
		const plan = planPackageVersions( repository, 'prepatch', 'next' );

		await expect( applyVersionPlan( repository, plan ) ).rejects.toThrow(
			/ERESOLVE/
		);
		expect( git( 'status', '--porcelain' ) ).toBe( '' );

		await applyVersionPlan( repository, plan, { legacyPeerDeps: true } );

		expect( readJson( 'package-lock.json' ).packages ).toMatchObject( {
			'': { workspaces: [ 'packages/*' ] },
			'node_modules/@fixture/leaf': {
				resolved: 'packages/leaf',
				link: true,
			},
			'packages/leaf': { version: '1.0.1-next.0' },
			'packages/consumer': {
				version: '1.0.1-next.0',
				peerDependencies: { '@fixture/leaf': '>=1.0.0' },
			},
		} );
	} );

	it.skipIf( process.platform === 'win32' ).each( [ 'SIGINT', 'SIGTERM' ] )(
		'restores files and allows a retry after %s interrupts --apply',
		( signal ) => {
			pkg( 'leaf' );
			write( 'packages/leaf/package-lock.json', '{"version":"1.0.0"}' );
			write( 'package-lock.json', '{"lockfileVersion":3,"packages":{}}' );
			commit();

			const bin = join( repository, '.git' );
			writeFileSync(
				join( bin, 'npm' ),
				[
					'#!/bin/sh',
					"trap 'echo interrupted > package-lock.json; exit 0' INT TERM",
					`kill -${ signal.slice( 3 ) } "$PPID"`,
					'read -r line',
				].join( '\n' ) + '\n',
				{ mode: 0o755 }
			);
			const cli = fileURLToPath(
				new URL( '../version-plan.mts', import.meta.url )
			);
			const run = () =>
				spawnSync(
					process.execPath,
					[ cli, repository, 'patch', '--apply' ],
					{
						env: {
							...process.env,
							PATH: bin + delimiter + process.env.PATH,
						},
						timeout: 10000,
						killSignal: 'SIGKILL',
					}
				);

			expect( run().signal ).toBe( signal );
			expect( git( 'status', '--porcelain' ) ).toBe( '' );

			writeFileSync( join( bin, 'npm' ), '#!/bin/sh\nexit 0\n' );
			expect( run().status ).toBe( 0 );
		}
	);

	it( 'rejects worktree and index changes', async () => {
		pkg( 'leaf' );
		commit();
		const plan = planPackageVersions( repository, 'patch' );
		write( 'untracked' );
		await expect( applyVersionPlan( repository, plan ) ).rejects.toThrow(
			/clean checkout/
		);
		git( 'add', 'untracked' );
		await expect( applyVersionPlan( repository, plan ) ).rejects.toThrow(
			/clean checkout/
		);
		expect( git( 'diff', '--cached', '--name-only' ) ).toBe( 'untracked' );
		expect( readJson( 'packages/leaf/package.json' ).version ).toBe(
			'1.0.0'
		);
	} );

	it( 'rejects stale plans after HEAD or the release baseline changes', async () => {
		pkg( 'leaf' );
		commit();
		const plan = planPackageVersions( repository, 'patch' );
		git( 'tag', '-am', 'Release', 'leaf@1.0.0' );
		await expect( applyVersionPlan( repository, plan ) ).rejects.toThrow(
			/stale/
		);
		const taggedPlan = planPackageVersions( repository, 'patch' );
		write( 'packages/leaf/index.js' );
		commit();
		await expect(
			applyVersionPlan( repository, taggedPlan )
		).rejects.toThrow( /stale/ );
		const changedPlan = planPackageVersions( repository, 'patch' );
		git( 'tag', '-d', 'leaf@1.0.0' );
		git( 'tag', '-am', 'Release', 'leaf@1.0.0' );
		await expect(
			applyVersionPlan( repository, changedPlan )
		).rejects.toThrow( /stale/ );
		expect( git( 'status', '--porcelain' ) ).toBe( '' );
	} );

	it( 'does no work for an empty plan', async () => {
		pkg( 'leaf' );
		write( 'package-lock.json', 'This fixture cannot be installed.\n' );
		commit();
		git( 'tag', '-am', 'Release', 'leaf@1.0.0' );
		const plan = planPackageVersions( repository, 'patch' );
		expect( plan.packages ).toEqual( [] );
		await applyVersionPlan( repository, plan );
		expect( git( 'status', '--porcelain' ) ).toBe( '' );
		expect( git( 'rev-parse', 'HEAD' ) ).toBe( plan.commit );
	} );
} );
