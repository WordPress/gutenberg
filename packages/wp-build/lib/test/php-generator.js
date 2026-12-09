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

	it( 'matches the current route and passes route context to the preload_paths filter', async () => {
		const generatedPage = await generateTemplate(
			'page-wp-admin.php.template',
			PAGE_REPLACEMENTS
		);

		expect( generatedPage ).toContain(
			'wp_match_route( $routes, $current_path )'
		);
		expect( generatedPage ).toContain(
			"'wp_example_wp_admin_preload_paths'"
		);
		expect( generatedPage ).toContain( '$matched_route' );
		expect( generatedPage ).toContain( '$route_params' );
	} );
} );

describe( 'page.php template', () => {
	it( 'matches the current route and applies the preload_paths filter', async () => {
		const generatedPage = await generateTemplate(
			'page.php.template',
			PAGE_REPLACEMENTS
		);

		expect( generatedPage ).toContain(
			'wp_match_route( $routes, $current_path )'
		);
		expect( generatedPage ).toContain( "'wp_example_preload_paths'" );
		expect( generatedPage ).toContain( '$matched_route' );
		expect( generatedPage ).toContain( '$route_params' );
	} );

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
