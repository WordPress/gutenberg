import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = fileURLToPath( new URL( '../../', import.meta.url ) );

describe( 'component migration guides', () => {
	const files = globSync( 'packages/*/src/*/stories/migration-guide.mdx', {
		cwd: ROOT_DIR,
	} ).sort();

	it( 'finds the migration guides', () => {
		expect( files.length ).toBeGreaterThan( 0 );
	} );

	// See the "Manifests" section of `storybook/README.md`.
	it.each( files )( '%s is included in the manifest', ( file ) => {
		const source = readFileSync( ROOT_DIR + file, 'utf8' );

		expect( source ).toMatch( /<Meta\b[^>]*\bof=\{/ );
		expect( source ).toMatch( /<Meta\s[^>]*tags=\{[^}]*'manifest'/ );
	} );

	// The design system MCP server matches a guide to the components it
	// migrates to by the component links in the guide's introduction.
	it.each( files )( '%s links components in its introduction', ( file ) => {
		const source = readFileSync( ROOT_DIR + file, 'utf8' );
		const introduction = source.split( /^## /m )[ 0 ];

		expect( introduction ).toMatch( /\?path=\/docs\/[a-z0-9-]+--docs\b/ );
	} );
} );
