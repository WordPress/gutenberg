<?php
/**
 * The status of a post edited with a select, for narrow screens such as the
 * quick edit drawer, for every post type but the design ones. It is the
 * status field of `../status/field.php`, which edits it with a radio group;
 * the views keep using that one, so this one can't be shown, sorted, or
 * filtered by. Its JavaScript parts are in `field.tsx`, next to this file.
 *
 * @package WordPress
 */

return array_merge(
	require __DIR__ . '/../status/field.php',
	array(
		'enableHiding'  => false,
		'enableSorting' => false,
		'filterBy'      => false,
	)
);
