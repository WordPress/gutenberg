<?php
/**
 * Edits attachments in place over the REST API.
 *
 * Core's `/wp/v2/media/<id>/edit` endpoint saves an edit as a new attachment.
 * The classic Edit Media screen instead preserves the attachment and swaps
 * its file for a new `-e<suffix>` one, keeping the previous files listed in
 * `_wp_attachment_backup_sizes` so that `wp_restore_image()` can restore them.
 * In core, only admin-ajax reaches that path, it isn't available in the REST API.
 *
 * This file brings the same behaviour to the REST API:
 *
 * - `gutenberg_media_editor_commit_image_file()` provides the main logic:
 *   given a full-size image file already saved next to the current one, it does the
 *   bookkeeping `wp_save_image()` does. The backup meta is the same, so the
 *   classic screen's "Restore original image" keeps working on the result.
 * - `/wp/v2/media/<id>/edit` accepts further methods. `POST` creates a new
 *   attachment from the edit, as it does prior to this change. `PUT` and
 *   `PATCH` take the same arguments, run the same modifiers, and commit the
 *   result to this attachment in place.
 * - `DELETE` on the same route removes the edits: it wraps
 *   `wp_restore_image()`, which puts the backed-up original and its sizes
 *   back as the attachment's main image. An attachment that can be restored
 *   carries a `wp:action-restore-original` link in the edit context, the way
 *   core advertises other available actions; nothing about the backup itself
 *   is exposed.
 *
 * The pixels are processed on the server here. An in-place edit processed in
 * the browser is not covered; it would send its files through `/sideload` and
 * `/finalize` and reuse the commit bookkeeping and the restore handler.
 *
 * Which attachments controller class is active depends on a filter, so this file
 * uses filters rather than subclassing the Attachments controller itself.
 *
 * The handlers are added to core's `/edit` route on `rest_endpoints`, so they
 * are matched, validated and described like any other, and the link is injected
 * via `rest_prepare_attachment`.
 *
 * In core these will be changes to the controller's `register_routes()` and
 * `prepare_links()`, with new callbacks beside `edit_media_item()`, and the commit and modifier functions
 * would be shared with `wp_save_image()`.
 *
 * @package gutenberg
 */

/**
 * Returns the path to save an edited full-size image to.
 *
 * Same naming as `wp_save_image()`: the current filename with any `-e<digits>`
 * replaced by a fresh `-e<suffix>`, bumped until the file does not exist.
 * With `IMAGE_EDIT_OVERWRITE`, once the original is backed up, later edits
 * overwrite the current edited file instead.
 *
 * @param int $attachment_id Attachment ID.
 * @return string Absolute path.
 */
function gutenberg_media_editor_get_edit_file_path( $attachment_id ) {
	$path         = get_attached_file( $attachment_id );
	$basename     = wp_basename( $path );
	$dirname      = dirname( $path );
	$ext          = pathinfo( $path, PATHINFO_EXTENSION );
	$filename     = pathinfo( $path, PATHINFO_FILENAME );
	$backup_sizes = get_post_meta( $attachment_id, '_wp_attachment_backup_sizes', true );

	if ( defined( 'IMAGE_EDIT_OVERWRITE' ) && IMAGE_EDIT_OVERWRITE
		&& isset( $backup_sizes['full-orig'] ) && $backup_sizes['full-orig']['file'] !== $basename
	) {
		return $path;
	}

	$suffix = time() . wp_rand( 100, 999 );
	while ( true ) {
		$filename = preg_replace( '/-e([0-9]+)$/', '', $filename ) . "-e{$suffix}";
		$new_path = "{$dirname}/{$filename}.{$ext}";
		if ( ! file_exists( $new_path ) ) {
			return $new_path;
		}
		++$suffix;
	}
}

/**
 * Makes a saved image file the attachment's current full-size file.
 *
 * The bookkeeping half of `wp_save_image()`, for every image size: back up
 * the current files in `_wp_attachment_backup_sizes`, point the attachment at
 * the new file, regenerate the sub-sizes from it, and store the metadata. The
 * previous files stay on disk unless `IMAGE_EDIT_OVERWRITE` is set, in which
 * case files from earlier edits are deleted and only the original is kept.
 * `original_image` (the pre-scaling upload) is left alone, as core does.
 *
 * If the metadata cannot be stored, the attachment is pointed back at its
 * previous file and metadata. No files are deleted: the new sub-sizes stay on
 * disk, unreferenced, and the new full-size file is left to the caller, which
 * created it.
 *
 * @param int    $attachment_id Attachment ID.
 * @param string $new_path      Absolute path of the new full-size file,
 *                              from gutenberg_media_editor_get_edit_file_path().
 * @return array|WP_Error The new attachment metadata.
 */
function gutenberg_media_editor_commit_image_file( $attachment_id, $new_path ) {
	$meta = wp_get_attachment_metadata( $attachment_id );
	if ( ! is_array( $meta ) || empty( $meta['file'] ) ) {
		return new WP_Error(
			'rest_unknown_attachment',
			__( 'Unable to get meta information for file.', 'gutenberg' ),
			array( 'status' => 404 )
		);
	}
	$old_meta = $meta;
	if ( ! isset( $meta['sizes'] ) || ! is_array( $meta['sizes'] ) ) {
		$meta['sizes'] = array();
	}

	$backup_sizes = get_post_meta( $attachment_id, '_wp_attachment_backup_sizes', true );
	if ( ! is_array( $backup_sizes ) ) {
		$backup_sizes = array();
	}
	$old_backup_sizes = $backup_sizes;

	$editor = wp_get_image_editor( $new_path );
	if ( is_wp_error( $editor ) ) {
		return new WP_Error(
			'rest_unknown_image_file_type',
			__( 'Unable to edit this image.', 'gutenberg' ),
			array( 'status' => 500 )
		);
	}
	$size = $editor->get_size();

	$overwrite = defined( 'IMAGE_EDIT_OVERWRITE' ) && IMAGE_EDIT_OVERWRITE;
	$path      = get_attached_file( $attachment_id );
	$basename  = wp_basename( $path );
	$dirname   = dirname( $path );
	// Tags the backups of files that earlier edits produced, as in core.
	$suffix = time() . wp_rand( 100, 999 );

	// Back up the current full size.
	$tag = false;
	if ( isset( $backup_sizes['full-orig'] ) ) {
		if ( ! $overwrite && $backup_sizes['full-orig']['file'] !== $basename ) {
			$tag = "full-$suffix";
		}
	} else {
		$tag = 'full-orig';
	}
	if ( $tag ) {
		$backup_sizes[ $tag ] = array(
			'width'    => $meta['width'],
			'height'   => $meta['height'],
			'filesize' => isset( $meta['filesize'] ) ? $meta['filesize'] : null,
			'file'     => $basename,
		);
	}

	if ( $path !== $new_path && ! update_attached_file( $attachment_id, $new_path ) ) {
		return new WP_Error(
			'rest_cannot_update_attachment',
			__( 'Unable to update the attachment file.', 'gutenberg' ),
			array( 'status' => 500 )
		);
	}

	$meta['file']     = _wp_relative_upload_path( $new_path );
	$meta['width']    = $size['width'];
	$meta['height']   = $size['height'];
	$meta['filesize'] = wp_filesize( $new_path );

	/*
	 * Sub-size files from earlier edits would otherwise be overwritten by the
	 * new sizes, or left behind. See https://core.trac.wordpress.org/ticket/32171.
	 */
	if ( $overwrite ) {
		foreach ( $meta['sizes'] as $size_data ) {
			if ( ! empty( $size_data['file'] ) && preg_match( '/-e[0-9]{13}-/', $size_data['file'] ) ) {
				wp_delete_file( path_join( $dirname, $size_data['file'] ) );
			}
		}
	}

	$additional_sizes = wp_get_additional_image_sizes();
	$resize_args      = array();
	foreach ( get_intermediate_image_sizes() as $size_name ) {
		if ( isset( $meta['sizes'][ $size_name ] ) ) {
			$tag = false;
			if ( isset( $backup_sizes[ "$size_name-orig" ] ) ) {
				if ( ! $overwrite && $backup_sizes[ "$size_name-orig" ]['file'] !== $meta['sizes'][ $size_name ]['file'] ) {
					$tag = "$size_name-$suffix";
				}
			} else {
				$tag = "$size_name-orig";
			}
			if ( $tag ) {
				$backup_sizes[ $tag ] = $meta['sizes'][ $size_name ];
			}
		}

		if ( isset( $additional_sizes[ $size_name ] ) ) {
			$width  = (int) $additional_sizes[ $size_name ]['width'];
			$height = (int) $additional_sizes[ $size_name ]['height'];
			$crop   = $additional_sizes[ $size_name ]['crop'];
		} else {
			$width  = (int) get_option( "{$size_name}_size_w" );
			$height = (int) get_option( "{$size_name}_size_h" );
			$crop   = get_option( "{$size_name}_crop" );
		}

		$resize_args[ $size_name ] = array(
			'width'  => $width,
			'height' => $height,
			'crop'   => $crop,
		);
	}

	// `wp_save_image()` keeps the previous entry for a size the new image is
	// too small for, which leaves that size pointing at the image from before
	// the edit. Here the entry is removed; it is in the backup, and
	// `wp_restore_image()` puts it back.
	$meta['sizes'] = array_merge(
		array_diff_key( $meta['sizes'], $resize_args ),
		$editor->multi_resize( $resize_args )
	);

	// Both functions also return false when the value is unchanged, so each
	// write is only made, and checked, when there is something to write.
	$stored = true;
	if ( $meta !== $old_meta ) {
		$stored = wp_update_attachment_metadata( $attachment_id, $meta );
	}
	if ( $stored && $backup_sizes !== $old_backup_sizes ) {
		$stored = update_post_meta( $attachment_id, '_wp_attachment_backup_sizes', $backup_sizes );
	}

	if ( ! $stored ) {
		// Put the attachment back as it was. When the new file replaced the
		// current one (`IMAGE_EDIT_OVERWRITE`) there is nothing to go back to.
		if ( $path !== $new_path ) {
			update_attached_file( $attachment_id, $path );
			wp_update_attachment_metadata( $attachment_id, $old_meta );
		}
		return new WP_Error(
			'rest_cannot_update_attachment',
			__( 'Cannot save image metadata.', 'gutenberg' ),
			array( 'status' => 500 )
		);
	}

	return $meta;
}

/**
 * Applies `/edit` modifiers to an image editor.
 *
 * Copy of the loop in `WP_REST_Attachments_Controller::edit_media_item()`.
 * Crop arguments are percentages of the image at that point in the list.
 *
 * @param WP_Image_Editor $editor    The editor, loaded with the image.
 * @param array           $modifiers The `modifiers` request argument.
 * @return WP_Image_Editor|WP_Error The editor with the modifiers applied.
 */
function gutenberg_media_editor_apply_modifiers( WP_Image_Editor $editor, array $modifiers ) {
	// Apply any unapplied EXIF orientation so edits run in the upright frame the client previewed.
	$editor->maybe_exif_rotate();

	foreach ( $modifiers as $modifier ) {
		$args = $modifier['args'];
		switch ( $modifier['type'] ) {
			case 'flip':
				$result = $editor->flip( $args['flip']['vertical'], $args['flip']['horizontal'] );
				if ( is_wp_error( $result ) ) {
					return new WP_Error(
						'rest_image_flip_failed',
						__( 'Unable to flip this image.', 'gutenberg' ),
						array( 'status' => 500 )
					);
				}
				break;

			case 'rotate':
				// Rotation direction: clockwise vs. counterclockwise.
				$rotate = 0 - $args['angle'];
				if ( 0 !== $rotate ) {
					$result = $editor->rotate( $rotate );
					if ( is_wp_error( $result ) ) {
						return new WP_Error(
							'rest_image_rotation_failed',
							__( 'Unable to rotate this image.', 'gutenberg' ),
							array( 'status' => 500 )
						);
					}
				}
				break;

			case 'crop':
				$size   = $editor->get_size();
				$crop_x = (int) round( ( $size['width'] * $args['left'] ) / 100.0 );
				$crop_y = (int) round( ( $size['height'] * $args['top'] ) / 100.0 );
				$width  = (int) round( ( $size['width'] * $args['width'] ) / 100.0 );
				$height = (int) round( ( $size['height'] * $args['height'] ) / 100.0 );
				if ( $size['width'] !== $width || $size['height'] !== $height ) {
					$result = $editor->crop( $crop_x, $crop_y, $width, $height );
					if ( is_wp_error( $result ) ) {
						return new WP_Error(
							'rest_image_crop_failed',
							__( 'Unable to crop this image.', 'gutenberg' ),
							array( 'status' => 500 )
						);
					}
				}
				break;
		}
	}

	return $editor;
}

/**
 * Whether the attachment has a backed-up original that it is not currently
 * serving.
 *
 * The same test `wp_image_editor()` uses to offer "Restore original image": a
 * `full-orig` entry whose file is not the current one.
 *
 * @param int $attachment_id Attachment ID.
 * @return bool
 */
function gutenberg_media_editor_can_restore_original( $attachment_id ) {
	$backup_sizes = get_post_meta( $attachment_id, '_wp_attachment_backup_sizes', true );
	if ( ! is_array( $backup_sizes ) || empty( $backup_sizes['full-orig']['file'] ) ) {
		return false;
	}

	$file = get_attached_file( $attachment_id );
	return $file && wp_basename( $file ) !== $backup_sizes['full-orig']['file'];
}

/**
 * The relation of the link that marks an attachment as restorable.
 */
const GUTENBERG_MEDIA_EDITOR_RESTORE_LINK_REL = 'https://api.w.org/action-restore-original';

/**
 * Adds the `wp:action-restore-original` link to an attachment that has a
 * backed-up original, for a user who may edit it. Edit context only, like
 * core's other `wp:action-*` links; its href is the `/edit` route, which
 * restores on DELETE.
 *
 * @param WP_REST_Response $response REST response.
 * @param WP_Post          $post     Attachment post.
 * @param WP_REST_Request  $request  REST request.
 * @return WP_REST_Response
 */
function gutenberg_media_editor_add_restore_link( $response, $post, $request ) {
	if ( 'edit' !== $request['context'] ) {
		return $response;
	}
	// Skip the link when a `_fields` request does not ask for links, as the
	// controller does for its own.
	if ( isset( $request['_fields'] ) ) {
		$fields = array_map( 'trim', wp_parse_list( $request['_fields'] ) );
		// An empty list means every field, as it does in core.
		if ( $fields && ! rest_is_field_included( '_links', $fields ) && ! rest_is_field_included( '_embedded', $fields ) ) {
			return $response;
		}
	}
	// `rest_prepare_attachment` runs twice per attachment (the posts
	// controller's `prepare_item_for_response()` and the attachments
	// controller wrapping it) and `add_link()` appends unconditionally.
	$links = $response->get_links();
	if ( isset( $links[ GUTENBERG_MEDIA_EDITOR_RESTORE_LINK_REL ] ) ) {
		return $response;
	}
	if ( ! current_user_can( 'upload_files' ) || ! current_user_can( 'edit_post', $post->ID ) ) {
		return $response;
	}
	if ( ! gutenberg_media_editor_can_restore_original( $post->ID ) ) {
		return $response;
	}

	$response->add_link(
		GUTENBERG_MEDIA_EDITOR_RESTORE_LINK_REL,
		rest_url( 'wp/v2/media/' . $post->ID . '/edit' )
	);

	return $response;
}

/**
 * Handles `DELETE /wp/v2/media/<id>/edit`: removes the edits by restoring the
 * backed-up original and its sizes. The edited files stay on disk, listed in
 * the backup meta, as with the classic screen.
 *
 * @param WP_REST_Request $request The request.
 * @return WP_REST_Response|WP_Error The attachment in the edit context.
 */
function gutenberg_media_editor_restore_media_item( WP_REST_Request $request ) {
	$attachment_id = (int) $request['id'];

	if ( ! gutenberg_media_editor_can_restore_original( $attachment_id ) ) {
		return new WP_Error(
			'rest_no_image_backup',
			__( 'There is no original image to restore.', 'gutenberg' ),
			array( 'status' => 400 )
		);
	}

	require_once ABSPATH . 'wp-admin/includes/image-edit.php';
	$result = wp_restore_image( $attachment_id );
	if ( ! empty( $result->error ) ) {
		return new WP_Error(
			'rest_cannot_restore_image',
			$result->error,
			array( 'status' => 500 )
		);
	}

	$get = new WP_REST_Request( 'GET', '/wp/v2/media/' . $attachment_id );
	$get->set_param( 'context', 'edit' );
	return rest_do_request( $get );
}

/**
 * Handles `PUT` and `PATCH /wp/v2/media/<id>/edit`: saves the post fields
 * `/edit` accepts (`title`, `caption`, `description`, `post`, `alt_text`) on
 * the attachment itself, then applies the modifiers to the current full-size
 * file and commits the result in place. `POST` stays core's handler, which
 * creates a new attachment.
 *
 * @param WP_REST_Request $request The request.
 * @return WP_REST_Response|WP_Error The attachment in the edit context.
 */
function gutenberg_media_editor_update_media_item( WP_REST_Request $request ) {
	$attachment_id = (int) $request['id'];

	require_once ABSPATH . 'wp-admin/includes/image.php';
	require_once ABSPATH . 'wp-admin/includes/image-edit.php';

	// The image types core's handler accepts.
	$supported_types = array( 'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/heic' );
	if ( ! in_array( get_post_mime_type( $attachment_id ), $supported_types, true ) ) {
		return new WP_Error(
			'rest_cannot_edit_file_type',
			__( 'This type of file cannot be edited.', 'gutenberg' ),
			array( 'status' => 400 )
		);
	}

	$image_meta = wp_get_attachment_metadata( $attachment_id );
	if ( ! wp_image_file_matches_image_meta( $request['src'], $image_meta, $attachment_id ) ) {
		return new WP_Error(
			'rest_unknown_attachment',
			__( 'Unable to get meta information for file.', 'gutenberg' ),
			array( 'status' => 404 )
		);
	}

	$modifiers = $request['modifiers'];
	if ( empty( $modifiers ) ) {
		return new WP_Error(
			'rest_image_not_edited',
			__( 'The image was not edited. Edit the image before applying the changes.', 'gutenberg' ),
			array( 'status' => 400 )
		);
	}

	// The post fields core's handler copies onto the new attachment go on
	// this one instead, through its own update. They are saved before the
	// image is touched, so a request that fails here can be sent again
	// without applying the modifiers twice.
	$update     = new WP_REST_Request( 'PUT', '/wp/v2/media/' . $attachment_id );
	$has_fields = false;
	foreach ( array( 'title', 'caption', 'description', 'post', 'alt_text' ) as $field ) {
		if ( isset( $request[ $field ] ) ) {
			$update->set_param( $field, $request[ $field ] );
			$has_fields = true;
		}
	}
	if ( $has_fields ) {
		$updated = rest_do_request( $update );
		if ( $updated->is_error() ) {
			return $updated;
		}
	}

	// The current full-size file, not the pre-scaling original: an in-place
	// edit replaces what the attachment serves, as the classic screen does.
	$editor = wp_get_image_editor( _load_image_to_edit_path( $attachment_id ) );
	if ( is_wp_error( $editor ) ) {
		return new WP_Error(
			'rest_unknown_image_file_type',
			__( 'Unable to edit this image.', 'gutenberg' ),
			array( 'status' => 500 )
		);
	}

	$editor = gutenberg_media_editor_apply_modifiers( $editor, $modifiers );
	if ( is_wp_error( $editor ) ) {
		return $editor;
	}

	$new_path = gutenberg_media_editor_get_edit_file_path( $attachment_id );

	// An in-place edit keeps the attachment's image type: a mapped output
	// format would change it, and `wp_restore_image()` does not change it back.
	add_filter( 'image_editor_output_format', '__return_empty_array', 100 );

	$saved = wp_save_image_file( $new_path, $editor, get_post_mime_type( $attachment_id ), $attachment_id );
	if ( ! $saved || is_wp_error( $saved ) ) {
		remove_filter( 'image_editor_output_format', '__return_empty_array', 100 );
		return new WP_Error(
			'rest_cannot_save_image',
			__( 'Unable to save the image.', 'gutenberg' ),
			array( 'status' => 500 )
		);
	}

	// Use the path the file was saved to. The image editor can change the
	// extension, so it may not be the path that was requested.
	if ( is_array( $saved ) && ! empty( $saved['path'] ) ) {
		$new_path = $saved['path'];
	}

	// The sub-sizes are written here, so the filter stays on until it is done.
	$meta = gutenberg_media_editor_commit_image_file( $attachment_id, $new_path );
	remove_filter( 'image_editor_output_format', '__return_empty_array', 100 );
	if ( is_wp_error( $meta ) ) {
		if ( get_attached_file( $attachment_id ) !== $new_path ) {
			wp_delete_file( $new_path );
		}
		return $meta;
	}

	$get = new WP_REST_Request( 'GET', '/wp/v2/media/' . $attachment_id );
	$get->set_param( 'context', 'edit' );
	return rest_do_request( $get );
}

/**
 * Adds the update and delete handlers to core's `/wp/v2/media/<id>/edit`
 * route, next to its `POST` handler, which is left as it is.
 *
 * On `rest_endpoints`, which the server applies to the registered routes
 * before matching a request and when describing routes, so the handlers are
 * matched, validated and shown in OPTIONS like any other.
 *
 * In core these are further handlers in the controller's own
 * `register_routes()`.
 *
 * @param array $endpoints The registered endpoints.
 * @return array
 */
function gutenberg_media_editor_filter_rest_endpoints( $endpoints ) {
	$edit_route = '/wp/v2/media/(?P<id>[\d]+)/edit';

	// The route has a single handler, for POST.
	if ( ! isset( $endpoints[ $edit_route ][0]['permission_callback'] ) ) {
		return $endpoints;
	}
	$create = $endpoints[ $edit_route ][0];

	// Same arguments and permissions as creating a copy. The deprecated
	// arguments that `modifiers` replaced (`rotation`, `x`, `y`, `width`,
	// `height`) are listed but not applied; in core both callbacks would
	// share the code that reads them.
	$endpoints[ $edit_route ][] = array_merge(
		$create,
		array(
			'methods'  => 'PUT, PATCH',
			'callback' => 'gutenberg_media_editor_update_media_item',
		)
	);
	$endpoints[ $edit_route ][] = array(
		'methods'             => 'DELETE',
		'callback'            => 'gutenberg_media_editor_restore_media_item',
		'permission_callback' => $create['permission_callback'],
		'args'                => array(),
	);

	return $endpoints;
}

add_filter( 'rest_prepare_attachment', 'gutenberg_media_editor_add_restore_link', 10, 3 );
add_filter( 'rest_endpoints', 'gutenberg_media_editor_filter_rest_endpoints' );
