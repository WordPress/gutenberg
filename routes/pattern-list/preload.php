<?php
/**
 * REST API preload paths for the pattern-list route.
 *
 * @package gutenberg
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

return array(
	'/wp/v2/entity-fields?kind=postType&name=wp_block',
);
