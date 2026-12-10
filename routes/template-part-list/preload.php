<?php
/**
 * REST API preload paths for the template-part-list route.
 *
 * @package gutenberg
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

return array(
	'/wp/v2/entity-fields?kind=postType&name=wp_template_part',
);
