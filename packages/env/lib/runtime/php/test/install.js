import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const INSTALL_PHP = path.join(
	path.dirname( fileURLToPath( import.meta.url ) ),
	'..',
	'install.php'
);

const hasPhp = spawnSync( 'php', [ '-v' ] ).status === 0;

/**
 * Writes the smallest WordPress `install.php` can load: it records the
 * arguments `wp_install()` receives instead of installing anything.
 *
 * @param {string} siteDir The folder to write the stub into.
 */
function writeWordPressStub( siteDir ) {
	mkdirSync( path.join( siteDir, 'wp-admin/includes' ), { recursive: true } );
	writeFileSync(
		path.join( siteDir, 'wp-admin/includes/upgrade.php' ),
		'<?php'
	);
	writeFileSync(
		path.join( siteDir, 'wp-load.php' ),
		`<?php
define( 'ABSPATH', __DIR__ . '/' );
function is_blog_installed() { return false; }
function wp_install( $title, $user, $email, $public, $deprecated = '', $password = '' ) {
	echo json_encode( array(
		'title'    => $title,
		'user'     => $user,
		'email'    => $email,
		'password' => $password,
	) ), "\\n";
}
function update_option( $name, $value ) {}
function get_plugins() { return array( 'demo/demo.php' => array() ); }
function activate_plugin( $file ) { echo "activated:$file\\n"; return null; }
function is_wp_error( $thing ) { return false; }
`
	);
}

describe.skipIf( ! hasPhp )( 'install.php', () => {
	let siteDir;

	afterEach( () => {
		rmSync( siteDir, { recursive: true, force: true } );
	} );

	it( 'installs with the site title and admin email it is given', () => {
		siteDir = mkdtempSync( path.join( tmpdir(), 'wp-env-install-' ) );
		writeWordPressStub( siteDir );

		const result = spawnSync(
			'php',
			[ INSTALL_PHP, siteDir, 'Development', 'admin@wpenv.com', 'demo' ],
			{ encoding: 'utf8' }
		);

		expect( result.stderr ).toBe( '' );
		expect( result.status ).toBe( 0 );

		const [ installed ] = result.stdout.trim().split( '\n' );
		expect( JSON.parse( installed ) ).toEqual( {
			title: 'Development',
			email: 'admin@wpenv.com',
			// Unchanged: the username and password are not configurable.
			user: 'admin',
			password: 'password',
		} );
		// The plugin folders still start after the admin email.
		expect( result.stdout ).toContain( 'activated:demo/demo.php' );
	} );
} );
