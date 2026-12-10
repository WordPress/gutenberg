<?php
/**
 * REST API preload paths for the media-editor route.
 *
 * @package gutenberg
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

return array(
	'/wp/v2/entity-fields?kind=postType&name=attachment',
	'/wp/v2/view-config?kind=postType&name=attachment&_fields=form',
);
