import { createRequire } from 'module';
import { globSync } from 'node:fs';
import { dirname, join, posix, resolve, sep } from 'path';
import globals from 'globals';
import eslintCommentsPlugin from '@eslint-community/eslint-plugin-eslint-comments';
import storybookPlugin from 'eslint-plugin-storybook';
import reactHooksPlugin from 'eslint-plugin-react-hooks';
import jestDomPlugin from 'eslint-plugin-jest-dom';
import testingLibraryPlugin from 'eslint-plugin-testing-library';
import tseslint from 'typescript-eslint';
import wpBuildConfig from '../../packages/wp-build/eslint-overrides.cjs';
import useTypeScript from './rules/use-typescript.mjs';
import noBroadComponentSuppression from './rules/no-broad-component-suppression.mjs';
import componentsImportAliases from './components-import-aliases.mjs';
import {
	discoverTestFiles,
	getVitestTestsByProject,
} from '../../test/unit/scripts/discover-test-files.mjs';
const require = createRequire( import.meta.url );
const rootDir = resolve( import.meta.dirname, '../..' );
const wpPlugin = require( '@wordpress/eslint-plugin' );
const gutenbergPlugin = {
	rules: {
		'use-typescript': useTypeScript,
		'no-broad-component-suppression': noBroadComponentSuppression,
	},
};
const gutenbergStorybookPlugin = {
	rules: {
		'no-non-module-stylesheet-imports': require( '../../storybook/eslint/no-non-module-stylesheet-imports.js' ),
	},
};
const vitestTestsByProject = getVitestTestsByProject(
	discoverTestFiles( rootDir )
);
const vitestTestPatterns = Object.values( vitestTestsByProject ).flat();
const vitestJsdomTestPatterns = vitestTestsByProject.jsdom;
const vitestBrowserTestPatterns = vitestTestsByProject.browser;
// Prefer the installed React version for linting, but fall back to the detected version.
let reactVersion = 'detect';
try {
	reactVersion = require( 'react/package.json' ).version;
} catch {}

/**
 * ESLint v10 forbids redefining a plugin under the same key unless the
 * reference is strictly identical. Because the `@wordpress/eslint-plugin`
 * configs are assembled from separate sub-configs that each carry their own
 * copy of the plugin object, we normalise them here so that every occurrence
 * of the same plugin name resolves to a single shared reference.
 *
 * @param {Object[]} configs Flat config array.
 * @return {Object[]} Configs with plugin references deduplicated.
 */
function dedupePlugins( configs ) {
	/** @type {Record<string,Object>} */
	const seen = Object.create( null );
	return configs.map( ( config ) => {
		if ( ! config.plugins ) {
			return config;
		}
		const plugins = {};
		for ( const [ name, plugin ] of Object.entries( config.plugins ) ) {
			if ( name in seen ) {
				plugins[ name ] = seen[ name ];
			} else {
				seen[ name ] = plugin;
				plugins[ name ] = plugin;
			}
		}
		return { ...config, plugins };
	} );
}

/*
 * Extension globs. Node runs `.mts` and `.cts` through type stripping, so they
 * are linted wherever `.ts` is.
 */
const SCRIPT_EXT = '@([cm]js|[cm]ts|js|jsx|ts|tsx)';
const TS_EXT = '@([cm]ts|ts|tsx)';
const SCRIPT_EXT_NO_JSX = '@([cm]js|[cm]ts|js|ts)';
const JS_EXT = '@([cm]js|js|jsx)';

const vitestLintFiles = [
	...vitestTestPatterns,
	`**/test/**/*.${ SCRIPT_EXT }`,
	`**/__tests__/**/*.${ SCRIPT_EXT }`,
	`test/unit/config/**/*.${ SCRIPT_EXT }`,
	'packages/block-serialization-spec-parser/shared-tests.js',
];
const vitestLintIgnores = [
	'test/e2e/**',
	'test/performance/**',
	'test/storybook-playwright/**',
	'test/ai-development/**',
	'**/fixtures/**',
];

/**
 * The list of patterns matching files used only for development purposes.
 *
 * @type {string[]}
 */
const developmentFiles = [
	'**/benchmark/**/*.js',
	`**/@(__mocks__|__tests__|test)/**/*.${ SCRIPT_EXT }`,
	`**/@(storybook|stories)/**/*.${ SCRIPT_EXT }`,
	'packages/babel-preset-default/bin/**/*.js',
	`packages/theme/bin/**/*.${ SCRIPT_EXT }`,
	'packages/theme/terrazzo.config.ts',
];

// ESLint `files` patterns need `/` separators.
const toPosixPath = ( fileName ) => fileName.replaceAll( sep, '/' );

// All files from packages that have types provided with TypeScript.
const typedFiles = globSync( 'packages/*/package.json', {
	cwd: rootDir,
} )
	.map( toPosixPath )
	.sort()
	.filter( ( fileName ) => require( join( rootDir, fileName ) ).types )
	.map( ( fileName ) => fileName.replace( 'package.json', '**/*.{js,jsx}' ) );

/*
 * Every workspace is expected to be written in TypeScript, with the following
 * exceptions:
 *
 * - Workspaces that don't have a `tsconfig.json` TypeScript configuration.
 * - Packages published to NPM, where the published code can stay JavaScript so
 *   that it can be run in versions of Node.js without support for TypeScript
 *   syntax. Their source code, tests, and unpublished files are TypeScript.
 */
const { workspaces } = require( join( rootDir, 'package.json' ) );
const typeScriptWorkspaces = globSync(
	workspaces
		.filter( ( pattern ) => ! pattern.startsWith( '!' ) )
		.map( ( pattern ) => `${ pattern }/tsconfig.json` ),
	{ cwd: rootDir }
)
	.map( toPosixPath )
	.sort()
	.map( ( fileName ) => dirname( fileName ) );
const typeScriptPackages = typeScriptWorkspaces.filter( ( dir ) =>
	dir.startsWith( 'packages/' )
);
const typeScriptOnlyFiles = typeScriptWorkspaces.map( ( dir ) =>
	dir.startsWith( 'packages/' )
		? `${ dir }/@(src|test)/**/*.${ JS_EXT }`
		: `${ dir }/**/*.${ JS_EXT }`
);
// What npm publishes from each package: `files`, `bin`, and `main`. A public
// package without `files` publishes everything. Negated `files` entries stay
// negated, so that what they exclude is not treated as published.
const publishedPackagePaths = typeScriptPackages.flatMap( ( dir ) => {
	const {
		private: isPrivate,
		files = isPrivate ? [] : [ '**' ],
		bin = {},
		main,
	} = require( join( rootDir, dir, 'package.json' ) );
	return [
		...files,
		// npm always publishes these, so they go after the negated entries.
		...( typeof bin === 'string' ? [ bin ] : Object.values( bin ) ),
		...( main ? [ main ] : [] ),
	].flatMap( ( entry ) => {
		const negation = entry.startsWith( '!' ) ? '!' : '';
		const path = posix.join( dir, entry.slice( negation.length ) );
		return [ `${ negation }${ path }`, `${ negation }${ path }/**` ];
	} );
} );

// All files from bundled packages: packages not registered as WordPress
// scripts or script modules, which plugins therefore compile into their own
// bundles when importing them via npm.
const bundledPackageFiles = globSync( 'packages/*/package.json', {
	cwd: rootDir,
} )
	.map( toPosixPath )
	.sort()
	.filter( ( fileName ) => {
		const pkg = require( join( rootDir, fileName ) );
		return ! pkg.wpScript && ! pkg.wpScriptModuleExports;
	} )
	.map( ( fileName ) => fileName.replace( 'package.json', '**' ) );

const restrictedImports = [
	{
		name: 'framer-motion',
		message:
			'Please use the Framer Motion API through `@wordpress/components` instead.',
	},
	{
		name: 'lodash',
		message: 'Please use native functionality instead.',
	},
	{
		name: '@ariakit/react',
		message:
			'Please use Ariakit API through `@wordpress/components` instead.',
	},
	{
		name: 'redux',
		importNames: [ 'combineReducers' ],
		message: 'Please use `combineReducers` from `@wordpress/data` instead.',
	},
	{
		name: '@emotion/css',
		message:
			'Please use SCSS Modules for styles and `clsx` to compose class names.',
	},
	{
		name: '@wordpress/edit-post',
		message:
			"edit-post is a WordPress top level package that shouldn't be imported into other packages",
	},
	{
		name: '@wordpress/edit-site',
		message:
			"edit-site is a WordPress top level package that shouldn't be imported into other packages",
	},
	{
		name: '@wordpress/edit-widgets',
		message:
			"edit-widgets is a WordPress top level package that shouldn't be imported into other packages",
	},
	{
		name: 'classnames',
		message:
			"Please use `clsx` instead. It's a lighter and faster drop-in replacement for `classnames`.",
	},
	{
		name: '@base-ui/react',
		message:
			'Avoid using Base UI directly. Consider a new `@wordpress/ui` component instead.',
	},
	{
		name: '@wordpress/theme',
		importNames: [ 'privateApis' ],
		message:
			'Do not import private or unstable APIs from `@wordpress/theme`; these exports will be removed in WordPress 7.3.',
	},
];

// Restrictions applied to every bundled package: a plugin bundling such a
// package compiles a second copy of private-apis, which cannot unlock objects
// locked by the WordPress copy and throws at runtime. Existing usage is
// grandfathered in `tools/eslint/suppressions.json` and may only shrink.
const privateApisRestrictedImport = {
	name: '@wordpress/private-apis',
	message:
		'Bundled packages may be compiled into plugin bundles via npm, where a second copy of private-apis cannot unlock objects locked by the WordPress copy and throws at runtime.',
};
const lockUnlockRestrictedPattern = {
	group: [ '**/lock-unlock', '**/lock-unlock.*' ],
	message:
		'This module wraps @wordpress/private-apis, which bundled packages must not depend on: a plugin bundling this package compiles a second copy of private-apis that cannot unlock objects locked by the WordPress copy and throws at runtime.',
};

const useIsomorphicLayoutEffectRestrictedImport = {
	name: '@wordpress/element',
	importNames: [ 'useLayoutEffect' ],
	message:
		'Use `useIsomorphicLayoutEffect` from `@wordpress/compose` instead. It keeps layout effect behavior in the browser while avoiding SSR warnings.',
};

// Common `no-restricted-imports` configuration for `@wordpress/ui` paths,
// which occur across multiple override configs. The exclusion here allows
// Base UI to be imported directly in `@wordpress/ui`, which is the intended
// abstraction layer for BaseUI components.
const UI_RESTRICTED_IMPORTS = {
	paths: [
		...restrictedImports.filter(
			( { name } ) => name !== '@base-ui/react'
		),
		useIsomorphicLayoutEffectRestrictedImport,
		// `@wordpress/ui` is a bundled package, but its overrides below would
		// replace the bundled-packages override, so the restriction is
		// re-applied here.
		privateApisRestrictedImport,
	],
	patterns: [ lockUnlockRestrictedPattern ],
};

const noStringLiteralIds = {
	selector: 'JSXAttribute[name.name="id"][value.type="Literal"]',
	message: 'Do not use string literals for IDs; use useId hook instead.',
};

const restrictedSyntax = [
	{
		selector:
			'CallExpression[callee.object.name="page"][callee.property.name="waitFor"]',
		message:
			'This method is deprecated. You should use the more explicit API methods available.',
	},
	{
		selector:
			'CallExpression[callee.object.name="page"][callee.property.name="waitForTimeout"]',
		message: 'Prefer page.waitForSelector instead.',
	},
	noStringLiteralIds,
	{
		selector: 'JSXAttribute[name.name="__nextHasNoMarginBottom"]',
		message: 'The `__nextHasNoMarginBottom` prop is no longer needed.',
	},
	...[
		'BorderBoxControl',
		'BorderControl',
		'BoxControl',
		'ComboboxControl',
		'CustomSelectControl',
		'FocalPointPicker',
		'FontAppearanceControl',
		'FontFamilyControl',
		'FontSizePicker',
		'FormFileUpload',
		'FormTokenField',
		'InputControl',
		'LetterSpacingControl',
		'LineHeightControl',
		'NumberControl',
		'QueryControls',
		'RangeControl',
		'Radio',
		'SearchControl',
		'SelectControl',
		'TextControl',
		'TextIndentControl',
		'ToggleGroupControl',
		'TreeSelect',
		'UnitControl',
	].map( ( componentName ) => ( {
		selector: `JSXOpeningElement[name.name="${ componentName }"] > JSXAttribute[name.name="__next40pxDefaultSize"]`,
		message: `The \`__next40pxDefaultSize\` prop is no longer needed on \`${ componentName }\`.`,
	} ) ),
	{
		selector:
			'CallExpression[callee.name="withDispatch"] > :function > BlockStatement > :not(VariableDeclaration,ReturnStatement)',
		message:
			'withDispatch must return an object with consistent keys. Avoid performing logic in `mapDispatchToProps`.',
	},
	{
		selector:
			'LogicalExpression[operator="&&"][left.property.name="length"][right.type="JSXElement"]',
		message:
			'Avoid truthy checks on length property rendering, as zero length is rendered verbatim.',
	},
	{
		selector:
			'CallExpression[callee.name=/^(__|_x|_n|_nx)$/] > Literal[value=/toggle\\b/i]',
		message: "Avoid using the verb 'Toggle' in translatable strings",
	},
	{
		selector:
			'CallExpression[callee.name=/^(__|_x|_n|_nx)$/] > Literal[value=/(?<![-\\w])sidebar(?![-\\w])/i]',
		message:
			"Avoid using the word 'sidebar' in translatable strings. Consider using 'panel' instead.",
	},
];

export default dedupePlugins( [
	// Global ignores (replaces .eslintignore).
	{
		ignores: [
			'**/.cache/**',
			'**/build/**',
			'**/build-module/**',
			'**/build-types/**',
			'**/build-wp/**',
			'**/node_modules/**',
			'packages/block-serialization-spec-parser/parser.js',
			'packages/global-styles-ui/src/font-library/lib/**',
			'packages/icons/src/library/*.tsx',
			'packages/video-conversion/src/worker-code.ts',
			'packages/vips/src/worker-code.ts',
			'**/vendor/**',
			// Generated by @wordpress/create-block during CI build tests.
			'example-*/',
		],
	},
	/*
	 * ESLint's default file discovery covers only `.js`, `.mjs` and `.cjs`.
	 * Every other extension has to be named before any config below applies.
	 */
	{ files: [ '**/*.jsx', '**/*.mts', '**/*.cts' ] },

	// Base recommended config from @wordpress/eslint-plugin.
	...wpPlugin.configs.recommended,

	// eslint-comments recommended (manually converted to flat config).
	{
		plugins: {
			'@eslint-community/eslint-comments': eslintCommentsPlugin,
			gutenberg: gutenbergPlugin,
		},
		rules: {
			...eslintCommentsPlugin.configs.recommended.rules,
			'gutenberg/no-broad-component-suppression': 'error',
		},
	},

	// Storybook recommended (array of 3).
	...storybookPlugin.configs[ 'flat/recommended' ],

	// React Hooks recommended-latest (includes React Compiler rules).
	reactHooksPlugin.configs.flat[ 'recommended-latest' ],

	// Global settings applicable to all files.
	{
		linterOptions: {
			reportUnusedDisableDirectives: 'error',
		},
		languageOptions: {
			globals: {
				wp: 'off',
				globalThis: 'readonly',
			},
		},
		settings: {
			jsdoc: {
				mode: 'typescript',
			},
			'import/resolver': require.resolve( './import-resolver.cjs' ),
		},
		rules: {
			/*
			 * `@ts-ignore` keeps silently passing even after the error it was
			 * added for is gone. Require `@ts-expect-error` instead, along with
			 * a description explaining why the suppression is needed.
			 */
			'@typescript-eslint/ban-ts-comment': [
				'error',
				{
					'ts-expect-error': 'allow-with-description',
					'ts-ignore': true,
					'ts-nocheck': true,
					'ts-check': false,
				},
			],
			'jsdoc/escape-inline-tags': 'error',
			'react/jsx-boolean-value': 'error',
			'react/jsx-curly-brace-presence': [
				'error',
				{ props: 'never', children: 'never' },
			],
			'@wordpress/wp-global-usage': 'error',
			'@wordpress/react-no-unsafe-timeout': 'error',
			'@wordpress/i18n-hyphenated-range': 'error',
			'@wordpress/i18n-no-flanking-whitespace': 'error',
			// The recommended config only warns for these heuristic rules.
			'@wordpress/i18n-no-html-wrapped-strings': 'error',
			'@wordpress/i18n-no-concatenation': 'error',
			'@wordpress/i18n-text-domain': [
				'error',
				{
					allowedTextDomain: 'default',
				},
			],
			'@wordpress/no-unsafe-wp-apis': 'off',
			'@wordpress/data-no-store-string-literals': 'error',
			'@wordpress/use-recommended-components': 'error',
			'@wordpress/use-import-as': [
				'error',
				{
					'@wordpress/components': componentsImportAliases,
				},
			],
			'@wordpress/dependency-group': [ 'error', 'never' ],
			'import/default': 'error',
			'import/named': 'error',
			'import/order': [
				'error',
				{
					groups: [
						'builtin', // Node.js built-in modules
						'external', // npm packages
						'internal', // Aliased modules
						[ 'parent', 'sibling', 'index' ], // Relative imports
					],
					'newlines-between': 'never',
					warnOnUnassignedImports: true,
				},
			],
			'no-restricted-imports': [
				'error',
				{
					paths: restrictedImports,
				},
			],
			// Note: @typescript-eslint/no-restricted-imports and
			// @typescript-eslint/consistent-type-imports are scoped to
			// TS files below since they require the TypeScript parser.
			'no-restricted-syntax': [ 'error', ...restrictedSyntax ],
			'react/jsx-filename-extension': [
				'error',
				{ extensions: [ '.tsx' ] },
			],
			'react-hooks/config': [
				'error',
				{
					environment: {
						enableTreatRefLikeIdentifiersAsRefs: true,
						validateRefAccessDuringRender: false,
					},
				},
			],
		},
		plugins: {
			'react-hooks': reactHooksPlugin,
			'@typescript-eslint': tseslint.plugin,
		},
	},

	// TypeScript-specific rules (require TS parser / type information).
	{
		files: [ `**/*.${ TS_EXT }` ],
		rules: {
			'@typescript-eslint/no-restricted-imports': [
				'error',
				{
					paths: [
						{
							name: 'react',
							message:
								'Please use React API through `@wordpress/element` instead.',
							allowTypeImports: true,
						},
					],
				},
			],
			'@typescript-eslint/consistent-type-imports': [
				'error',
				{
					prefer: 'type-imports',
					disallowTypeAnnotations: false,
				},
			],
		},
	},

	// Override: Development files — disable certain import/data rules.
	{
		files: developmentFiles,
		rules: {
			'@wordpress/data-no-store-string-literals': 'off',
		},
	},

	// Override: Fixture files are usually not run as real code and instead
	// analyzed statically, so validating dependencies is unnecessary.
	{
		files: [ '**/fixtures/**' ],
		rules: {
			'import/no-extraneous-dependencies': 'off',
			'import/no-unresolved': 'off',
		},
	},

	// Override: Package source files — forbid raw SVG elements.
	{
		files: [ 'packages/**/*.{js,jsx}' ],
		ignores: [
			'packages/block-library/src/*/save.{js,jsx}',
			...developmentFiles,
		],
		rules: {
			'react/forbid-elements': [
				'error',
				{
					forbid: [
						[ 'circle', 'Circle' ],
						[ 'g', 'G' ],
						[ 'path', 'Path' ],
						[ 'polygon', 'Polygon' ],
						[ 'rect', 'Rect' ],
						[ 'svg', 'SVG' ],
					].map( ( [ element, componentName ] ) => {
						return {
							element,
							message: `use cross-platform <${ componentName } /> component instead.`,
						};
					} ),
				},
			],
		},
	},

	// Override: TypeScript-only packages. Existing JavaScript files are
	// suppressed, so only new ones fail.
	{
		files: typeScriptOnlyFiles,
		ignores: [
			'**/fixtures/**',
			// Editors load the ESLint config with their own Node, which
			// may not strip types.
			'storybook/eslint/**',
			'tools/eslint/**',
			// Published as plain modules through package.json exports.
			'tools/react-18/**',
			'tools/react-19/**',
		],
		rules: {
			'gutenberg/use-typescript': 'error',
		},
	},

	// Override: TypeScript-only packages, outside `src/` and `test/`. Consumers
	// never run the files a package does not publish.
	{
		files: typeScriptPackages.map( ( dir ) => `${ dir }/**/*.${ JS_EXT }` ),
		ignores: [
			...publishedPackagePaths,
			'**/fixtures/**',
			// Tools such as Stylelint load their own configuration files.
			'**/.*',
		],
		rules: {
			'gutenberg/use-typescript': 'error',
		},
	},

	// Override: React src + storybook — component rules.
	{
		files: [
			`packages/*/src/**/*.${ SCRIPT_EXT }`,
			`routes/**/*.${ SCRIPT_EXT }`,
			`widgets/**/*.${ SCRIPT_EXT }`,
			`storybook/stories/**/*.${ SCRIPT_EXT }`,
		],
		rules: {
			'@wordpress/components-no-unsafe-button-disabled': 'error',
			'@wordpress/components-no-missing-40px-size-prop': 'error',
		},
	},

	// Override: React src — non-module stylesheet imports.
	{
		files: [
			`packages/*/src/**/*.${ SCRIPT_EXT }`,
			`routes/**/*.${ SCRIPT_EXT }`,
			`widgets/**/*.${ SCRIPT_EXT }`,
		],
		// Tests load styles directly instead of using WordPress's enqueue path.
		ignores: vitestLintFiles,
		rules: {
			'@wordpress/no-non-module-stylesheet-imports': 'error',
		},
	},

	// Override: Vitest files — runner-neutral jest-dom and Testing Library rules.
	{
		...jestDomPlugin.configs[ 'flat/recommended' ],
		files: vitestJsdomTestPatterns,
	},
	{
		...testingLibraryPlugin.configs[ 'flat/react' ],
		files: vitestJsdomTestPatterns,
	},
	{
		...jestDomPlugin.configs[ 'flat/recommended' ],
		files: vitestBrowserTestPatterns,
	},
	{
		...testingLibraryPlugin.configs[ 'flat/react' ],
		files: vitestBrowserTestPatterns,
		settings: {
			'testing-library/utils-module': 'off',
			'testing-library/custom-renders': 'off',
			'testing-library/custom-queries': 'off',
		},
		rules: {
			...testingLibraryPlugin.configs[ 'flat/react' ].rules,
			// Browser Mode locators are the browser-native alternative to
			// Testing Library's screen queries.
			'testing-library/prefer-screen-queries': 'off',
		},
	},
	// Preserve runner-neutral rules for test helpers and compilation fixtures.
	...[
		jestDomPlugin.configs[ 'flat/recommended' ],
		testingLibraryPlugin.configs[ 'flat/react' ],
	].map( ( config ) => ( {
		...config,
		files: [
			`**/test/**/*.${ SCRIPT_EXT }`,
			`**/__tests__/**/*.${ SCRIPT_EXT }`,
		],
		ignores: [
			`test/e2e/**/*.${ SCRIPT_EXT }`,
			`test/performance/**/*.${ SCRIPT_EXT }`,
			`test/storybook-playwright/**/*.${ SCRIPT_EXT }`,
			...vitestTestPatterns,
		],
	} ) ),
	// Use the public Vitest baseline for suites and shared unit-test helpers.
	...wpPlugin.configs[ 'test-unit' ].map( ( config ) => ( {
		...config,
		files: vitestLintFiles,
		ignores: vitestLintIgnores,
		rules: {
			...config.rules,
			'vitest/require-awaited-expect-poll': 'error',
			// These checks were enabled by Jest's baseline but are not recommended
			// Vitest rules. Keep their existing enforcement during the switch.
			'vitest/no-alias-methods': 'error',
			'vitest/no-done-callback': 'error',
			'vitest/no-test-prefixes': 'error',
			// Vitest has no no-jasmine-globals equivalent.
			'no-restricted-globals': [
				'error',
				{
					name: 'jasmine',
					message: 'Use the vi and expect APIs from Vitest instead.',
				},
				{
					name: 'spyOn',
					message: 'Use vi.spyOn() from Vitest instead.',
				},
				{
					name: 'spyOnProperty',
					message:
						'Use vi.spyOn() from Vitest with a get or set accessor instead.',
				},
				{
					name: 'fail',
					message: 'Use expect.fail() from Vitest instead.',
				},
				{
					name: 'pending',
					message:
						'Use the Vitest test context skip() method instead.',
				},
			],
		},
	} ) ),
	{
		// Dynamic imports let import/no-unresolved check JavaScript mock paths.
		// TypeScript mock imports remain owned by validateVitestPolicy.
		files: vitestLintFiles.map( ( pattern ) => [
			pattern,
			'**/*.{js,jsx,mjs,cjs}',
		] ),
		ignores: vitestLintIgnores,
		rules: {
			'vitest/prefer-import-in-mock': 'error',
		},
	},
	// Recognize only the assertion helpers used by these files. Avoid a global
	// expect* wildcard, which would also accept unrelated function calls.
	...[
		[
			'packages/components/src/flex/test/index.browser.test.tsx',
			[ 'expectCustomProperty' ],
		],
		[
			'packages/components/src/spacer/test/index.browser.test.tsx',
			[ 'expectCustomProperties' ],
		],
		[
			'packages/components/src/form-token-field/test/index.jsdom.test.tsx',
			[
				'expectTokensToBeInTheDocument',
				'expectTokensNotToBeInTheDocument',
				'expectEscapedProperly',
				'expectVisibleSuggestionsToBe',
			],
		],
		[
			'packages/block-editor/src/components/global-styles/test/dimensions-panel.jsdom.test.tsx',
			[ 'expectPlaceholderState' ],
		],
		[
			'test/unit/scripts/test/vitest-policy-rules.test.js',
			[ 'expectValid', 'expectViolation' ],
		],
	].map( ( [ file, helpers ] ) => ( {
		files: [ file ],
		rules: {
			'vitest/expect-expect': [
				'error',
				{ assertFunctionNames: [ 'expect', 'assert', ...helpers ] },
			],
		},
	} ) ),
	// This compilation fixture is transformed as source, not run as a test.
	{
		files: [ 'packages/babel-preset-default/test/fixtures/input.js' ],
		languageOptions: {
			globals: {
				describe: 'readonly',
				test: 'readonly',
				expect: 'readonly',
			},
		},
	},

	// Override: E2E test files (non-Playwright).
	...wpPlugin.configs[ 'test-e2e' ].map( ( config ) => ( {
		...config,
		files: [ 'packages/e2e-test*/**/*.js' ],
		ignores: [ 'packages/e2e-test-utils-playwright/**/*.js' ],
	} ) ),
	{
		files: [ 'packages/e2e-test*/**/*.js' ],
		ignores: [ 'packages/e2e-test-utils-playwright/**/*.js' ],
		// Preserve the previous Jest 30 lint baseline for legacy E2E code.
		// The repository no longer installs a Jest runner to detect it from.
		settings: { jest: { version: 30 } },
		rules: {
			'jest/expect-expect': 'off',
		},
	},

	// Override: Playwright tests.
	...wpPlugin.configs[ 'test-playwright' ].map( ( config ) => ( {
		...config,
		files: [
			`test/e2e/**/*.${ SCRIPT_EXT_NO_JSX }`,
			`test/performance/**/*.${ SCRIPT_EXT_NO_JSX }`,
			`packages/e2e-test-utils-playwright/**/*.${ SCRIPT_EXT_NO_JSX }`,
		],
	} ) ),
	{
		...tseslint.configs.base,
		files: [
			`test/e2e/**/*.${ SCRIPT_EXT_NO_JSX }`,
			`test/performance/**/*.${ SCRIPT_EXT_NO_JSX }`,
			`packages/e2e-test-utils-playwright/**/*.${ SCRIPT_EXT_NO_JSX }`,
		],
	},
	{
		files: [
			`test/e2e/**/*.${ SCRIPT_EXT_NO_JSX }`,
			`test/performance/**/*.${ SCRIPT_EXT_NO_JSX }`,
			`packages/e2e-test-utils-playwright/**/*.${ SCRIPT_EXT_NO_JSX }`,
		],
		languageOptions: {
			parserOptions: {
				tsconfigRootDir: rootDir,
				project: [
					'./test/e2e/tsconfig.json',
					'./test/performance/tsconfig.json',
					'./packages/e2e-test-utils-playwright/tsconfig.json',
				],
			},
		},
		rules: {
			'@wordpress/no-global-active-element': 'off',
			'@wordpress/no-global-get-selection': 'off',
			'no-restricted-imports': [
				'error',
				{
					name: 'uuid',
					message:
						'`uuid` is ESM-only and breaks `require()` call sites (see #77960). Use the built-in `crypto.randomUUID()` instead.',
				},
			],
			'no-restricted-syntax': [
				'error',
				{
					selector: 'CallExpression[callee.property.name="$"]',
					message: '`$` is discouraged, please use `locator` instead',
				},
				{
					selector: 'CallExpression[callee.property.name="$$"]',
					message:
						'`$$` is discouraged, please use `locator` instead',
				},
				{
					selector:
						'CallExpression[callee.object.name="page"][callee.property.name="waitForTimeout"]',
					message: 'Prefer page.locator instead.',
				},
				{
					selector:
						'CallExpression[callee.name="require"][arguments.0.value="uuid"]',
					message:
						'`uuid` is ESM-only and breaks `require()` call sites (see #77960). Use the built-in `crypto.randomUUID()` instead.',
				},
				{
					selector:
						'CallExpression[callee.property.name="waitForFunction"][arguments.length=2] > ObjectExpression.arguments:has(Property[key.name=/^(timeout|polling)$/])',
					message:
						'`waitForFunction( fn, arg, options )`: options is the third argument. Pass `undefined` as the second arg, otherwise `timeout`/`polling` is ignored and falls back to `actionTimeout`.',
				},
			],
			'playwright/no-conditional-in-test': 'off',
			// Playwright fixtures use `use()` which is not a React hook.
			'react-hooks/rules-of-hooks': 'off',
			'@typescript-eslint/await-thenable': 'error',
			'@typescript-eslint/no-floating-promises': 'error',
			'@typescript-eslint/no-misused-promises': 'error',
		},
	},

	// Override: CLI/bin/env files — allow console.
	{
		files: [ '**/{bin,scripts,tools}/**', 'packages/env/**' ],
		rules: {
			'no-console': 'off',
		},
	},

	// Override: Typed packages — disable certain jsdoc rules.
	{
		files: typedFiles,
		rules: {
			'jsdoc/no-undefined-types': 'off',
			'jsdoc/valid-types': 'off',
		},
	},

	// Override: Storybook story files — disable rules-of-hooks for the
	// `render` method pattern (hooks in a lowercase function) and
	// static-components for inline factories used in story setup.
	// Reject non-module stylesheet imports. The production stylesheet
	// import rule does not apply; Storybook loads package CSS through
	// package-styles/config.ts, not the enqueue path.
	{
		files: [ `**/@(storybook|stories)/**/*.${ SCRIPT_EXT }` ],
		plugins: {
			'gutenberg-storybook': gutenbergStorybookPlugin,
		},
		rules: {
			'react-hooks/rules-of-hooks': 'off',
			'react-hooks/static-components': 'off',
			'gutenberg-storybook/no-non-module-stylesheet-imports': 'error',
			'@wordpress/no-non-module-stylesheet-imports': 'off',
		},
	},

	// Override: Relax JSDoc parameter rules for TypeScript components. A
	// component always receives props and returns a React element, and its
	// props should be documented through its TypeScript props types.
	{
		files: [ '**/@(storybook|stories)/**', '**/*.tsx' ],
		rules: {
			'jsdoc/require-param': 'off',
		},
	},

	// Override: Components src — restrict admin theme and components color vars.
	{
		files: [ 'packages/components/src/**' ],
		rules: {
			'no-restricted-syntax': [
				'error',
				...restrictedSyntax,
				{
					selector:
						':matches(Literal[value=/--wp-admin-theme-/],TemplateElement[value.cooked=/--wp-admin-theme-/])',
					message:
						'--wp-admin-theme-* variables do not support component theming. Use semantic WPDS design tokens directly. Keep required admin color-scheme fallbacks in SCSS.',
				},
				{
					selector:
						// Allow overriding definitions, but not access with var()
						':matches(Literal[value=/var\\(\\s*--wp-components-color-/],TemplateElement[value.cooked=/var\\(\\s*--wp-components-color-/])',
					message:
						'--wp-components-color-* variables are internal. Use semantic WPDS design tokens directly.',
				},
			],
		},
	},

	// Override: Block library src — no effects. Existing ones are recorded in
	// the suppressions file until they are replaced.
	{
		files: [ 'packages/block-library/src/**' ],
		rules: {
			'no-restricted-syntax': [
				'error',
				...restrictedSyntax,
				{
					selector:
						'CallExpression[callee.name=/^use(Layout|Insertion)?Effect$/]',
					message:
						'Avoid effects in blocks. Compute the value during render, handle it in the event that causes it, read it with a store selector, or use `useRefEffect` to subscribe to a DOM node.',
				},
			],
		},
	},

	// Override: Editor src — suggestion notes go through `SuggestionStore`.
	// Only the store reads or writes the comment entity for a suggestion or
	// names its meta, so another backend can replace it.
	{
		files: [ 'packages/editor/src/**' ],
		ignores: [
			'packages/editor/src/components/suggestion-mode/suggestion-store.ts',
			'**/test/**',
		],
		rules: {
			'no-restricted-syntax': [
				'error',
				...restrictedSyntax,
				{
					selector:
						':matches(Identifier[name=/^_wp_suggestion/],Literal[value=/^_wp_suggestion/],TemplateElement[value.cooked=/^_wp_suggestion/])',
					message:
						'Read and write suggestion meta through `SuggestionStore` (suggestion-mode/suggestion-store.ts).',
				},
			],
		},
	},
	{
		files: [
			'packages/editor/src/components/suggestion-mode/**',
			'packages/editor/src/components/collab-sidebar/**',
		],
		ignores: [
			'packages/editor/src/components/suggestion-mode/suggestion-store.ts',
			// The notes sidebar's own reads and writes of notes.
			'packages/editor/src/components/collab-sidebar/hooks.ts',
			'packages/editor/src/components/collab-sidebar/reactions/**',
			'**/test/**',
		],
		rules: {
			'no-restricted-syntax': [
				'error',
				...restrictedSyntax,
				{
					selector:
						':matches(Identifier[name=/^_wp_suggestion/],Literal[value=/^_wp_suggestion/],TemplateElement[value.cooked=/^_wp_suggestion/])',
					message:
						'Read and write suggestion meta through `SuggestionStore` (suggestion-mode/suggestion-store.ts).',
				},
				{
					selector:
						":matches(CallExpression[arguments.0.value='root'][arguments.1.value='comment'],ArrayExpression[elements.0.value='root'][elements.1.value='comment'],Literal[value=/\\/wp\\/v2\\/comments/],TemplateElement[value.cooked=/\\/wp\\/v2\\/comments/])",
					message:
						'Read and write suggestion notes through `SuggestionStore` (suggestion-mode/suggestion-store.ts).',
				},
			],
		},
	},

	// Override: Tests and Storybook — allow literal `id` attributes.
	// Later than the components re-spread of `restrictedSyntax`. Ignore
	// Playwright specs; `**/test/**` would replace their `$`/`$$` list.
	{
		files: [
			`**/@(__mocks__|__tests__|test)/**/*.${ SCRIPT_EXT }`,
			`**/@(storybook|stories)/**/*.${ SCRIPT_EXT }`,
		],
		ignores: [ 'test/e2e/**', 'test/performance/**' ],
		rules: {
			'no-restricted-syntax': [
				'error',
				...restrictedSyntax.filter(
					( rule ) => rule !== noStringLiteralIds
				),
			],
		},
	},

	// Override: Components src — local import checks for button/40px rules.
	{
		files: [ 'packages/components/src/**' ],
		rules: {
			'@wordpress/components-no-unsafe-button-disabled': [
				'error',
				{ checkLocalImports: true },
			],
			'@wordpress/components-no-missing-40px-size-prop': [
				'error',
				{ checkLocalImports: true },
			],
		},
	},

	// Override: UI src — check local imports for unsafe render order rule.
	{
		files: [ 'packages/ui/src/**' ],
		rules: {
			'@wordpress/no-unsafe-render-order': [
				'error',
				{ checkLocalImports: true },
			],
		},
	},

	// Override: Components src (non-test, non-stories) — DOM globals rules.
	{
		files: [ 'packages/components/src/**' ],
		ignores: [ 'packages/components/src/**/@(test|stories)/**' ],
		rules: {
			'@wordpress/no-dom-globals-in-module-scope': 'error',
			'@wordpress/no-dom-globals-in-constructor': 'error',
			'@wordpress/no-dom-globals-in-react-cc-render': 'error',
			'@wordpress/no-dom-globals-in-react-fc': 'error',
		},
	},

	// Override: block-editor, components, dataviews, ui src — enforce display names.
	{
		files: [
			'packages/block-editor/src/**',
			'packages/components/src/**',
			'packages/dataviews/src/**',
			'packages/ui/src/**',
		],
		ignores: [ '**/@(test|stories)/**' ],
		rules: {
			'react/display-name': 'error',
		},
	},

	// Override: Components src — allow ariakit/framer-motion imports and
	// prevent Emotion imports from returning after the migration.
	{
		files: [ 'packages/components/src/**' ],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					paths: restrictedImports.filter(
						( { name } ) =>
							! [ '@ariakit/react', 'framer-motion' ].includes(
								name
							) && ! name.startsWith( '@emotion/' )
					),
					patterns: [
						{
							group: [ '@emotion/**' ],
							message:
								'Please use SCSS Modules for styles and `clsx` to compose class names.',
						},
					],
				},
			],
		},
	},

	// Override: UI src — allow base-ui imports.
	{
		files: [ 'packages/ui/src/**' ],
		rules: {
			'no-restricted-imports': [ 'error', UI_RESTRICTED_IMPORTS ],
		},
	},

	// Override: Theme src — use the SSR-safe layout effect hook.
	{
		files: [ 'packages/theme/src/**' ],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					paths: [
						...restrictedImports,
						useIsomorphicLayoutEffectRestrictedImport,
					],
				},
			],
		},
	},

	// Override: UI stories — prevent barrel imports. Namespace re-exports cause
	// react-docgen-typescript to resolve the wrong component when a story's
	// component is imported via the barrel.
	//
	// See: https://github.com/storybookjs/storybook/issues/32839
	{
		files: [ `packages/ui/src/**/stories/*.story.${ TS_EXT }` ],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					...UI_RESTRICTED_IMPORTS,
					patterns: UI_RESTRICTED_IMPORTS.patterns.concat( [
						{
							regex: '^\\.\\.(/\\.\\.)+/?$',
							message:
								"Don't import from the `@wordpress/ui` barrel in stories, which break import resolution in Storybook. Use an import from the component's own directory instead (e.g. `import { Icon } from '../icon';`).",
						},
					] ),
				},
			],
		},
	},

	// Override: block-editor — restrict api-fetch and core-data imports.
	{
		files: [ 'packages/block-editor/**' ],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					paths: [
						...restrictedImports,
						{
							name: '@wordpress/api-fetch',
							message:
								"block-editor is a generic package that doesn't depend on a server or WordPress backend. To provide WordPress integration, consider passing settings to the BlockEditorProvider components.",
						},
						{
							name: '@wordpress/core-data',
							message:
								"block-editor is a generic package that doesn't depend on a server or WordPress backend. To provide WordPress integration, consider passing settings to the BlockEditorProvider components.",
						},
					],
				},
			],
		},
	},

	// Override: Suggestion mode markers stack (several markers of one type on
	// a character), and these helpers keep one format of a type per character.
	{
		files: [
			'packages/editor/src/components/inline-suggestions/**',
			'packages/editor/src/components/inline-markers/**',
		],
		ignores: [ '**/test/**' ],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					paths: [
						...restrictedImports,
						{
							name: '@wordpress/rich-text',
							importNames: [
								'applyFormat',
								'removeFormat',
								'toggleFormat',
							],
							message:
								'These replace every format of a type on a character, which flattens stacked suggestion markers. Use addSuggestionMarker and removeSuggestionMarker instead.',
						},
					],
				},
			],
		},
	},

	// Override: block-library — the waveform player's default entry initializes
	// every `[data-waveform-player]` element on the page when it is imported.
	{
		files: [ 'packages/block-library/**' ],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					paths: [
						...restrictedImports,
						{
							name: '@arraypress/waveform-player',
							message:
								'This entry initializes every `[data-waveform-player]` element on the page, including markup the Playlist block does not own. Import `@arraypress/waveform-player/no-autoinit` instead.',
						},
					],
					patterns: [
						{
							group: [
								'@arraypress/waveform-player/*',
								'!@arraypress/waveform-player/no-autoinit',
							],
							message:
								'Only `@arraypress/waveform-player/no-autoinit` skips the scan that initializes every `[data-waveform-player]` element on the page.',
						},
					],
				},
			],
		},
	},

	// Override: bundled packages — restrict private-apis imports, both direct
	// and via each package's local `lock-unlock` wrapper module. Development
	// files such as tests and stories are excluded, because plugins do not
	// bundle them.
	// `packages/ui` is excluded because this entry would replace its more
	// specific overrides above; it gets the same restriction through
	// `UI_RESTRICTED_IMPORTS`. `packages/e2e-test-utils-playwright` is
	// excluded so its own `no-restricted-imports` override above (uuid) keeps
	// applying; as Node-only test tooling it cannot hit this hazard.
	{
		files: bundledPackageFiles.filter(
			( files ) =>
				! [
					'packages/ui/**',
					'packages/e2e-test-utils-playwright/**',
				].includes( files )
		),
		ignores: developmentFiles,
		rules: {
			'no-restricted-imports': [
				'error',
				{
					paths: [
						...restrictedImports,
						privateApisRestrictedImport,
					],
					patterns: [ lockUnlockRestrictedPattern ],
				},
			],
		},
	},

	// Override: edit-post, edit-site — restrict interface imports.
	{
		files: [ 'packages/edit-post/**', 'packages/edit-site/**' ],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					paths: [
						...restrictedImports,
						{
							name: '@wordpress/interface',
							message:
								'The edit-post and edit-site package should not directly import the interface package. They should import them from the private APIs of the editor package instead.',
						},
					],
				},
			],
		},
	},

	// Override: block-library save files — no i18n in save.
	{
		files: [ `packages/block-library/src/*/save.${ SCRIPT_EXT }` ],
		rules: {
			'@wordpress/no-i18n-in-save': 'error',
		},
	},

	// Override: Interactivity packages — require react import.
	{
		files: [ 'packages/interactivity*/src/**' ],
		rules: {
			'react/react-in-jsx-scope': 'error',
		},
	},

	// Override: UI package — enforce no-unmerged-classname.
	{
		files: [ 'packages/ui/src/**' ],
		ignores: [ '**/@(test|stories)/**' ],
		rules: {
			'@wordpress/no-unmerged-classname': 'error',
		},
	},

	// Override: eslint-plugin and theme — disable DS token rules.
	{
		files: [
			'packages/eslint-plugin/**',
			'packages/theme/**',
			'packages/theme-build-tools/**',
		],
		rules: {
			'@wordpress/no-setting-ds-tokens': 'off',
			'@wordpress/no-unknown-ds-tokens': 'off',
		},
	},

	// Override: Components package — disable use-recommended-components.
	{
		files: [ 'packages/components/**' ],
		rules: {
			'@wordpress/use-recommended-components': 'off',
		},
	},

	// Override: Storybook — allow "Use with caution" UI components, but keep flagging deprecated ones.
	{
		files: [ 'storybook/**' ],
		rules: {
			'@wordpress/use-recommended-components': [
				'error',
				{ allowUseWithCaution: true },
			],
		},
	},

	// --- Merged package-level configs ---

	// From packages/dependency-extraction-webpack-plugin/lib/.eslintrc.json:
	// Add Node.js globals for the lib directory.
	{
		files: [ 'packages/dependency-extraction-webpack-plugin/lib/**' ],
		languageOptions: {
			globals: {
				...globals.node,
			},
		},
	},

	// Override: Files with pre-existing exhaustive-deps warnings that cannot use
	// inline eslint-disable comments because the React Compiler rules in
	// `react-hooks` flag those as errors.
	{
		files: [
			'packages/block-editor/src/components/inserter/media-tab/hooks.js',
			'packages/block-editor/src/components/use-paste-styles/index.js',
			'packages/block-library/src/pattern/edit.jsx',
			'packages/components/src/sandbox/index.tsx',
		],
		rules: {
			'react-hooks/exhaustive-deps': 'off',
		},
	},

	// Override: TypeScript declaration merging uses intentional shadowing
	// in `declare module` blocks.
	{
		files: [
			'packages/core-data/src/entity-types/*.ts',
			'packages/data/src/types.ts',
		],
		rules: {
			'@typescript-eslint/no-shadow': 'off',
		},
	},

	// Override: typings — global type declarations require `var` and define
	// the globals that wp-global-usage warns about.
	{
		files: [ 'tools/monorepo/typings/**/*.d.ts' ],
		rules: {
			'no-var': 'off',
			'@wordpress/wp-global-usage': 'off',
		},
	},

	// Override: Type declaration files intentionally augment third-party
	// modules and must import from them directly.
	{
		files: [ 'packages/ui/src/types/*.d.ts' ],
		rules: {
			'@typescript-eslint/no-restricted-imports': 'off',
		},
	},

	// Package-level configs (kept alongside the code they apply to).
	...wpBuildConfig,

	{
		settings: { react: { version: reactVersion } },
	},
] );
