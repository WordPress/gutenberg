import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';
import { renderTemplateToString as generateTemplate } from '../php-generator.mjs';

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

describe( 'classic script dependencies of routes', () => {
	it( 'are passed on when the routes are registered', async () => {
		const generated = await generateTemplate(
			'routes-registration.php.template',
			{}
		);

		expect( generated ).toContain( "$content_asset['dependencies']" );
		expect( generated ).toContain( "$route_asset['dependencies']" );
		expect( generated ).toMatch(
			/call_user_func\( \$register_function_name, .*\$script_dependencies \)/
		);
	} );

	it.each( [
		[ 'page.php.template', 'example-prerequisites' ],
		[ 'page-wp-admin.php.template', 'example-wp-admin-prerequisites' ],
	] )( 'load before the app boots in %s', async ( template, handle ) => {
		const generated = await generateTemplate( template, PAGE_REPLACEMENTS );

		// A script with a missing dependency would keep the app from booting.
		expect( generated ).toContain( 'wp_is_script_loadable( $handle )' );
		expect( generated ).toContain(
			"array_merge( $asset['dependencies'], $route_script_dependencies )"
		);
		expect( generated ).toContain(
			`wp_register_script( '${ handle }', false, $script_dependencies,`
		);
	} );
} );
