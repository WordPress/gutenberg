<?php
/**
 * The "Activate" action, for templates: it applies to the inactive templates,
 * which the template hierarchy uses again once activated. Its JavaScript
 * parts (`isEligible` and `callback`) are in `action.tsx`, next to this file.
 *
 * @package WordPress
 */

return array(
	'label'        => __( 'Activate' ),
	'supportsBulk' => true,
);
