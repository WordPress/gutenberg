import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { checkPeerRanges } from '../lib/peer-ranges.ts';

it.each( [
	{
		scenario: 'flags a source that is no longer reachable',
		relativePath: 'src/unused.ts',
		status: 'unmatched',
	},
	{
		scenario: 'flags a source whose imports are now checkable',
		relativePath: 'src/fallback.ts',
		status: 'unnecessary',
	},
	{
		scenario: 'flags a source that imports a missing export',
		relativePath: 'src/fallback.ts',
		providerSource: 'export const OtherProvider = true;',
		status: 'unnecessary',
	},
	{
		scenario: 'keeps the skip when the imports remain unverified',
		relativePath: 'src/fallback.ts',
		bundleSource: 'export * from "@wordpress/theme";',
	},
	{
		scenario: 'keeps the skip when the newest provider cannot be checked',
		relativePath: 'src/fallback.ts',
		providerExports: false,
	},
] )(
	'$scenario',
	async ( {
		relativePath,
		status,
		bundleSource,
		providerSource,
		providerExports = true,
	} ) => {
		const root = mkdtempSync( join( tmpdir(), 'package-compatibility-' ) );
		const bundle = { name: '@wordpress/example', version: '2.0.0' };
		const allowlist = new Map( [
			[
				bundle.name,
				new Map( [ [ relativePath, 'Known analyzer limitation.' ] ] ),
			],
		] );
		try {
			const consumer = join( root, 'consumer' );
			const provider = join( root, 'provider' );
			mkdirSync( consumer );
			mkdirSync( provider );
			writeFileSync(
				join( consumer, 'index.mjs' ),
				"export * from './fallback.mjs';"
			);
			writeFileSync(
				join( consumer, 'fallback.mjs' ),
				bundleSource ??
					'export { ThemeProvider } from "@wordpress/theme";'
			);
			writeFileSync(
				join( consumer, 'fallback.mjs.map' ),
				JSON.stringify( { version: 3, sources: [ 'src/fallback.ts' ] } )
			);
			writeFileSync(
				join( provider, 'index.mjs' ),
				providerSource ?? 'export const ThemeProvider = true;'
			);
			const report = await checkPeerRanges(
				{
					async registry() {
						return { versions: { '1.0.0': {} } };
					},
					async package( name, version ) {
						return {
							directory:
								name === bundle.name ? consumer : provider,
							manifest: {
								name,
								version,
								...( ( name === bundle.name ||
									providerExports ) && {
									exports: './index.mjs',
								} ),
								...( name === bundle.name && {
									dependencies: {
										'@wordpress/theme': '^1.0.0',
									},
								} ),
							},
						};
					},
				},
				bundle,
				{ bundledRequests: new Set(), allowlist }
			);
			expect( report.staleAllowlist ).toEqual(
				status
					? [
							{
								package: bundle.name,
								relativePath,
								reason: 'Known analyzer limitation.',
								status,
							},
						]
					: undefined
			);
		} finally {
			rmSync( root, { recursive: true, force: true } );
		}
	}
);

it( 'finds compatible releases that provide the required root and subpath exports', async () => {
	const root = mkdtempSync( join( tmpdir(), 'package-compatibility-' ) );
	try {
		function write( path: string, contents: string ) {
			const file = join( root, path );
			mkdirSync( dirname( file ), { recursive: true } );
			writeFileSync( file, contents );
		}

		write(
			'bundle/index.mjs',
			`
			import { Button } from '@wordpress/components';
			import { createIcon } from '@wordpress/components/icons';
			import { privateIcon } from '@wordpress/components/private';
			import { logo } from '@wordpress/icons';
			import { createElement } from 'react';
			export const App = () => createElement( Button, {}, createIcon(), privateIcon, logo );
			throw new Error('The package must never execute.');
		`
		);
		for ( const version of [
			'1.0.0',
			'1.1.0',
			'1.2.0',
			'1.3.0',
			'1.4.0',
			'1.5.0',
		] ) {
			write(
				`${ version }/index.mjs`,
				version === '1.5.0'
					? 'export const replacement = () => null;'
					: 'export const Button = () => null;'
			);
			if ( version !== '1.0.0' ) {
				write(
					`${ version }/icons.mjs`,
					version === '1.3.0'
						? 'export const replacement = () => null;'
						: 'export const createIcon = () => null;'
				);
			}
			write(
				`${ version }/index.d.mts`,
				'export declare const Button: () => void;'
			);
		}
		const results = await checkPeerRanges(
			{
				async registry() {
					return {
						versions: {
							'1.2.0': {},
							'1.3.0': {},
							'1.4.0': {},
							'1.5.0': {},
							'1.1.0': {},
							'1.0.0': {},
							'1.1.0-beta.1': {},
						},
					};
				},
				async package( name, version ) {
					return {
						directory: join(
							root,
							name === 'bundle' ? 'bundle' : version
						),
						manifest: {
							name,
							version,
							...( name === 'bundle'
								? {
										exports: {
											'.': { import: './index.mjs' },
										},
										dependencies: {
											'@wordpress/components': '^1.2.0',
											'@wordpress/icons': '^1.0.0',
											react: '^18.0.0',
										},
										optionalDependencies: {
											'@wordpress/unused': '^1.0.0',
										},
										peerDependencies: {
											'@types/react': '^18',
										},
									}
								: {
										exports: {
											'.': {
												types: './index.d.mts',
												import: './index.mjs',
											},
											'./icons': './icons.mjs',
										},
									} ),
						},
					};
				},
			},
			{ name: 'bundle', version: '2.0.0' },
			{
				bundledRequests: new Set( [
					'@wordpress/components/private',
					'@wordpress/icons',
				] ),
			}
		);
		expect( results.dependencies ).toMatchObject( [
			{
				name: '@wordpress/components',
				declaredRange: '^1.2.0',
				minimumVerified: '1.1.0',
				suggestedPeerRange: '>=1.1.0 <=1.2.0 || 1.4.0',
				status: 'verified',
				checked: [
					{
						version: '1.0.0',
						status: 'fail',
						reason: 'Missing JavaScript entrypoint @wordpress/components/icons.',
					},
					{ version: '1.1.0', status: 'pass' },
					{ version: '1.2.0', status: 'pass' },
					{
						version: '1.3.0',
						status: 'fail',
						reason: '@wordpress/components/icons is missing createIcon.',
					},
					{ version: '1.4.0', status: 'pass' },
					{
						version: '1.5.0',
						status: 'fail',
						reason: '@wordpress/components is missing Button.',
					},
				],
			},
		] );
	} finally {
		rmSync( root, { recursive: true, force: true } );
	}
} );

it( 'checks locked members without requiring a privateApis export', async () => {
	const root = mkdtempSync( join( tmpdir(), 'package-compatibility-' ) );
	try {
		function write( path: string, contents: string ) {
			const file = join( root, path );
			mkdirSync( dirname( file ), { recursive: true } );
			writeFileSync( file, contents );
		}

		write(
			'bundle/index.mjs',
			`
			import { privateApis as controls } from '@wordpress/components/controls';
			import * as components from '@wordpress/components/controls';
			import { unlock } from './lock-unlock.mjs';
			const alias = components;
			const { ValidatedToggleControl: Toggle } = unlock( controls );
			export const App = () => [ Toggle, unlock( alias.privateApis ).Button, unlock( components['privateApis'] )['Badge'] ];
			throw new Error('The package must never execute.');
			`
		);
		const operations = `
			import { __dangerousOptInToUnstableAPIsOnlyForCoreModules as optIn } from '@wordpress/private-apis';
			const { lock, unlock } = optIn( 'consent', 'package' );
			export { lock, unlock };
		`;
		write( 'bundle/lock-unlock.mjs', operations );
		const registrations = {
			'1.0.0': '{ Badge, Button }',
			'1.1.0': '{ Badge, Button, ValidatedToggleControl }',
			'1.2.0': '{ Badge, Button }',
			'1.3.0': '{ Badge, Button, [unknown]: ValidatedToggleControl }',
			'1.4.0': '{ Badge, Button, ValidatedToggleControl }',
			'1.5.0': '{ Badge, Button, ValidatedToggleControl }',
			'1.6.0': '{ Badge, Button, ValidatedToggleControl }',
		};
		for ( const [ version, registration ] of Object.entries(
			registrations
		) ) {
			const registrationImport = `import './private.mjs';`;
			write(
				`${ version }/index.mjs`,
				version === '1.6.0'
					? `${ registrationImport } import './missing.mjs';`
					: registrationImport
			);
			if ( version === '1.6.0' ) {
				write( `${ version }/missing.d.mts`, 'export {};' );
			}
			write( `${ version }/lock-unlock.mjs`, operations );
			const lockCall =
				version === '1.4.0'
					? `const members = ${ registration }; lock( controls, members );`
					: `lock( controls, ${ registration } );`;
			write(
				`${ version }/private.mjs`,
				`
				import { lock } from './lock-unlock.mjs';
				const controls = {};
				${ lockCall }
				${ version === '1.5.0' ? 'lock( controls, { Badge } );' : '' }
				throw new Error('The package must never execute.');
				`
			);
		}

		const results = await checkPeerRanges(
			{
				async registry() {
					return {
						versions: Object.fromEntries(
							Object.keys( registrations ).map( ( version ) => [
								version,
								{},
							] )
						),
					};
				},
				async package( name, version ) {
					return {
						directory: join(
							root,
							name === 'bundle' ? 'bundle' : version
						),
						manifest: {
							name,
							version,
							exports: {
								[ name === 'bundle' ? '.' : './controls' ]:
									'./index.mjs',
							},
							...( name === 'bundle' && {
								dependencies: {
									'@wordpress/components': '^1.1.0',
								},
							} ),
						},
					};
				},
			},
			{ name: 'bundle', version: '2.0.0' },
			{ bundledRequests: new Set() }
		);
		const missing = {
			status: 'fail',
			reason: '@wordpress/components/controls does not register ValidatedToggleControl in its lock() call.',
		};
		expect( results.dependencies ).toMatchObject( [
			{
				name: '@wordpress/components',
				requires: [
					{
						request: '@wordpress/components/controls',
						names: [],
						privateMembers: [
							'Badge',
							'Button',
							'ValidatedToggleControl',
						],
					},
				],
				minimumVerified: '1.1.0',
				suggestedPeerRange: '1.1.0 || 1.4.0',
				status: 'verified',
				checked: [
					{ version: '1.0.0', ...missing },
					{ version: '1.1.0', status: 'pass' },
					{ version: '1.2.0', ...missing },
					{ version: '1.3.0', status: 'unverified' },
					{ version: '1.4.0', status: 'pass' },
					{
						version: '1.5.0',
						status: 'unverified',
						reason: 'Found multiple private API lock() calls.',
					},
					{
						version: '1.6.0',
						status: 'unverified',
						reason: 'Could not resolve ./missing.mjs in index.mjs.',
					},
				],
			},
		] );
	} finally {
		rmSync( root, { recursive: true, force: true } );
	}
} );
