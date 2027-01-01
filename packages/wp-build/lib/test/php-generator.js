import { readdirSync, readFileSync } from 'fs';
import { mkdtemp, mkdir, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';
import {
	getPhpReplacements,
	renderTemplateToString as generateTemplate,
} from '../php-generator.mjs';

describe( 'getPhpReplacements', () => {
	it( 'falls back to a hash of the build when package.json has no version', async () => {
		const rootDir = await mkdtemp( path.join( tmpdir(), 'wp-build-php-' ) );
		await writeFile(
			path.join( rootDir, 'package.json' ),
			JSON.stringify( { name: 'example' } )
		);
		await mkdir( path.join( rootDir, 'build', 'styles' ), {
			recursive: true,
		} );
		await writeFile(
			path.join( rootDir, 'build', 'styles', 'style.css' ),
			'a{}'
		);

		try {
			const { '{{VERSION}}': version } = await getPhpReplacements(
				rootDir,
				''
			);
			expect( version ).toMatch( /^[0-9a-f]{20}$/ );

			await writeFile(
				path.join( rootDir, 'build', 'styles', 'style.css' ),
				'b{}'
			);
			const { '{{VERSION}}': changedVersion } = await getPhpReplacements(
				rootDir,
				''
			);
			expect( changedVersion ).not.toBe( version );
		} finally {
			await rm( rootDir, { recursive: true, force: true } );
		}
	} );

	it( 'falls back to a hash when there is no build directory yet', async () => {
		const rootDir = await mkdtemp( path.join( tmpdir(), 'wp-build-php-' ) );
		await writeFile(
			path.join( rootDir, 'package.json' ),
			JSON.stringify( { name: 'example' } )
		);

		try {
			const { '{{VERSION}}': version } = await getPhpReplacements(
				rootDir,
				''
			);
			expect( version ).toMatch( /^[0-9a-f]{20}$/ );
		} finally {
			await rm( rootDir, { recursive: true, force: true } );
		}
	} );
} );

const TEMPLATES_DIR = path.join(
	path.dirname( fileURLToPath( import.meta.url ) ),
	'..',
	'..',
	'templates'
);

const PAGE_REPLACEMENTS = {
	'{{PAGE_SLUG}}': 'example',
	'{{PAGE_SLUG_UNDERSCORE}}': 'example',
	'{{PREFIX}}': 'wp',
	'{{CAPABILITY}}': 'edit_theme_options',
};

describe( 'PHP templates', () => {
	// A fragment is inserted into another generated file, which has the check.
	const fileTemplates = readdirSync( TEMPLATES_DIR ).filter(
		( name ) =>
			name.endsWith( '.php.template' ) &&
			readFileSync( path.join( TEMPLATES_DIR, name ), 'utf8' ).startsWith(
				'<?php'
			)
	);

	it.each( fileTemplates )(
		'%s exits right after its file header when accessed directly',
		async ( templateName ) => {
			const generated = await generateTemplate( templateName, {} );
			const endOfFileHeader = generated.indexOf( ' */\n' ) + 4;
			expect( generated.slice( endOfFileHeader ) ).toMatch(
				/^\nif \( ! defined\( 'ABSPATH' \) \) \{\n\texit;\n\}\n/
			);
		}
	);
} );

describe( 'page-wp-admin.php template', () => {
	it( 'retains the Core Boot compatibility class on the mount element', async () => {
		const generatedPage = await generateTemplate(
			'page-wp-admin.php.template',
			{
				'{{PAGE_SLUG}}': 'example',
			}
		);

		expect( generatedPage ).toContain(
			'<div id="example-wp-admin-app" class="boot-layout-container"></div>'
		);
	} );
} );

describe( 'page.php template', () => {
	it( 'guards the admin_init interceptor with authentication and the configured capability', async () => {
		const generatedPage = await generateTemplate(
			'page.php.template',
			PAGE_REPLACEMENTS
		);

		const interceptor = generatedPage.slice(
			generatedPage.indexOf( 'function wp_example_intercept_render()' )
		);

		expect( interceptor ).toContain( 'is_user_logged_in()' );
		expect( interceptor ).toContain(
			"current_user_can( 'edit_theme_options' )"
		);
		expect( interceptor.indexOf( 'current_user_can' ) ).toBeLessThan(
			interceptor.indexOf( 'wp_example_render_page()' )
		);
	} );
} );

describe( 'routes-registration.php template', () => {
	it.each( [ 'content_asset', 'route_asset' ] )(
		'enqueues the classic script dependencies of the %s',
		async ( asset ) => {
			const generated = await generateTemplate(
				'routes-registration.php.template',
				{}
			);

			expect( generated ).toContain(
				`foreach ( $${ asset }['dependencies'] ?? array() as $dependency ) {\n\t\t\t\t\twp_enqueue_script( $dependency );`
			);
		}
	);
} );
