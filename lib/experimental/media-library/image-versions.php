<?php
/**
 * Groups edited copies of an image in the Media Library.
 *
 * Editing an image in the block editor saves a new attachment and records the
 * first image in the chain as `_wp_attachment_edit_root_id`. This file uses
 * that record to show one Media Library item per image: the current version,
 * which is the newest edit unless someone chose another one.
 *
 * Every version stays its own attachment, so content that uses one is unaffected.
 *
 * @package gutenberg
 */

/**
 * Post meta key, stored on the edit root, for the version chosen as current.
 */
const GUTENBERG_CURRENT_IMAGE_VERSION_META_KEY = '_wp_attachment_current_version_id';

/**
 * Returns the ID shared by every version of an image: the edit root's.
 *
 * @param int $attachment_id Attachment ID.
 * @return int The edit root ID, or the given ID when the image is not an edit.
 */
function gutenberg_get_image_versions_root_id( int $attachment_id ): int {
	$root_id = gutenberg_get_edit_root_attachment_id( $attachment_id );

	return $root_id ? $root_id : $attachment_id;
}

/**
 * Returns the images that have edited copies, with the IDs of all their versions.
 *
 * @global wpdb $wpdb WordPress database abstraction object.
 *
 * @return array<int, int[]> Version IDs in ascending order, keyed by edit root ID.
 */
function gutenberg_get_image_version_groups(): array {
	/** @var wpdb $wpdb */
	global $wpdb;

	$cache_key = 'gutenberg_image_version_groups:' . wp_cache_get_last_changed( 'posts' );
	$groups    = wp_cache_get( $cache_key, 'post-queries' );

	if ( is_array( $groups ) ) {
		/** @var array<int, int[]> $groups */
		return $groups;
	}

	/** @var array<int, object{ post_id: string, meta_value: string }>|null $rows */
	$rows = $wpdb->get_results(
		$wpdb->prepare(
			'SELECT post_id, meta_value FROM %i WHERE meta_key = %s',
			$wpdb->postmeta,
			GUTENBERG_EDIT_ROOT_ATTACHMENT_ID_META_KEY
		)
	);

	$groups = array();
	foreach ( $rows ?? array() as $row ) {
		$version_id = (int) $row->post_id;
		$root_id    = (int) $row->meta_value;

		if ( $root_id <= 0 || $root_id === $version_id ) {
			continue;
		}

		$groups[ $root_id ][] = $version_id;
	}

	foreach ( $groups as $root_id => $version_ids ) {
		$version_ids[] = $root_id;
		$version_ids   = array_values( array_unique( $version_ids ) );
		sort( $version_ids );
		$groups[ $root_id ] = $version_ids;
	}

	wp_cache_set( $cache_key, $groups, 'post-queries', DAY_IN_SECONDS );

	return $groups;
}

/**
 * Picks the current version from the available versions of an image.
 *
 * @param int   $root_id     Edit root ID.
 * @param int[] $version_ids IDs of the versions to pick from. Must not be empty.
 * @return int The chosen version when it is available, otherwise the newest one.
 *
 * @phpstan-param non-empty-array<int> $version_ids
 */
function gutenberg_pick_current_image_version( int $root_id, array $version_ids ): int {
	$chosen_id = get_post_meta( $root_id, GUTENBERG_CURRENT_IMAGE_VERSION_META_KEY, true );
	$chosen_id = is_numeric( $chosen_id ) ? (int) $chosen_id : 0;

	return in_array( $chosen_id, $version_ids, true ) ? $chosen_id : max( $version_ids );
}

/**
 * Finds the versions a Media Library query should leave out.
 *
 * The same query is run against the versions alone first. An image is then
 * represented by its current version, or by the newest matching version when
 * the filters or the search exclude the current one. That way a search for an
 * earlier version still finds it.
 *
 * @param array<string, mixed> $query_vars The query variables of the Media Library query.
 * @return int[] Attachment IDs to exclude.
 */
function gutenberg_get_superseded_image_version_ids( array $query_vars ): array {
	$groups = gutenberg_get_image_version_groups();

	if ( ! $groups ) {
		return array();
	}

	// WP_Query removes this filter once it has read it, so put it back for the
	// Media Library query itself.
	$search_filenames = has_filter( 'wp_allow_query_attachment_by_filename' );

	unset( $query_vars['paged'], $query_vars['offset'] );
	$query = new WP_Query(
		array_merge(
			$query_vars,
			array(
				'post__in'               => array_merge( ...array_values( $groups ) ),
				'fields'                 => 'ids',
				'posts_per_page'         => -1,
				'nopaging'               => true,
				'orderby'                => 'none',
				'no_found_rows'          => true,
				'update_post_meta_cache' => false,
				'update_post_term_cache' => false,
			)
		)
	);

	if ( $search_filenames ) {
		add_filter( 'wp_allow_query_attachment_by_filename', '__return_true' );
	}

	/** @var int[] $matching_ids */
	$matching_ids = $query->posts;

	update_meta_cache( 'post', array_keys( $groups ) );

	$superseded_ids = array();
	foreach ( $groups as $root_id => $version_ids ) {
		$available_ids = array_values( array_intersect( $version_ids, $matching_ids ) );

		if ( count( $available_ids ) < 2 ) {
			continue;
		}

		$superseded_ids = array_merge(
			$superseded_ids,
			array_diff( $available_ids, array( gutenberg_pick_current_image_version( $root_id, $available_ids ) ) )
		);
	}

	return $superseded_ids;
}

/**
 * Adds the superseded versions to the exclusions of a Media Library query.
 *
 * @param array<string, mixed> $query_vars Query variables.
 * @return array<string, mixed> Query variables.
 */
function gutenberg_group_image_versions_in_query_vars( array $query_vars ): array {
	$post_status = $query_vars['post_status'] ?? '';

	// The trash lists every item, and a request for specific items must get them.
	if ( 'trash' === $post_status || ! empty( $query_vars['post__in'] ) ) {
		return $query_vars;
	}

	$superseded_ids = gutenberg_get_superseded_image_version_ids( $query_vars );

	if ( $superseded_ids ) {
		$excluded_ids = $query_vars['post__not_in'] ?? array();

		$query_vars['post__not_in'] = array_merge(
			is_array( $excluded_ids ) ? wp_parse_id_list( $excluded_ids ) : array(),
			$superseded_ids
		);
	}

	return $query_vars;
}

/**
 * Groups versions in the grid view.
 *
 * Only requests from the Media Library screen ask for this. Media modals share
 * the same Ajax action and keep listing every version, so any of them can still
 * be inserted.
 *
 * @param array<string, mixed> $query_vars Query variables.
 * @return array<string, mixed> Query variables.
 */
function gutenberg_group_image_versions_in_grid( $query_vars ) {
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only listing; core's handler has no nonce either.
	if ( empty( $_REQUEST['group_image_versions'] ) ) {
		return $query_vars;
	}

	return gutenberg_group_image_versions_in_query_vars( $query_vars );
}
add_filter( 'ajax_query_attachments_args', 'gutenberg_group_image_versions_in_grid', 100 );

/**
 * Groups versions in the list view.
 *
 * @global string $pagenow The filename of the current screen.
 *
 * @param WP_Query $query The query about to run.
 */
function gutenberg_group_image_versions_in_list( WP_Query $query ): void {
	global $pagenow;

	if (
		! is_admin() ||
		'upload.php' !== $pagenow ||
		! $query->is_main_query() ||
		'attachment' !== $query->get( 'post_type' )
	) {
		return;
	}

	/** @var array<string, mixed> $query_vars */
	$query_vars        = $query->query_vars;
	$query->query_vars = gutenberg_group_image_versions_in_query_vars( $query_vars );
}
add_action( 'pre_get_posts', 'gutenberg_group_image_versions_in_list', 100 );

/**
 * Checks whether the current user can choose the current version of an image.
 *
 * @param int $attachment_id ID of any version of the image.
 * @return bool Whether the user can choose.
 */
function gutenberg_can_set_current_image_version( int $attachment_id ): bool {
	// The choice is stored on the edit root and changes what everyone sees.
	return current_user_can( 'upload_files' )
		&& current_user_can( 'edit_post', $attachment_id )
		&& current_user_can( 'edit_post', gutenberg_get_image_versions_root_id( $attachment_id ) );
}

/**
 * Describes every version of an image that the current user can read.
 *
 * @param int $attachment_id ID of any version of the image.
 * @return array<int, array{
 *     id: int,
 *     label: string,
 *     title: string,
 *     isOriginal: bool,
 *     isCurrent: bool,
 *     canSetCurrent: bool,
 *     width: int,
 *     height: int,
 *     date: string,
 *     thumbnail: string,
 *     editLink: string,
 * }> The versions, oldest first. Empty when the image has no other version.
 */
function gutenberg_get_image_versions( int $attachment_id ): array {
	$root_id = gutenberg_get_image_versions_root_id( $attachment_id );
	$groups  = gutenberg_get_image_version_groups();

	if ( ! isset( $groups[ $root_id ] ) ) {
		return array();
	}

	_prime_post_caches( $groups[ $root_id ], false, true );

	$version_ids = array_values(
		array_filter(
			$groups[ $root_id ],
			static function ( int $version_id ): bool {
				return 'attachment' === get_post_type( $version_id )
					&& 'trash' !== get_post_status( $version_id )
					&& current_user_can( 'read_post', $version_id );
			}
		)
	);

	if ( count( $version_ids ) < 2 ) {
		return array();
	}

	$current_id  = gutenberg_pick_current_image_version( $root_id, $version_ids );
	$edit_number = 0;
	$versions    = array();

	foreach ( $version_ids as $version_id ) {
		$metadata = wp_get_attachment_metadata( $version_id );
		$metadata = is_array( $metadata ) ? $metadata : array();

		// After the original is deleted an edit becomes the root. `parent_image`
		// tells it apart from an upload.
		$is_original = $version_id === $root_id && empty( $metadata['parent_image'] );
		if ( ! $is_original ) {
			++$edit_number;
		}

		$versions[] = array(
			'id'            => $version_id,
			'label'         => $is_original
				? __( 'Original', 'gutenberg' )
				/* translators: %d: Position of the edit, counting from the first one. */
				: sprintf( __( 'Edit %d', 'gutenberg' ), $edit_number ),
			'title'         => html_entity_decode( get_the_title( $version_id ), ENT_QUOTES, get_bloginfo( 'charset' ) ),
			'isOriginal'    => $is_original,
			'isCurrent'     => $version_id === $current_id,
			'canSetCurrent' => gutenberg_can_set_current_image_version( $version_id ),
			'width'         => (int) ( $metadata['width'] ?? 0 ),
			'height'        => (int) ( $metadata['height'] ?? 0 ),
			'date'          => (string) get_the_date( '', $version_id ),
			'thumbnail'     => (string) wp_get_attachment_image_url( $version_id, 'medium' ),
			'editLink'      => (string) get_edit_post_link( $version_id, 'raw' ),
		);
	}

	return $versions;
}

/**
 * Adds the versions of an image to its data in the grid view.
 *
 * @param array<string, mixed> $response   Prepared attachment data.
 * @param WP_Post              $attachment Attachment.
 * @return array<string, mixed> Prepared attachment data.
 */
function gutenberg_add_image_versions_to_js( $response, $attachment ) {
	if ( is_admin() ) {
		$response['imageVersions'] = gutenberg_get_image_versions( $attachment->ID );
	}

	return $response;
}
add_filter( 'wp_prepare_attachment_for_js', 'gutenberg_add_image_versions_to_js', 10, 2 );

/**
 * Registers the route that chooses the current version of an image.
 */
function gutenberg_register_current_image_version_route(): void {
	register_rest_route(
		'wp/v2',
		'/media/(?P<id>[\d]+)/current-version',
		array(
			'args' => array(
				'id' => array(
					'description' => __( 'Unique identifier for the attachment to make the current version.', 'gutenberg' ),
					'type'        => 'integer',
				),
			),
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'gutenberg_set_current_image_version',
				'permission_callback' => 'gutenberg_set_current_image_version_permissions_check',
			),
		)
	);
}
add_action( 'rest_api_init', 'gutenberg_register_current_image_version_route' );

/**
 * Checks if a request can choose the current version of an image.
 *
 * @param WP_REST_Request $request Request.
 * @return true|WP_Error True when allowed, an error otherwise.
 *
 * @phpstan-param WP_REST_Request<array{ id: int }> $request
 */
function gutenberg_set_current_image_version_permissions_check( WP_REST_Request $request ) {
	$attachment_id = (int) $request['id'];

	if ( 'attachment' !== get_post_type( $attachment_id ) ) {
		return new WP_Error(
			'rest_post_invalid_id',
			__( 'Invalid attachment ID.', 'gutenberg' ),
			array( 'status' => 404 )
		);
	}

	if ( ! gutenberg_can_set_current_image_version( $attachment_id ) ) {
		return new WP_Error(
			'rest_cannot_set_current_version',
			__( 'Sorry, you are not allowed to change the current version of this image.', 'gutenberg' ),
			array( 'status' => rest_authorization_required_code() )
		);
	}

	return true;
}

/**
 * Makes an attachment the current version of its image.
 *
 * @param WP_REST_Request $request Request.
 * @return WP_REST_Response|WP_Error Every version of the image, or an error.
 *
 * @phpstan-param WP_REST_Request<array{ id: int }> $request
 */
function gutenberg_set_current_image_version( WP_REST_Request $request ) {
	$attachment_id = (int) $request['id'];
	$version_ids   = wp_list_pluck( gutenberg_get_image_versions( $attachment_id ), 'id' );

	if ( ! in_array( $attachment_id, $version_ids, true ) ) {
		return new WP_Error(
			'rest_no_image_versions',
			__( 'This image has no other versions.', 'gutenberg' ),
			array( 'status' => 400 )
		);
	}

	update_post_meta(
		gutenberg_get_image_versions_root_id( $attachment_id ),
		GUTENBERG_CURRENT_IMAGE_VERSION_META_KEY,
		$attachment_id
	);

	return rest_ensure_response( gutenberg_get_image_versions( $attachment_id ) );
}

/**
 * Makes a new edit the current version by dropping any earlier choice.
 *
 * @param array<string, mixed> $new_image_meta    Metadata for the new image (unused).
 * @param int                  $new_attachment_id ID of the new image.
 * @return array<string, mixed> Metadata for the new image.
 */
function gutenberg_reset_current_image_version_on_edit( $new_image_meta, $new_attachment_id ) {
	$root_id = gutenberg_get_image_versions_root_id( (int) $new_attachment_id );

	if ( $root_id > 0 && current_user_can( 'edit_post', $root_id ) ) {
		delete_post_meta( $root_id, GUTENBERG_CURRENT_IMAGE_VERSION_META_KEY );
	}

	return $new_image_meta;
}
// Runs after the edit root is recorded at priority 10.
add_filter( 'wp_edited_image_metadata', 'gutenberg_reset_current_image_version_on_edit', 20, 2 );

/**
 * Keeps the remaining versions grouped when one of them is deleted.
 *
 * Deleting an edit root clears it from its edits, which would split them into
 * separate items. The oldest edit takes over as the root first.
 *
 * @param int $attachment_id ID of the attachment being deleted.
 */
function gutenberg_keep_image_versions_grouped_on_delete( $attachment_id ): void {
	$attachment_id = (int) $attachment_id;
	$root_id       = gutenberg_get_image_versions_root_id( $attachment_id );

	if ( $root_id <= 0 ) {
		return;
	}

	$chosen_id = get_post_meta( $root_id, GUTENBERG_CURRENT_IMAGE_VERSION_META_KEY, true );
	$chosen_id = is_numeric( $chosen_id ) ? (int) $chosen_id : 0;

	if ( $chosen_id === $attachment_id ) {
		delete_post_meta( $root_id, GUTENBERG_CURRENT_IMAGE_VERSION_META_KEY );
		$chosen_id = 0;
	}

	if ( $root_id !== $attachment_id ) {
		return;
	}

	$groups   = gutenberg_get_image_version_groups();
	$edit_ids = array_values( array_diff( $groups[ $root_id ] ?? array(), array( $root_id ) ) );

	$new_root_id = array_shift( $edit_ids );
	if ( ! $new_root_id || $new_root_id < 0 ) {
		return;
	}

	delete_post_meta( $new_root_id, GUTENBERG_EDIT_ROOT_ATTACHMENT_ID_META_KEY );

	foreach ( $edit_ids as $edit_id ) {
		update_post_meta( $edit_id, GUTENBERG_EDIT_ROOT_ATTACHMENT_ID_META_KEY, $new_root_id );
	}

	if ( $chosen_id ) {
		update_post_meta( $new_root_id, GUTENBERG_CURRENT_IMAGE_VERSION_META_KEY, $chosen_id );
	}
}
// Runs before the edit root is cleared at priority 10.
add_action( 'delete_attachment', 'gutenberg_keep_image_versions_grouped_on_delete', 5 );

/**
 * Prints the element the versions script renders into.
 *
 * @param string $context  Where the versions are shown: `list` or `edit`.
 * @param int    $image_id ID of the image being shown.
 */
function gutenberg_print_image_versions_mount( string $context, int $image_id ): void {
	// esc_attr() leaves existing entities as they are, so "&quot;" in a title would end a JSON string.
	$versions = (string) wp_json_encode(
		gutenberg_get_image_versions( $image_id ),
		JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
	);

	printf(
		'<div class="media-library-versions-mount" data-context="%s" data-image-id="%d" data-versions="%s"></div>',
		esc_attr( $context ),
		(int) $image_id,
		esc_attr( $versions )
	);
}

/**
 * Adds a Versions column to the list view, after the file name.
 *
 * @param array<string, string> $columns Column titles keyed by column name.
 * @return array<string, string> Column titles keyed by column name.
 */
function gutenberg_add_image_versions_column( $columns ) {
	$position = array_search( 'title', array_keys( $columns ), true );
	$position = false === $position ? count( $columns ) : $position + 1;

	return array_slice( $columns, 0, $position, true )
		+ array( 'image-versions' => _x( 'Versions', 'column name', 'gutenberg' ) )
		+ array_slice( $columns, $position, null, true );
}
add_filter( 'manage_media_columns', 'gutenberg_add_image_versions_column' );

/**
 * Prints the Versions column of the list view.
 *
 * @param string $column_name Column name.
 * @param int    $post_id     Attachment ID.
 */
function gutenberg_print_image_versions_column( $column_name, $post_id ): void {
	if ( 'image-versions' !== $column_name ) {
		return;
	}

	if ( 'trash' === get_post_status( $post_id ) || ! gutenberg_get_image_versions( (int) $post_id ) ) {
		printf(
			'<span aria-hidden="true">&#8212;</span><span class="screen-reader-text">%s</span>',
			esc_html__( 'No other versions', 'gutenberg' )
		);
		return;
	}

	gutenberg_print_image_versions_mount( 'list', (int) $post_id );
}
add_action( 'manage_media_custom_column', 'gutenberg_print_image_versions_column', 10, 2 );

/**
 * Makes the list view's row actions say that they remove one version only.
 *
 * @param array<string, string> $actions Row actions.
 * @param WP_Post               $post    Attachment.
 * @return array<string, string> Row actions.
 */
function gutenberg_label_image_version_row_actions( $actions, $post ) {
	if ( 'trash' === $post->post_status || ! gutenberg_get_image_versions( $post->ID ) ) {
		return $actions;
	}

	$title  = _draft_or_post_title( $post );
	$labels = array(
		'delete' => array(
			__( 'Delete this version', 'gutenberg' ),
			/* translators: %s: Attachment title. */
			sprintf( __( 'Delete this version of &#8220;%s&#8221; permanently', 'gutenberg' ), $title ),
		),
		'trash'  => array(
			__( 'Trash this version', 'gutenberg' ),
			/* translators: %s: Attachment title. */
			sprintf( __( 'Move this version of &#8220;%s&#8221; to the Trash', 'gutenberg' ), $title ),
		),
	);

	foreach ( $labels as $action => list( $text, $aria_label ) ) {
		if ( ! isset( $actions[ $action ] ) ) {
			continue;
		}

		$processor = new WP_HTML_Tag_Processor( $actions[ $action ] );
		if ( ! $processor->next_tag( 'a' ) ) {
			continue;
		}
		$processor->set_attribute( 'aria-label', html_entity_decode( $aria_label, ENT_QUOTES, 'UTF-8' ) );
		if ( $processor->next_token() && '#text' === $processor->get_token_type() ) {
			$processor->set_modifiable_text( $text );
		}
		$actions[ $action ] = $processor->get_updated_html();
	}

	return $actions;
}
add_filter( 'media_row_actions', 'gutenberg_label_image_version_row_actions', 10, 2 );

/**
 * Adds a Versions box to the Edit Media screen, where the list view links to.
 *
 * @param WP_Post $post Attachment being edited.
 */
function gutenberg_add_image_versions_meta_box( WP_Post $post ): void {
	if ( ! gutenberg_get_image_versions( $post->ID ) ) {
		return;
	}

	add_meta_box(
		'image-versions',
		__( 'Versions', 'gutenberg' ),
		static function ( WP_Post $post ): void {
			gutenberg_print_image_versions_mount( 'edit', $post->ID );
		},
		'attachment',
		'normal',
		'high'
	);
}
add_action( 'add_meta_boxes_attachment', 'gutenberg_add_image_versions_meta_box' );

/**
 * Enqueues the versions script on the Media Library and Edit Media screens.
 *
 * @param string $hook_suffix The current admin page.
 */
function gutenberg_enqueue_image_versions( $hook_suffix ): void {
	$screen = get_current_screen();

	if (
		'upload.php' !== $hook_suffix &&
		! ( 'post.php' === $hook_suffix && $screen && 'attachment' === $screen->post_type )
	) {
		return;
	}

	wp_enqueue_script( 'wp-media-library-versions' );
	wp_enqueue_style( 'wp-media-library-versions' );
}
add_action( 'admin_enqueue_scripts', 'gutenberg_enqueue_image_versions' );
