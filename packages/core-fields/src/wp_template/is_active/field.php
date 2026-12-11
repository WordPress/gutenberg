<?php
/**
 * Whether a template is active, from its `is_active` REST field: an inactive
 * template is skipped by the template hierarchy. Its JavaScript parts
 * (`render`) are in `field.tsx`, next to this file: it shows an "Inactive"
 * badge, and nothing for the active templates.
 *
 * @package WordPress
 */

return array(
	'type'          => 'boolean',
	'label'         => __( 'Status' ),
	'readOnly'      => true,
	'enableSorting' => false,
	'elements'      => array(
		array(
			'value' => true,
			'label' => __( 'Active' ),
		),
		array(
			'value' => false,
			'label' => __( 'Inactive' ),
		),
	),
	'filterBy'      => array( 'operators' => array( 'is' ) ),
);
