import { spawnSync } from 'node:child_process';
import {
	copyFileSync,
	mkdirSync,
	mkdtempSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { discoverTestFiles } from '../discover-test-files.mjs';
import { globFiles } from '../find-files.mts';
import { resolvePackageBin } from '../resolve-package-bin.mjs';
import { resolveTypeRoots } from '../resolve-type-roots.mjs';
import {
	collectJestInfrastructureEntries,
	findVitestIsolationOptOuts,
	validateRoutingScripts,
	validateVitestCleanupConfig,
	validateVitestShuffleScripts,
} from '../test-infrastructure-policy.mjs';

const temporaryDirectories = [];

function createTemporaryDirectory() {
	const directory = mkdtempSync(
		path.join( tmpdir(), 'gutenberg-test-infrastructure-' )
	);
	temporaryDirectories.push( directory );
	return directory;
}

function writeJson( filename, value ) {
	mkdirSync( path.dirname( filename ), { recursive: true } );
	writeFileSync( filename, `${ JSON.stringify( value, null, 2 ) }\n` );
}

function writeModulePackage( directory, packageJson, files ) {
	writeJson( path.join( directory, 'package.json' ), {
		type: 'module',
		...packageJson,
	} );
	for ( const [ filename, source ] of Object.entries( files ) ) {
		writeFileSync( path.join( directory, filename ), source );
	}
}

afterEach( () => {
	for ( const directory of temporaryDirectories.splice( 0 ) ) {
		rmSync( directory, { force: true, recursive: true } );
	}
} );

describe( 'test file discovery', () => {
	it( 'includes hidden test files and tests within hidden directories', () => {
		const directory = createTemporaryDirectory();
		for ( const file of [
			'.hidden/test/example.mts',
			'example/.nested.test.tsx',
			'example/__tests__/.nested.ts',
			'example/test/.nested.cts',
		] ) {
			writeJson( path.join( directory, file ), {} );
		}

		expect( discoverTestFiles( directory ) ).toEqual( [
			'.hidden/test/example.mts',
			'example/.nested.test.tsx',
			'example/__tests__/.nested.ts',
			'example/test/.nested.cts',
		] );
	} );

	it( 'skips generated files and directories whose names match tests', () => {
		const directory = createTemporaryDirectory();
		for ( const file of [
			'example/build/test.js',
			'example/test/types.d.mts',
			'node_modules/example/test.ts',
			'packages/e2e-tests/example.test.ts',
			'valid.test.js',
		] ) {
			writeJson( path.join( directory, file ), {} );
		}
		mkdirSync( path.join( directory, 'directory.test.ts' ) );

		expect( discoverTestFiles( directory ) ).toEqual( [ 'valid.test.js' ] );
	} );

	it( 'excludes matching directories and files under ignored paths', () => {
		const directory = createTemporaryDirectory();
		writeJson( path.join( directory, 'included/package.json' ), {} );
		writeJson(
			path.join( directory, 'included/node_modules/package.json' ),
			{}
		);
		mkdirSync( path.join( directory, 'package.json' ) );

		expect(
			globFiles( '**/package.json', directory, [ '**/node_modules/**' ] )
		).toEqual( [ path.join( 'included', 'package.json' ) ] );
	} );
} );

describe( 'test infrastructure policy', () => {
	it( 'requires exact root and workspace routing scripts', () => {
		expect(
			validateRoutingScripts(
				{
					scripts: { 'test:unit:routing': 'echo --' },
				},
				{
					scripts: {
						'test:unit:routing':
							'node scripts/validate-test-routing.mjs',
					},
				}
			)
		).toEqual( [
			'package.json: scripts.test:unit:routing must be exactly `npm run --workspace @wordpress/unit-tests test:unit:routing --`',
		] );
		expect(
			validateRoutingScripts(
				{
					scripts: {
						'test:unit:routing':
							'npm run --workspace @wordpress/unit-tests test:unit:routing --',
					},
				},
				{
					scripts: { 'test:unit:routing': 'echo' },
				}
			)
		).toEqual( [
			'test/unit/package.json: scripts.test:unit:routing must be exactly `node scripts/validate-test-routing.mjs`',
		] );
		expect(
			validateRoutingScripts(
				{
					scripts: {
						'test:unit:routing':
							'npm run --workspace @wordpress/unit-tests test:unit:routing --',
					},
				},
				{
					scripts: {
						'test:unit:routing':
							'node scripts/validate-test-routing.mjs',
					},
				}
			)
		).toEqual( [] );
	} );

	it( 'inventories Jest-only configuration, dependencies, and commands', () => {
		const files = [
			'.github/workflows/test.yml',
			'packages/example/jest.config.js',
			'packages/example/package.json',
		];
		const sources = {
			'.github/workflows/test.yml':
				'"run": npm run test:unit:jest -- --runInBand\n',
			'packages/example/jest.config.js': 'module.exports = {};\n',
			'packages/example/package.json': JSON.stringify( {
				jest: {},
				devDependencies: {
					'@jest/globals': '^30.0.0',
					'@testing-library/jest-dom': '^6.9.1',
					'@types/jest': '^30.0.0',
					'eslint-plugin-jest-dom': '^5.10.1',
					'legacy-test': 'npm:@types/jest@^30.0.0',
					'test-runner': 'npm:jest@^30.0.0',
				},
				scripts: {
					test: 'wp-scripts test-unit-jest --config jest.config.js',
					vitest: 'npm run test:unit:vitest',
					watch: 'npm run test:unit:jest -- --watch',
					unit: 'npm run test:unit',
					public: 'wp-scripts test-unit-js',
				},
			} ),
		};

		expect(
			collectJestInfrastructureEntries(
				files,
				( file ) => sources[ file ] ?? null
			)
		).toEqual( [
			'command:.github/workflows/test.yml=npm run test:unit:jest -- --runInBand',
			'command:packages/example/package.json:scripts.test=wp-scripts test-unit-jest --config jest.config.js',
			'command:packages/example/package.json:scripts.watch=npm run test:unit:jest -- --watch',
			'config:packages/example/jest.config.js',
			'config:packages/example/package.json:jest',
			'dependency:packages/example/package.json:devDependencies.@jest/globals',
			'dependency:packages/example/package.json:devDependencies.@types/jest',
			'dependency:packages/example/package.json:devDependencies.eslint-plugin-jest-dom',
			'dependency:packages/example/package.json:devDependencies.legacy-test',
			'dependency:packages/example/package.json:devDependencies.test-runner',
		] );
	} );

	it( 'requires file and test-order shuffling without a fixed seed', () => {
		const validRootPackageJson = {
			scripts: {
				'test:unit:vitest:shuffled':
					'npm run --workspace @wordpress/unit-tests test:unit:vitest:shuffled --',
			},
		};
		const validUnitTestPackageJson = {
			scripts: {
				'test:unit:vitest:shuffled':
					'npm run test:unit:vitest -- --sequence.shuffle.files --sequence.shuffle.tests',
			},
		};

		expect(
			validateVitestShuffleScripts(
				{
					scripts: {
						'test:unit:vitest:shuffled':
							'npm run --workspace @wordpress/unit-tests test:unit:vitest:shuffled',
					},
				},
				validUnitTestPackageJson
			)
		).toEqual( [
			'package.json: scripts.test:unit:vitest:shuffled must be exactly `npm run --workspace @wordpress/unit-tests test:unit:vitest:shuffled --`',
		] );
		for ( const command of [
			'npm run test:unit:vitest -- --sequence.shuffle.files',
			'npm run test:unit:vitest -- --sequence.shuffle.tests',
			'npm run test:unit:vitest -- --sequence.shuffle',
			'npm run test:unit:vitest -- --sequence.shuffle.files --sequence.shuffle.tests --sequence.seed=80855',
		] ) {
			expect(
				validateVitestShuffleScripts( validRootPackageJson, {
					scripts: { 'test:unit:vitest:shuffled': command },
				} )
			).toEqual( [
				'test/unit/package.json: scripts.test:unit:vitest:shuffled must be exactly `npm run test:unit:vitest -- --sequence.shuffle.files --sequence.shuffle.tests`',
			] );
		}
		expect(
			validateVitestShuffleScripts(
				validRootPackageJson,
				validUnitTestPackageJson
			)
		).toEqual( [] );
	} );
} );

describe( 'runner isolation policy', () => {
	it( 'reports command surfaces that disable module isolation', () => {
		const rootDir = createTemporaryDirectory();
		writeJson( path.join( rootDir, 'package.json' ), {
			scripts: {
				test: 'vitest --no-isolate',
				'test:browser': 'vitest --browser.isolate=false',
			},
		} );
		mkdirSync( path.join( rootDir, '.github/workflows' ), {
			recursive: true,
		} );
		mkdirSync( path.join( rootDir, '.github/actions/run-tests' ), {
			recursive: true,
		} );
		writeFileSync(
			path.join( rootDir, 'vitest.config.mjs' ),
			`const isolate = true;
export default {
	test: {
		isolate,
		projects: [
			{ test: { browser: { [ 'isolate' ]: false } } },
			{ test: { isolate: true } },
		],
	},
};
`
		);
		writeFileSync(
			path.join( rootDir, '.github/workflows/test.yml' ),
			'\'run\': "vitest --no-isolate"\n'
		);
		writeFileSync(
			path.join( rootDir, '.github/actions/run-tests/action.yml' ),
			'run: |-\n  vitest --isolate \\\n    false\n'
		);

		expect( findVitestIsolationOptOuts( rootDir ) ).toEqual( [
			'.github/actions/run-tests/action.yml:1 disables Vitest module isolation: vitest --isolate false',
			'.github/workflows/test.yml:1 disables Vitest module isolation: vitest --no-isolate',
			'package.json:scripts.test disables Vitest module isolation: vitest --no-isolate',
			'package.json:scripts.test:browser disables Vitest module isolation: vitest --browser.isolate=false',
			'vitest.config.mjs:4 must set isolate to the literal value true',
			'vitest.config.mjs:6 must set isolate to the literal value true',
		] );
	} );

	it( 'requires every supported Vitest cleanup default', () => {
		expect(
			validateVitestCleanupConfig( {
				test: { globals: true, projects: [] },
			} )
		).toEqual(
			expect.arrayContaining( [
				'test/unit/vitest.config.mjs: test.isolate must be true',
				'test/unit/vitest.config.mjs: test.mockReset must be true',
				'test/unit/vitest.config.mjs: test.clearMocks must remain false while test.mockReset is true',
				'test/unit/vitest.config.mjs: test.globals must remain false',
			] )
		);
	} );

	it( 'requires every Vitest project to inherit the shared defaults', () => {
		expect(
			validateVitestCleanupConfig( {
				test: {
					globals: false,
					isolate: true,
					mockReset: true,
					restoreMocks: true,
					unstubEnvs: true,
					unstubGlobals: true,
					projects: [ { extends: false, test: { name: 'escape' } } ],
				},
			} )
		).toContain(
			'test/unit/vitest.config.mjs: escape must set extends: true to inherit the shared isolation defaults'
		);
	} );
} );

describe( 'non-hoisted Vitest infrastructure', () => {
	it( 'resolves type roots from the workspace that owns them', () => {
		const rootDir = createTemporaryDirectory();
		const workspaceDir = path.join( rootDir, 'test/unit' );
		const typeRoot = path.join( workspaceDir, 'node_modules/@types' );
		writeJson( path.join( workspaceDir, 'package.json' ), {} );
		writeJson( path.join( typeRoot, 'fixture/package.json' ), {
			name: '@types/fixture',
			version: '1.0.0',
		} );
		const workspaceRequire = createRequire(
			path.join( workspaceDir, 'package.json' )
		);

		expect(
			resolveTypeRoots( [ 'fixture', 'missing' ], ( specifier ) =>
				workspaceRequire.resolve( specifier )
			)
		).toEqual( [ realpathSync( typeRoot ) ] );
	} );

	it( 'loads the real setup without the jest-dom Vitest entry point', () => {
		const rootDir = createTemporaryDirectory();
		const workspaceDir = path.join( rootDir, 'test/unit' );
		const storeDir = path.join( rootDir, 'store' );
		const configDir = path.join( workspaceDir, 'config' );
		const sourceConfigDir = path.resolve(
			import.meta.dirname,
			'../../config'
		);
		mkdirSync( path.join( configDir, 'matchers' ), { recursive: true } );
		for ( const filename of [
			'testing-library.vitest.js',
			'matchers/to-be-positioned-popover.vitest.js',
		] ) {
			copyFileSync(
				path.join( sourceConfigDir, filename ),
				path.join( configDir, filename )
			);
		}

		const vitestStore = path.join( storeDir, 'vitest' );
		writeModulePackage(
			vitestStore,
			{ name: 'vitest', exports: './index.js' },
			{
				'index.js': `
export const expect = Object.assign( () => ( {} ), { extend() {} } );
export const vi = {};
export const afterAll = () => {};
export const afterEach = () => {};
export const beforeAll = () => {};
`,
			}
		);
		const jestDomStore = path.join( storeDir, 'jest-dom' );
		writeModulePackage(
			jestDomStore,
			{
				name: '@testing-library/jest-dom',
				exports: {
					'./matchers': './matchers.js',
					'./vitest': './vitest.js',
				},
			},
			{
				'matchers.js': 'export function toBeInTheDocument() {}\n',
				'vitest.js':
					"import { expect } from 'vitest';\nexpect.extend( {} );\n",
			}
		);
		const reactStore = path.join( storeDir, 'testing-library-react' );
		writeModulePackage(
			reactStore,
			{ name: '@testing-library/react', exports: './index.js' },
			{ 'index.js': 'export function cleanup() {}\n' }
		);

		const nodeModules = path.join( workspaceDir, 'node_modules' );
		mkdirSync( path.join( nodeModules, '@testing-library' ), {
			recursive: true,
		} );
		symlinkSync( vitestStore, path.join( nodeModules, 'vitest' ), 'dir' );
		symlinkSync(
			jestDomStore,
			path.join( nodeModules, '@testing-library/jest-dom' ),
			'dir'
		);
		symlinkSync(
			reactStore,
			path.join( nodeModules, '@testing-library/react' ),
			'dir'
		);
		writeJson( path.join( workspaceDir, 'package.json' ), {
			type: 'module',
		} );
		writeFileSync(
			path.join( workspaceDir, 'load-setup.mjs' ),
			"import './config/testing-library.vitest.js';\n"
		);
		writeFileSync(
			path.join( workspaceDir, 'load-jest-dom-vitest.mjs' ),
			"import '@testing-library/jest-dom/vitest';\n"
		);
		const loaderPath = path.join( workspaceDir, 'extension-loader.mjs' );
		writeFileSync(
			loaderPath,
			`export async function resolve( specifier, context, nextResolve ) {
	try {
		return await nextResolve( specifier, context );
	} catch ( error ) {
		if ( specifier.startsWith( '.' ) && specifier.endsWith( '.vitest' ) ) {
			return nextResolve( \`${ '${specifier}' }.js\`, context );
		}
		throw error;
	}
}
`
		);

		const legacyResult = spawnSync(
			process.execPath,
			[ path.join( workspaceDir, 'load-jest-dom-vitest.mjs' ) ],
			{ encoding: 'utf8' }
		);
		const setupResult = spawnSync(
			process.execPath,
			[
				'--no-warnings',
				`--experimental-loader=${ pathToFileURL( loaderPath ).href }`,
				path.join( workspaceDir, 'load-setup.mjs' ),
			],
			{ encoding: 'utf8' }
		);

		expect( legacyResult.status ).not.toBe( 0 );
		expect( `${ legacyResult.stdout }${ legacyResult.stderr }` ).toContain(
			"Cannot find package 'vitest'"
		);
		expect( `${ setupResult.stdout }${ setupResult.stderr }` ).toBe( '' );
		expect( setupResult.status ).toBe( 0 );
	} );

	it( 'type-checks Gutenberg matcher augmentation with workspace-local Vitest', () => {
		const rootDir = createTemporaryDirectory();
		const workspaceDir = path.join( rootDir, 'test/unit' );
		const vitestDir = path.join( workspaceDir, 'node_modules/vitest' );
		const jestDomDir = path.join(
			workspaceDir,
			'node_modules/@testing-library/jest-dom'
		);
		const typingsDir = path.join(
			workspaceDir,
			'typings/gutenberg-vitest-test-env'
		);
		mkdirSync( vitestDir, { recursive: true } );
		mkdirSync( jestDomDir, { recursive: true } );
		mkdirSync( typingsDir, { recursive: true } );
		writeJson( path.join( workspaceDir, 'package.json' ), {
			type: 'module',
		} );
		writeJson( path.join( vitestDir, 'package.json' ), {
			name: 'vitest',
			version: '5.0.0',
			types: 'index.d.ts',
		} );
		writeFileSync(
			path.join( vitestDir, 'index.d.ts' ),
			'export interface AsymmetricMatcher { asymmetricMatch(value: unknown): boolean; }\nexport interface Matchers<R extends void | Promise<void> = void | Promise<void>, T = unknown> {}\nexport interface Assertion<R extends void | Promise<void> = void, T = unknown> extends Matchers<R, T> { toBe(value: unknown): R; }\nexport declare const vi: unknown;\nexport declare function expect<T>(value: T): Assertion<void, T>;\nexport declare namespace expect { function stringContaining(value: string): AsymmetricMatcher; }\n'
		);
		writeJson( path.join( jestDomDir, 'package.json' ), {
			name: '@testing-library/jest-dom',
			version: '1.0.0',
			exports: {
				'./matchers': {
					types: './matchers.d.ts',
				},
			},
		} );
		writeFileSync(
			path.join( jestDomDir, 'matchers.d.ts' ),
			'export interface TestingLibraryMatchers<E, R> { toBeVisible(): R; toHaveAccessibleName(expected?: E | RegExp | string): R; }\n'
		);
		copyFileSync(
			path.resolve(
				import.meta.dirname,
				'../../../../tools/monorepo/typings/gutenberg-vitest-test-env/index.d.ts'
			),
			path.join( typingsDir, 'index.d.ts' )
		);
		writeFileSync(
			path.join( workspaceDir, 'matcher.test.ts' ),
			"import { expect } from 'vitest';\nexpect( {} ).toHaveWarned();\nexpect( document.body ).toBeVisible();\nexpect( document.body ).toHaveAccessibleName( expect.stringContaining( 'body' ) );\n"
		);
		writeJson( path.join( workspaceDir, 'tsconfig.json' ), {
			compilerOptions: {
				lib: [ 'ES2022', 'DOM' ],
				module: 'NodeNext',
				moduleResolution: 'NodeNext',
				noEmit: true,
				strict: true,
				typeRoots: [ path.join( workspaceDir, 'typings' ) ],
				types: [ 'gutenberg-vitest-test-env' ],
			},
			files: [ path.join( workspaceDir, 'matcher.test.ts' ) ],
		} );

		const result = spawnSync(
			process.execPath,
			[
				resolvePackageBin( 'typescript', 'tsc6' ),
				'--project',
				path.join( workspaceDir, 'tsconfig.json' ),
				'--pretty',
				'false',
			],
			{ encoding: 'utf8' }
		);

		expect( `${ result.stdout }${ result.stderr }` ).toBe( '' );
		expect( result.status ).toBe( 0 );
	} );
} );
