<?php
/**
 * The "Deactivate" action, for templates: it applies to the active templates
 * other than `index`, which the template hierarchy then skips. Its JavaScript
 * parts (`isEligible` and `callback`) are in `action.tsx`, next to this file.
 *
 * @package WordPress
 */

return array(
	'label'        => __( 'Deactivate' ),
	'supportsBulk' => true,
);
