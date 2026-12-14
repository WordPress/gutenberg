import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';
import {
	getSinceTag,
	getSinceVersion,
	renderTemplateToString as generateTemplate,
} from '../php-generator.mjs';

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

describe( 'getSinceVersion', () => {
	it( 'uses a version string for every build', () => {
		expect( getSinceVersion( '1.2.0', false ) ).toBe( '1.2.0' );
		expect( getSinceVersion( '1.2.0', true ) ).toBe( '1.2.0' );
	} );

	it( 'uses the WordPress version for Core builds and the plugin version otherwise', () => {
		const since = { wordpress: '7.0.0', plugin: '22.4.0' };
		expect( getSinceVersion( since, true ) ).toBe( '7.0.0' );
		expect( getSinceVersion( since, false ) ).toBe( '22.4.0' );
	} );

	it( 'returns undefined when there is no version for the build', () => {
		expect( getSinceVersion( undefined, false ) ).toBeUndefined();
		expect( getSinceVersion( '', false ) ).toBeUndefined();
		expect( getSinceVersion( { plugin: '22.4.0' }, true ) ).toBeUndefined();
	} );
} );

describe( '@since tags in the page templates', () => {
	const templates = [
		'page.php.template',
		'page-wp-admin.php.template',
		'routes-page-functions.php.template',
	];

	it.each( templates )(
		'%s tags every function with the version',
		async ( templateName ) => {
			const generated = await generateTemplate( templateName, {
				...PAGE_REPLACEMENTS,
				'{{SINCE_TAG}}': getSinceTag( '7.0.0' ),
			} );
			const functionDocblocks = [
				...generated.matchAll(
					/\/\*\*\n((?: \*.*\n)*?) \*\/\nfunction /g
				),
			];

			expect( functionDocblocks.length ).toBeGreaterThan( 0 );
			for ( const [ , docblock ] of functionDocblocks ) {
				expect( docblock ).toMatch(
					/^ \* \S.*\n(?: \* \S.*\n)* \*\n \* @since 7\.0\.0\n/
				);
			}
		}
	);

	it.each( templates )(
		'%s has no @since tags without a version',
		async ( templateName ) => {
			const generated = await generateTemplate( templateName, {
				...PAGE_REPLACEMENTS,
				'{{SINCE_TAG}}': getSinceTag( undefined ),
			} );

			expect( generated ).not.toContain( '@since' );
			expect( generated ).not.toContain( '{{SINCE_TAG}}' );
		}
	);

	it( 'tags the file header of the page files', async () => {
		for ( const templateName of templates.slice( 0, 2 ) ) {
			const generated = await generateTemplate( templateName, {
				...PAGE_REPLACEMENTS,
				'{{SINCE_TAG}}': getSinceTag( '7.0.0' ),
			} );
			const fileHeader = generated.slice( 0, generated.indexOf( ' */' ) );

			expect( fileHeader ).toMatch(
				/ \*\n \* @since 7\.0\.0\n \*\n \* @package wp\n$/
			);
		}
	} );
} );
