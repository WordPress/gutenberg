<?php
/**
 * Media folders: a hierarchical taxonomy for organizing attachments.
 *
 * Experimental. Loaded from `lib/load.php` only when the `gutenberg-media-folders`
 * experiment is enabled, so with the experiment off the taxonomy is never
 * registered and every consumer degrades to the pre-existing behaviour.
 *
 * @package gutenberg
 */

/**
 * Registers the `wp_media_folder` taxonomy on attachments.
 *
 * Storing folders as a taxonomy (rather than a custom table or a custom post
 * type) is what makes them interoperable: `show_in_rest` alone yields term CRUD
 * via `WP_REST_Terms_Controller`, a `media-folders` collection parameter on
 * `/wp/v2/media` for filtering, and a `media-folders` field on each attachment
 * record for assignment — so the editor needs no bespoke endpoints.
 *
 * Registered as hierarchical even though the current UI only creates top-level
 * folders: nesting is the expected direction, and changing `hierarchical` later
 * would mean re-registering an already-populated taxonomy.
 */
function gutenberg_register_media_folder_taxonomy() {
	register_taxonomy(
		'wp_media_folder',
		'attachment',
		array(
			'hierarchical'          => true,
			// Folders are an admin-side organizational tool: they have no
			// public archive, permalink or query var of their own.
			'public'                => false,
			'publicly_queryable'    => false,
			'rewrite'               => false,
			'query_var'             => false,
			// Surfaces the taxonomy on the attachment edit screen, which is a
			// useful way to inspect assignments while the feature is
			// experimental.
			'show_ui'               => true,
			// Adds a Folders item under Media. The editor only creates flat
			// folders and cannot rename or delete one, so the term screen is
			// currently the only way to nest, rename or remove a folder, and
			// the only place the term counts are visible.
			//
			// TODO: decide whether folders belong in the admin menu before
			// landing the feature. This is here to inspect and manage the
			// taxonomy while it is experimental, not necessarily as the
			// intended home for managing folders.
			'show_in_menu'          => true,
			'show_in_nav_menus'     => false,
			'show_in_rest'          => true,
			'rest_base'             => 'media-folders',
			// The default `_update_post_term_count` bases an attachment's count
			// on its *parent post's* status, and only counts attachments with
			// `post_parent > 0`. Media in a folder is typically unattached, so
			// the default would report every folder as empty. The generic
			// callback simply counts term relationships, which is what a folder
			// means here.
			'update_count_callback' => '_update_generic_term_count',
			'capabilities'          => array(
				'manage_terms' => 'manage_categories',
				'edit_terms'   => 'manage_categories',
				'delete_terms' => 'manage_categories',
				// Anyone who can upload media can file it into an existing
				// folder; only editors and above can create or rename folders.
				'assign_terms' => 'upload_files',
			),
			'labels'                => array(
				'name'                       => _x( 'Folders', 'taxonomy general name', 'gutenberg' ),
				'singular_name'              => _x( 'Folder', 'taxonomy singular name', 'gutenberg' ),
				'menu_name'                  => __( 'Folders', 'gutenberg' ),
				'all_items'                  => __( 'All folders', 'gutenberg' ),
				'edit_item'                  => __( 'Edit folder', 'gutenberg' ),
				'view_item'                  => __( 'View folder', 'gutenberg' ),
				'update_item'                => __( 'Update folder', 'gutenberg' ),
				'add_new_item'               => __( 'Add folder', 'gutenberg' ),
				'new_item_name'              => __( 'New folder name', 'gutenberg' ),
				'parent_item'                => __( 'Parent folder', 'gutenberg' ),
				'parent_item_colon'          => __( 'Parent folder:', 'gutenberg' ),
				'search_items'               => __( 'Search folders', 'gutenberg' ),
				'not_found'                  => __( 'No folders found.', 'gutenberg' ),
				'no_terms'                   => __( 'No folders', 'gutenberg' ),
				'items_list'                 => __( 'Folders list', 'gutenberg' ),
				'items_list_navigation'      => __( 'Folders list navigation', 'gutenberg' ),
				'back_to_items'              => __( '&larr; Go to folders', 'gutenberg' ),
				'item_link'                  => __( 'Folder Link', 'gutenberg' ),
				'item_link_description'      => __( 'A link to a folder.', 'gutenberg' ),
				'separate_items_with_commas' => __( 'Separate folders with commas', 'gutenberg' ),
				'add_or_remove_items'        => __( 'Add or remove folders', 'gutenberg' ),
				'choose_from_most_used'      => __( 'Choose from the most used folders', 'gutenberg' ),
			),
		)
	);
}
add_action( 'init', 'gutenberg_register_media_folder_taxonomy' );

/**
 * Adds the Folders field to the form of the media editor.
 *
 * The `attachment` view configuration sets its `form` to a fixed list of
 * fields, see _gutenberg_get_entity_view_config_posttype_attachment(). This
 * runs at the default priority, after that base definition at priority 5, and
 * `merge()` matches the members of `form.fields` by identity: the entry below
 * has an id no member carries, so it is appended to the end of the list.
 *
 * The field itself is registered with the `attachment` field collection, see
 * packages/core-fields/src/attachment/media_folders/field.php.
 *
 * @param Gutenberg_View_Config_Data $data The view configuration container for the entity.
 * @return Gutenberg_View_Config_Data The updated view configuration container.
 */
function gutenberg_add_media_folders_to_attachment_form( $data ) {
	return $data->merge(
		array(
			'form' => array(
				'fields' => array(
					array(
						'id'     => 'media-folders',
						'layout' => array(
							'type'                   => 'panel',
							'showPlaceholderIfEmpty' => true,
						),
					),
				),
			),
		),
		1
	);
}
add_filter(
	gutenberg_get_entity_view_config_hook_name( 'postType', 'attachment' ),
	'gutenberg_add_media_folders_to_attachment_form',
	10,
	1
);

/**
 * Adds the Folders field to the classic media modal and to the attachment
 * details of the Media Library grid.
 *
 * `get_attachment_fields_to_edit()` and `get_compat_media_markup()` only list
 * an attachment taxonomy whose `public` and `show_ui` are both true. Folders
 * are deliberately not public — they have no archive, permalink or query var —
 * so the field is added here rather than by claiming otherwise.
 *
 * The entry mirrors the one core builds for a public attachment taxonomy, so
 * the modal renders it as core would: a text input of comma-separated slugs,
 * made read-only for a user who cannot edit the attachment. Saving needs no
 * work either, since `wp_ajax_save_attachment_compat()` writes every
 * attachment taxonomy that was posted, without the `public` check the display
 * side applies.
 *
 * Note this means a user who can edit the attachment can create a folder by
 * typing a name that does not exist yet, because `wp_set_object_terms()` falls
 * back to `wp_insert_term()`. That is core's behaviour for every attachment
 * taxonomy, and it sidesteps the `manage_categories` requirement this
 * taxonomy sets for `edit_terms`. Guarding it is left as an open question:
 * the save path reads the posted values directly rather than through a
 * filter, so refusing a term there fails the whole assignment silently.
 *
 * @param array   $form_fields The attachment form fields, keyed by name.
 * @param WP_Post $post        The attachment being edited.
 * @return array The form fields, with Folders added.
 */
function gutenberg_add_media_folders_to_attachment_fields( $form_fields, $post ) {
	// Already listed because the taxonomy became public, or not registered at
	// all because the experiment is off.
	if ( isset( $form_fields['wp_media_folder'] ) || ! taxonomy_exists( 'wp_media_folder' ) ) {
		return $form_fields;
	}

	$field = (array) get_taxonomy( 'wp_media_folder' );

	$terms = get_object_term_cache( $post->ID, 'wp_media_folder' );
	if ( false === $terms ) {
		$terms = wp_get_object_terms( $post->ID, 'wp_media_folder' );
	}
	if ( is_wp_error( $terms ) ) {
		return $form_fields;
	}

	$field['value']    = implode( ', ', wp_list_pluck( $terms, 'slug' ) );
	$field['taxonomy'] = true;

	$form_fields['wp_media_folder'] = $field;

	return $form_fields;
}
add_filter( 'attachment_fields_to_edit', 'gutenberg_add_media_folders_to_attachment_fields', 10, 2 );
