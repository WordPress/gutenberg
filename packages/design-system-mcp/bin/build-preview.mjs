#!/usr/bin/env node

/**
 * Bundles the preview shell (`preview-src/shell.tsx`) into a single JS and CSS
 * pair under `build-preview/`. The JS inlines React, `@wordpress/ui`, and
 * `@wordpress/components` and exposes them on `window.DS`. The CSS concatenates
 * the design tokens (from `@wordpress/theme`) with the pre-built component
 * stylesheet (from `@wordpress/components`). `@wordpress/ui` stylesheets are
 * injected at runtime by its own build output and don't need to be included
 * here.
 *
 * BUILD ORDERING: this script resolves dependencies from their `build-module`
 * / `build-style` outputs, so it MUST run after the monorepo has built those
 * packages. Wire it to `prepack` (which runs after the full build, before
 * `npm publish`) or invoke it manually during development.
 */

import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname( fileURLToPath( import.meta.url ) );
const PACKAGE_ROOT = resolve( __dirname, '..' );
const MONOREPO_ROOT = resolve( PACKAGE_ROOT, '..', '..' );

const ENTRY = resolve( PACKAGE_ROOT, 'preview-src/shell.tsx' );
const OUT_DIR = resolve( PACKAGE_ROOT, 'build-preview' );
const OUT_JS = resolve( OUT_DIR, 'shell.js' );
const OUT_CSS = resolve( OUT_DIR, 'shell.css' );

const TOKENS_CSS = resolve(
	MONOREPO_ROOT,
	'packages/theme/src/prebuilt/css/design-tokens.css'
);
const COMPONENTS_CSS = resolve(
	MONOREPO_ROOT,
	'packages/components/build-style/style.css'
);

mkdirSync( OUT_DIR, { recursive: true } );

await build( {
	entryPoints: [ ENTRY ],
	outfile: OUT_JS,
	bundle: true,
	format: 'iife',
	platform: 'browser',
	target: [ 'es2022' ],
	minify: true,
	sourcemap: false,
	loader: { '.tsx': 'tsx', '.ts': 'ts' },
	jsx: 'automatic',
	define: { 'process.env.NODE_ENV': '"production"' },
	logLevel: 'info',
} );

const tokens = readFileSync( TOKENS_CSS, 'utf8' );
const components = readFileSync( COMPONENTS_CSS, 'utf8' );
writeFileSync( OUT_CSS, `${ tokens }\n${ components }\n` );

const jsBytes = readFileSync( OUT_JS ).byteLength;
const cssBytes = readFileSync( OUT_CSS ).byteLength;
const kb = ( n ) => `${ ( n / 1024 ).toFixed( 1 ) } KB`;
console.log(
	`build-preview/shell.js ${ kb( jsBytes ) }  build-preview/shell.css ${ kb(
		cssBytes
	) }`
);
