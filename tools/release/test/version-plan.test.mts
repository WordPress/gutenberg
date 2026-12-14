import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { planPackageVersions } from '../version-plan.mts';

describe( 'planPackageVersions', () => {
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
} );
