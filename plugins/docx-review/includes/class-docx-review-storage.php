<?php
/**
 * The original Word file.
 *
 * @package docx-review
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Keeps the imported file, and what the import reported, with the post.
 *
 * Export writes changes back into the original, so it is stored byte for
 * byte. It can hold text the post never shows (tracked changes, comments,
 * hidden metadata), so it is not a media item and no URL to it is ever given
 * out: it is only sent by the REST route, to users who can edit the post. The
 * folder denies web access where the server reads .htaccess or web.config; the
 * 160-bit random name protects it where the server does not. Sites can move
 * the folder out of the web root with the `docx_review_storage_dir` filter.
 */
class Docx_Review_Storage {

	const META_SOURCE = '_docx_review_source';
	const META_REPORT = '_docx_review_report';

	/**
	 * Registers the private post meta and the clean-up.
	 */
	public static function register() {
		foreach ( array( self::META_SOURCE, self::META_REPORT ) as $key ) {
			register_meta(
				'post',
				$key,
				array(
					'type'          => 'string',
					'single'        => true,
					'show_in_rest'  => false,
					'auth_callback' => '__return_false',
				)
			);
		}
		add_action( 'before_delete_post', array( __CLASS__, 'delete' ) );
		add_filter( 'wxr_export_skip_postmeta', array( __CLASS__, 'skip_in_export' ), 10, 2 );
	}

	/**
	 * Leaves the file reference out of WXR exports: it names a file only this
	 * site has.
	 *
	 * @param bool   $skip     Whether to skip the meta.
	 * @param string $meta_key Meta key.
	 * @return bool
	 */
	public static function skip_in_export( $skip, $meta_key ) {
		return $skip || self::META_SOURCE === $meta_key;
	}

	/**
	 * Largest Word file accepted, in bytes.
	 *
	 * @return int
	 */
	public static function max_file_size() {
		/**
		 * Filters the largest Word file that can be imported, in bytes.
		 *
		 * @param int $size Size. Default: 50 MB, or the site's upload limit when lower.
		 */
		return (int) apply_filters( 'docx_review_max_file_size', min( 50 * MB_IN_BYTES, wp_max_upload_size() ) );
	}

	/**
	 * What sets the largest file size, to tell the user who can raise it.
	 *
	 * @return string `plugin`, `network` (the multisite setting) or `server`
	 *                (the PHP settings).
	 */
	public static function file_limit_reason() {
		$size = self::max_file_size();
		if ( (int) wp_max_upload_size() !== $size || 50 * MB_IN_BYTES === $size ) {
			return 'plugin';
		}
		$server = min( wp_convert_hr_to_bytes( ini_get( 'upload_max_filesize' ) ), wp_convert_hr_to_bytes( ini_get( 'post_max_size' ) ) ?: PHP_INT_MAX ); // phpcs:ignore Universal.Operators.DisallowShortTernary.Found
		return is_multisite() && $size < $server ? 'network' : 'server';
	}

	/**
	 * Checks that bytes are a Word document. Only the names in the package are
	 * read: nothing is unpacked, and no XML is parsed on the server.
	 *
	 * @param string $bytes File content.
	 * @return true|WP_Error
	 */
	public static function validate( $bytes ) {
		if ( strlen( $bytes ) > self::max_file_size() ) {
			return new WP_Error(
				'docx_review_file_too_large',
				sprintf(
					/* translators: %s: File size, for example "50 MB". */
					__( 'The file is too large. The largest file you can import is %s.', 'docx-review' ),
					size_format( self::max_file_size() )
				),
				array( 'status' => 413 )
			);
		}
		$valid = 0 === strpos( $bytes, "PK\x03\x04" );
		if ( $valid && class_exists( 'ZipArchive' ) ) {
			require_once ABSPATH . 'wp-admin/includes/file.php';
			$valid = false;
			$path  = wp_tempnam( 'docx-review' );
			if ( $path ) {
				file_put_contents( $path, $bytes ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
				$zip = new ZipArchive();
				if ( true === $zip->open( $path, ZipArchive::RDONLY ) ) {
					$valid = false !== $zip->locateName( '[Content_Types].xml', ZipArchive::FL_NOCASE );
					$zip->close();
				}
				wp_delete_file( $path );
			}
		}
		return $valid ? true : new WP_Error(
			'docx_review_not_a_word_file',
			__( 'This is not a Word document. Choose a .docx file, or download your Google Doc as Microsoft Word (.docx).', 'docx-review' ),
			array( 'status' => 400 )
		);
	}

	/**
	 * Path of the folder the files are kept in.
	 *
	 * @return string Path without a trailing slash.
	 */
	public static function path() {
		$uploads = wp_upload_dir( null, false );
		/**
		 * Filters the folder imported Word files are kept in. A folder outside
		 * the web root is best.
		 *
		 * @param string $dir Absolute path.
		 */
		return untrailingslashit( (string) apply_filters( 'docx_review_storage_dir', $uploads['basedir'] . '/docx-review-private' ) );
	}

	/**
	 * The folder the files are kept in, created when missing.
	 *
	 * @return string|WP_Error Path without a trailing slash.
	 */
	public static function dir() {
		$dir = self::path();
		if ( ! wp_mkdir_p( $dir ) || ! wp_is_writable( $dir ) ) {
			return new WP_Error(
				'docx_review_storage',
				__( 'The original file could not be stored. Ask the site administrator to make the uploads folder writable.', 'docx-review' ),
				array( 'status' => 500 )
			);
		}
		foreach ( self::guards() as $name => $content ) {
			if ( ! file_exists( $dir . '/' . $name ) ) {
				file_put_contents( $dir . '/' . $name, $content ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
			}
		}
		return $dir;
	}

	/**
	 * Files that keep the web server from giving out the folder.
	 *
	 * @return array<string, string> Name => content.
	 */
	private static function guards() {
		return array(
			'.htaccess'  => "<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n",
			'web.config' => "<?xml version=\"1.0\"?>\n<configuration><system.webServer><authorization><remove users=\"*\" roles=\"\" verbs=\"\" /><add accessType=\"Deny\" users=\"*\" /></authorization></system.webServer></configuration>\n",
			'index.php'  => "<?php\n// Silence is golden.\n",
		);
	}

	/**
	 * Largest total size of the images one import may add to the media library.
	 *
	 * Photos hardly shrink in a Word file, so together they are about as large
	 * as the file. The allowance on top is for screenshots and bitmaps, which
	 * do, while a tiny file cannot fill the disk.
	 *
	 * @param int $file_size Size of the Word file, in bytes.
	 * @return int Bytes.
	 */
	public static function max_media_size( $file_size ) {
		/**
		 * Filters the largest total size of the images of one import.
		 *
		 * @param int $size      Size in bytes. Default: three times the Word
		 *                       file plus 20 MB, and never over 200 MB.
		 * @param int $file_size Size of the Word file, in bytes.
		 */
		return (int) apply_filters( 'docx_review_max_media_size', min( 200 * MB_IN_BYTES, 3 * $file_size + 20 * MB_IN_BYTES ), $file_size );
	}

	/**
	 * Describes a file that is about to be stored, under a new random name.
	 *
	 * @param string $bytes File content.
	 * @param string $name  Name the user knows the file by.
	 * @return array<string, mixed>
	 */
	public static function describe( $bytes, $name ) {
		return array(
			'file'     => bin2hex( random_bytes( 20 ) ) . '.docx',
			'name'     => sanitize_file_name( $name ),
			'sha256'   => hash( 'sha256', $bytes ),
			'size'     => strlen( $bytes ),
			'imported' => gmdate( 'c' ),
			'user'     => get_current_user_id(),
		);
	}

	/**
	 * Writes a file. It belongs to no post until `attach()`.
	 *
	 * @param array<string, mixed> $source From `describe()`.
	 * @param string               $bytes  File content.
	 * @return true|WP_Error
	 */
	public static function write( array $source, $bytes ) {
		$dir = self::dir();
		if ( is_wp_error( $dir ) ) {
			return $dir;
		}
		$path = $dir . '/' . $source['file'];
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
		if ( strlen( $bytes ) !== file_put_contents( $path, $bytes, LOCK_EX ) ) {
			wp_delete_file( $path );
			return new WP_Error( 'docx_review_storage', __( 'The original file could not be stored. Try again.', 'docx-review' ), array( 'status' => 500 ) );
		}
		chmod( $path, 0600 ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_chmod
		return true;
	}

	/**
	 * Makes a written file a post's original, in place of an earlier one.
	 *
	 * @param int                  $post_id Post ID.
	 * @param array<string, mixed> $source  From `describe()`.
	 */
	public static function attach( $post_id, array $source ) {
		$previous = self::source( $post_id );
		update_post_meta( $post_id, self::META_SOURCE, wp_slash( wp_json_encode( $source ) ) );
		if ( $previous && $previous['file'] !== $source['file'] ) {
			self::remove( $previous, $post_id );
		}
	}

	/**
	 * Describes a post's original.
	 *
	 * @param int $post_id Post ID.
	 * @return array<string, mixed>|null
	 */
	public static function source( $post_id ) {
		$raw    = get_post_meta( $post_id, self::META_SOURCE, true );
		$source = is_string( $raw ) ? json_decode( $raw, true ) : null;
		// The name is joined to a path, so it has to be one `write()` made.
		return is_array( $source ) && isset( $source['file'] ) && is_string( $source['file'] ) && preg_match( '/^[0-9a-f]{40}\.docx\z/', $source['file'] )
			? $source
			: null;
	}

	/**
	 * Reads a post's original.
	 *
	 * @param int $post_id Post ID.
	 * @return string|WP_Error|null Bytes, null when the post has none, or an
	 *                              error when it is missing or was changed.
	 */
	public static function read( $post_id ) {
		$source = self::source( $post_id );
		if ( ! $source ) {
			return null;
		}
		$dir   = self::dir();
		$path  = is_wp_error( $dir ) ? '' : $dir . '/' . $source['file'];
		$bytes = $path && is_readable( $path ) ? file_get_contents( $path ) : false; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
		if ( false === $bytes || ! isset( $source['sha256'] ) || hash( 'sha256', $bytes ) !== $source['sha256'] ) {
			return new WP_Error( 'docx_review_source_missing', __( 'The original Word file is missing or damaged on the server.', 'docx-review' ), array( 'status' => 500 ) );
		}
		return $bytes;
	}

	/**
	 * Reads one part of a written file, such as an image.
	 *
	 * @param array<string, mixed> $source From `describe()`.
	 * @param string               $part   Name of the part.
	 * @param int                  $max    Largest size, in bytes.
	 * @return string|null Content, '' when it is missing, or null when it is
	 *                     larger than `$max`.
	 */
	public static function read_part( array $source, $part, $max ) {
		$dir = self::dir();
		if ( is_wp_error( $dir ) || ! class_exists( 'ZipArchive' ) ) {
			return '';
		}
		$zip = new ZipArchive();
		if ( true !== $zip->open( $dir . '/' . $source['file'], ZipArchive::RDONLY ) ) {
			return '';
		}
		// The size in the archive is only a claim, so reading stops there too.
		$stat  = $zip->statName( $part );
		$bytes = $stat && $stat['size'] <= $max ? $zip->getFromName( $part, $max + 1 ) : '';
		$zip->close();
		if ( $stat && ( $stat['size'] > $max || is_string( $bytes ) && strlen( $bytes ) > $max ) ) {
			return null;
		}
		return is_string( $bytes ) ? $bytes : '';
	}

	/**
	 * Deletes a written file, unless a post still names it. A plugin that
	 * duplicates posts copies the name too.
	 *
	 * @param array<string, mixed> $source  From `describe()` or `source()`.
	 * @param int                  $post_id Post that no longer needs it.
	 */
	public static function remove( array $source, $post_id = 0 ) {
		global $wpdb;
		$is_used = $wpdb->get_var( $wpdb->prepare( "SELECT 1 FROM $wpdb->postmeta WHERE meta_key = %s AND meta_value LIKE %s AND post_id <> %d LIMIT 1", self::META_SOURCE, '%' . $wpdb->esc_like( $source['file'] ) . '%', $post_id ) );
		$dir     = self::dir();
		if ( ! $is_used && ! is_wp_error( $dir ) ) {
			wp_delete_file( $dir . '/' . $source['file'] );
		}
	}

	/**
	 * Deletes the folder with every file this plugin put in it. A folder that
	 * holds anything else stays, with those files.
	 */
	public static function delete_all() {
		$dir = self::path();
		if ( ! is_dir( $dir ) ) {
			return;
		}
		foreach ( (array) scandir( $dir ) as $name ) {
			if ( preg_match( '/^(?:probe-)?[0-9a-f]{40}\.docx\z/', (string) $name ) ) {
				wp_delete_file( $dir . '/' . $name );
			}
		}
		$guards = array_keys( self::guards() );
		if ( ! array_diff( (array) scandir( $dir ), array( '.', '..' ), $guards ) ) {
			array_map(
				'wp_delete_file',
				array_map(
					static function ( $name ) use ( $dir ) {
						return $dir . '/' . $name;
					},
					$guards
				)
			);
			rmdir( $dir ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_rmdir
		}
	}

	/**
	 * Deletes a post's original with the post.
	 *
	 * @param int $post_id Post ID.
	 */
	public static function delete( $post_id ) {
		$source = self::source( $post_id );
		if ( $source ) {
			self::remove( $source, $post_id );
		}
	}

	/**
	 * Deletes a post's original and keeps the post.
	 *
	 * @param int $post_id Post ID.
	 */
	public static function detach( $post_id ) {
		self::delete( $post_id );
		delete_post_meta( $post_id, self::META_SOURCE );
	}
}
