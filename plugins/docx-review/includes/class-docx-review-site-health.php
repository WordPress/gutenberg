<?php
/**
 * Site Health check.
 *
 * @package docx-review
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Checks that the web server does not give out the original Word files.
 *
 * Only a real request can tell: nginx, for one, does not read the rules this
 * plugin puts in the folder.
 */
class Docx_Review_Site_Health {

	/**
	 * Without underscores: the screen asks for `health-check-` plus this name,
	 * with only the first underscore replaced.
	 */
	const TEST = 'docx-review-private-folder';

	/**
	 * Registers the test.
	 */
	public static function register() {
		add_filter( 'site_status_tests', array( __CLASS__, 'add' ) );
		add_action( 'wp_ajax_health-check-' . self::TEST, array( __CLASS__, 'ajax' ) );
	}

	/**
	 * Adds the test. It makes a request, so it runs after the page has loaded.
	 *
	 * @param array<string, array<string, mixed>> $tests Tests.
	 * @return array<string, array<string, mixed>>
	 */
	public static function add( $tests ) {
		$tests['async'][ self::TEST ] = array(
			'label'             => __( 'Private Word files', 'docx-review' ),
			'test'              => self::TEST,
			'async_direct_test' => array( __CLASS__, 'test' ),
		);
		return $tests;
	}

	/**
	 * Answers the request of the Site Health screen.
	 */
	public static function ajax() {
		check_ajax_referer( 'health-check-site-status' );
		if ( ! current_user_can( 'view_site_health_checks' ) ) {
			wp_send_json_error();
		}
		wp_send_json_success( self::test() );
	}

	/**
	 * Requests a file in the folder.
	 *
	 * @return array<string, mixed> Result for Site Health.
	 */
	public static function test() {
		$result  = array(
			'label'       => __( 'Imported Word files are private', 'docx-review' ),
			'status'      => 'good',
			'badge'       => array(
				'label' => __( 'Security', 'docx-review' ),
				'color' => 'blue',
			),
			'description' => '<p>' . esc_html__( 'Docx Review keeps the original of each Word file you import. It can hold text your post does not show, such as deleted text and comments. Your web server does not give these files to visitors.', 'docx-review' ) . '</p>',
			'actions'     => '',
			'test'        => self::TEST,
		);
		$uploads = wp_upload_dir( null, false );
		$dir     = Docx_Review_Storage::dir();
		if ( ! is_wp_error( $dir ) && 0 !== strpos( wp_normalize_path( $dir ) . '/', wp_normalize_path( $uploads['basedir'] ) . '/' ) ) {
			return $result; // Not in a folder with a known address.
		}
		$answer = null;
		if ( ! is_wp_error( $dir ) ) {
			$name   = 'probe-' . bin2hex( random_bytes( 20 ) ) . '.docx';
			$secret = wp_generate_password( 32, false );
			$path   = $dir . '/' . $name;
			// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
			if ( file_put_contents( $path, $secret ) ) {
				$url      = $uploads['baseurl'] . substr( wp_normalize_path( $dir ), strlen( wp_normalize_path( $uploads['basedir'] ) ) ) . '/' . $name;
				$response = wp_remote_get(
					$url,
					array(
						'timeout'   => 10,
						/** This filter is documented in wp-includes/class-wp-http-streams.php */
						'sslverify' => apply_filters( 'https_local_ssl_verify', false ),
					)
				);
				wp_delete_file( $path );
				if ( ! is_wp_error( $response ) && wp_remote_retrieve_response_code( $response ) < 500 ) {
					$answer = false !== strpos( wp_remote_retrieve_body( $response ), $secret );
				}
			}
		}
		if ( null === $answer ) {
			$result['status']      = 'recommended';
			$result['label']       = __( 'Docx Review could not check that imported Word files are private', 'docx-review' );
			$result['description'] = '<p>' . esc_html__( 'The site could not request a test file from its own uploads folder. Check that visitors cannot open files in the docx-review-private folder.', 'docx-review' ) . '</p>';
		} elseif ( $answer ) {
			$result['status']         = 'critical';
			$result['badge']['color'] = 'red';
			$result['label']          = __( 'Visitors who know the address can download imported Word files', 'docx-review' );
			$result['description']    = '<p>' . esc_html__( 'Docx Review keeps the original of each Word file you import. It can hold text your post does not show, such as deleted text and comments. The files have long random names, but your web server gives them to anyone who has the address.', 'docx-review' ) . '</p>';
			$result['actions']        = '<p>' . esc_html__( 'On nginx, add this rule to the server block of your site and reload nginx:', 'docx-review' ) . '</p><pre><code>' . esc_html( self::nginx_rule() ) . '</code></pre>';
		}
		return $result;
	}

	/**
	 * The nginx rule, also in readme.txt.
	 *
	 * @return string
	 */
	public static function nginx_rule() {
		return 'location ~ /docx-review-private/ { deny all; }';
	}
}
