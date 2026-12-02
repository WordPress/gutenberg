import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { readAllowlist } from '../lib/allowlist.ts';
import { readPackageExports } from '../lib/analysis/package-exports.ts';
import { readPackageImports } from '../lib/analysis/package-imports.ts';

it( 'records static namespace reads and skips guarded reads', () => {
	const directory = mkdtempSync( join( tmpdir(), 'package-compatibility-' ) );
	try {
		const manifest = {
			name: 'bundle',
			version: '1.0.0',
			exports: './index.mjs',
		};
		writeFileSync(
			join( directory, 'index.mjs' ),
			`import * as controls from '@wordpress/components';
			const alias = controls;
			if ( controls.Optional ) { alias.Optional(); }
			export const App = () => [alias.Button(), alias['TextControl']()];`
		);
		const { requirements: imports } = readPackageImports(
			directory,
			manifest,
			new Set( [ '@wordpress/components' ] ),
			new Set()
		);
		expect( imports.get( '@wordpress/components' ) ).toEqual( {
			names: new Set( [ 'Button', 'TextControl' ] ),
			unknown: false,
		} );
	} finally {
		rmSync( directory, { recursive: true, force: true } );
	}
} );

it( 'leaves namespace imports with unresolved uses unverified', () => {
	const directory = mkdtempSync( join( tmpdir(), 'package-compatibility-' ) );
	try {
		writeFileSync(
			join( directory, 'index.mjs' ),
			`import * as controls from '@wordpress/components';
			import * as icons from '@wordpress/icons';
			import * as theme from '@wordpress/theme';
			import { __dangerousOptInToUnstableAPIsOnlyForCoreModules as optIn } from '@wordpress/private-apis';
			const { unlock } = optIn( 'consent', 'package' );
			const alias = controls;
			export const ThemeProvider = theme.ThemeProvider ?? unlock( theme.privateApis ).ThemeProvider;
			export const App = (name, render) => render(alias, alias.Button, icons[name]);`
		);
		const { requirements: imports } = readPackageImports(
			directory,
			{ name: 'bundle', version: '1.0.0', exports: './index.mjs' },
			new Set( [
				'@wordpress/components',
				'@wordpress/icons',
				'@wordpress/theme',
			] ),
			new Set()
		);
		expect( imports.get( '@wordpress/components' ) ).toEqual( {
			names: new Set( [ 'Button' ] ),
			unknown: true,
		} );
		expect( imports.get( '@wordpress/icons' )?.unknown ).toBe( true );
		expect( imports.get( '@wordpress/theme' ) ).toEqual( {
			names: new Set( [ 'ThemeProvider' ] ),
			unknown: true,
		} );
	} finally {
		rmSync( directory, { recursive: true, force: true } );
	}
} );

it( 'skips emitted files mapped only to an allowlisted source', () => {
	const directory = mkdtempSync( join( tmpdir(), 'package-compatibility-' ) );
	try {
		mkdirSync( join( directory, 'nested' ) );
		writeFileSync(
			join( directory, 'index.mjs' ),
			"export * from './fallback.mjs'; export * from './nested/fallback.mjs';"
		);
		writeFileSync(
			join( directory, 'index.mjs.map' ),
			JSON.stringify( { version: 3, sources: [ 'src/index.ts' ] } )
		);
		writeFileSync(
			join( directory, 'fallback.mjs' ),
			"export * from './missing.mjs';"
		);
		writeFileSync(
			join( directory, 'nested', 'fallback.mjs' ),
			"export { ThemeProvider } from '@wordpress/theme';"
		);
		writeFileSync(
			join( directory, 'fallback.mjs.map' ),
			JSON.stringify( {
				version: 3,
				sources: [ 'src/fallback.ts' ],
			} )
		);
		writeFileSync(
			join( directory, 'nested', 'fallback.mjs.map' ),
			JSON.stringify( {
				version: 3,
				sourceRoot: '../src',
				sources: [ 'fallback.ts', 'another-source.ts' ],
			} )
		);
		const entry = {
			package: '@wordpress/ui',
			relativePath: 'src/fallback.ts',
			reason: 'The compatibility fallback is reviewed separately.',
		};
		const allowlistPath = join( directory, 'allowlist.json' );
		writeFileSync(
			allowlistPath,
			JSON.stringify( [
				entry,
				{
					package: '@wordpress/fields',
					relativePath: 'src/index.ts',
					reason: 'This entry applies only to the fields package.',
				},
			] )
		);
		const { requirements, skippedPaths } = readPackageImports(
			directory,
			{ name: '@wordpress/ui', version: '1.0.0', exports: './index.mjs' },
			new Set( [ '@wordpress/theme' ] ),
			new Set(),
			readAllowlist( allowlistPath )
		);
		expect( skippedPaths ).toEqual( [
			{ ...entry, file: 'fallback.mjs' },
		] );
		expect( requirements.get( '@wordpress/theme' ) ).toEqual( {
			names: new Set( [ 'ThemeProvider' ] ),
			unknown: false,
		} );
	} finally {
		rmSync( directory, { recursive: true, force: true } );
	}
} );

it( 'follows wildcard re-exports from a package subpath through ES modules', () => {
	const directory = mkdtempSync( join( tmpdir(), 'package-compatibility-' ) );
	try {
		const manifest = {
			name: '@wordpress/components',
			version: '1.0.0',
			exports: { './features/*': './*.mjs' },
		};
		for ( const [ name, source ] of Object.entries( {
			'widget.mjs':
				"export * from './leaf.mjs'; export * from './empty.mjs';",
			'leaf.mjs':
				"export * from './widget.mjs'; export const Widget = true; export default false;",
			'empty.mjs': '',
		} ) ) {
			writeFileSync( join( directory, name ), source );
		}
		expect(
			readPackageExports(
				directory,
				manifest,
				'@wordpress/components/features/widget'
			)
		).toEqual( new Set( [ 'Widget' ] ) );
	} finally {
		rmSync( directory, { recursive: true, force: true } );
	}
} );
