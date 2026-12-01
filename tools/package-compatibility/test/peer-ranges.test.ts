import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { checkPeerRanges } from '../lib/peer-ranges.ts';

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

it( 'excludes releases that removed a locked member and leaves dynamic registrations unverified', async () => {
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
			import { unlock as read } from './operations.mjs';
			import * as operations from './operations.mjs';
			const { ValidatedToggleControl: Toggle } = read( controls );
			const unlocked = operations.unlock( components['privateApis'] );
			const { privateApis: otherControls } = components;
			export const App = () => [ Toggle, unlocked['Button'], read( otherControls ).Badge ];
			throw new Error('The package must never execute.');
			`
		);
		const operations = `
			import { __dangerousOptInToUnstableAPIsOnlyForCoreModules as optIn } from '@wordpress/private-apis';
			export const { lock, unlock } = optIn( 'consent', 'package' );
		`;
		write( 'bundle/operations.mjs', operations );
		const registrations = {
			'1.0.0': '{ Badge, Button }',
			'1.1.0': '{ Badge, Button, ValidatedToggleControl }',
			'1.2.0': '{ Badge, Button }',
			'1.3.0': '{ Badge, Button, [unknown]: ValidatedToggleControl }',
			'1.4.0': '{ Badge, Button, ValidatedToggleControl }',
		};
		for ( const [ version, registration ] of Object.entries(
			registrations
		) ) {
			write(
				`${ version }/index.mjs`,
				`import { controls } from './private.mjs'; export { controls as privateApis };`
			);
			write( `${ version }/operations.mjs`, operations );
			write(
				`${ version }/private.mjs`,
				`
				import { lock as register } from './operations.mjs';
				export const controls = {};
				const members = ${ registration };
				register( controls, members );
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
			reason: '@wordpress/components/controls does not lock ValidatedToggleControl in privateApis.',
		};
		expect( results.dependencies ).toMatchObject( [
			{
				name: '@wordpress/components',
				requires: [
					{
						request: '@wordpress/components/controls',
						names: [ 'privateApis' ],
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
				],
			},
		] );
	} finally {
		rmSync( root, { recursive: true, force: true } );
	}
} );
