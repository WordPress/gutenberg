<?php
/**
 * Someone else changed the post.
 *
 * @package docx-review
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Stops an import into a post that was changed since the import began.
 */
class Docx_Review_Conflict extends RuntimeException {}
